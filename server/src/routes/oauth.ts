import { Router } from "express";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { AuthCode, OAuthClient, RefreshToken } from "../models/OAuth.js";

export const oauthRouter = Router();

const SUPPORTED_SCOPES = ["knowhere:read", "knowhere:write"];
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function isValidRedirectUri(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    const isLocalhost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    return parsed.protocol === "https:" || (parsed.protocol === "http:" && isLocalhost);
  } catch {
    return false;
  }
}

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function signAccessToken(userId: string, scopes: string[]): string {
  return jwt.sign(
    {
      sub: userId,
      aud: config.mcpResourceUrl,
      scopes,
    },
    config.jwtSecret,
    {
      expiresIn: "1h",
      issuer: config.oauthIssuerUrl,
    }
  );
}

oauthRouter.get("/.well-known/oauth-protected-resource", (_req, res) => {
  res.json({
    resource: config.mcpResourceUrl,
    authorization_servers: [config.oauthIssuerUrl],
    scopes_supported: SUPPORTED_SCOPES,
    resource_documentation: `${config.clientUrl}/docs`,
  });
});

oauthRouter.get("/.well-known/oauth-authorization-server", (_req, res) => {
  res.json({
    issuer: config.oauthIssuerUrl,
    authorization_endpoint: `${config.oauthIssuerUrl}/oauth/authorize`,
    token_endpoint: `${config.oauthIssuerUrl}/oauth/token`,
    registration_endpoint: `${config.oauthIssuerUrl}/oauth/register`,
    client_id_metadata_document_supported: true,
    token_endpoint_auth_methods_supported: ["none"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    response_types_supported: ["code"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: SUPPORTED_SCOPES,
  });
});

// RFC 7591 Dynamic Client Registration (required by ChatGPT & Claude MCP clients)
oauthRouter.post("/oauth/register", async (req, res) => {
  const body = req.body || {};
  const redirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];

  if (redirectUris.length === 0 || !redirectUris.every((u: unknown) => typeof u === "string" && isValidRedirectUri(u))) {
    return res.status(400).json({
      error: "invalid_redirect_uri",
      error_description: "At least one valid https:// or localhost redirect_uri is required.",
    });
  }

  const clientId = `kw_${crypto.randomBytes(16).toString("hex")}`;
  const clientName = typeof body.client_name === "string" && body.client_name.trim()
    ? body.client_name.trim().slice(0, 100)
    : "MCP Client";
  const grantTypes = Array.isArray(body.grant_types) && body.grant_types.length > 0
    ? body.grant_types
    : ["authorization_code", "refresh_token"];

  await OAuthClient.create({
    clientId,
    clientName,
    redirectUris,
    grantTypes,
    tokenEndpointAuthMethod: "none",
  });

  res.status(201).json({
    client_id: clientId,
    client_id_issued_at: Math.floor(Date.now() / 1000),
    client_name: clientName,
    redirect_uris: redirectUris,
    grant_types: grantTypes,
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  });
});

oauthRouter.get("/oauth/authorize", async (req, res) => {
  const { client_id, redirect_uri, code_challenge, code_challenge_method, state, scope } = req.query;

  if (!client_id || !redirect_uri || !code_challenge || code_challenge_method !== "S256") {
    return res.status(400).send("Missing or invalid OAuth parameters.");
  }

  const redirectStr = String(redirect_uri);
  if (!isValidRedirectUri(redirectStr)) {
    return res.status(400).send("Unsupported redirect_uri protocol.");
  }

  // If client was dynamically registered, verify redirect_uri matches registration
  const registeredClient = await OAuthClient.findOne({ clientId: String(client_id) });
  if (registeredClient && !registeredClient.redirectUris.includes(redirectStr)) {
    return res.status(400).send("redirect_uri does not match registered client.");
  }

  // Check authentication
  const token = req.cookies?.token;
  let uid: string | null = null;
  if (token) {
    try {
      const decoded = jwt.verify(token, config.jwtSecret) as { uid: string };
      uid = decoded.uid;
    } catch {
      // invalid token
    }
  }

  // If not logged in, redirect to frontend login with returnTo
  if (!uid) {
    const returnTo = encodeURIComponent(req.originalUrl);
    return res.redirect(`${config.clientUrl}/login?returnTo=${returnTo}`);
  }

  const requestedScopes = typeof scope === "string"
    ? scope.split(/\s+/).filter((s) => SUPPORTED_SCOPES.includes(s))
    : [];
  const grantedScopes = requestedScopes.length > 0 ? requestedScopes : SUPPORTED_SCOPES;

  const code = crypto.randomBytes(32).toString("hex");
  await AuthCode.create({
    code,
    codeChallenge: String(code_challenge),
    clientId: String(client_id),
    redirectUri: redirectStr,
    userId: uid,
    scopes: grantedScopes,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  const targetUrl = new URL(redirectStr);
  targetUrl.searchParams.set("code", code);
  if (state) {
    targetUrl.searchParams.set("state", String(state));
  }

  res.redirect(targetUrl.toString());
});

oauthRouter.post("/oauth/token", async (req, res) => {
  const { grant_type, client_id, code, redirect_uri, code_verifier, refresh_token } = req.body || {};

  if (grant_type === "authorization_code") {
    if (!client_id || !code || !code_verifier) {
      return res.status(400).json({ error: "invalid_request" });
    }

    const authCode = await AuthCode.findOne({ code, clientId: client_id });
    if (!authCode) {
      return res.status(400).json({ error: "invalid_grant" });
    }

    if (authCode.expiresAt && authCode.expiresAt.getTime() < Date.now()) {
      await authCode.deleteOne();
      return res.status(400).json({ error: "invalid_grant" });
    }

    const hash = crypto.createHash("sha256").update(String(code_verifier)).digest("base64url");
    if (hash !== authCode.codeChallenge) {
      await authCode.deleteOne();
      return res.status(400).json({ error: "invalid_grant" });
    }

    if (redirect_uri && redirect_uri !== authCode.redirectUri) {
      return res.status(400).json({ error: "invalid_grant" });
    }

    await authCode.deleteOne();

    const scopes = Array.isArray(authCode.scopes) && authCode.scopes.length > 0
      ? authCode.scopes
      : SUPPORTED_SCOPES;

    const rawRefresh = crypto.randomBytes(32).toString("hex");
    await RefreshToken.create({
      tokenHash: hashToken(rawRefresh),
      clientId: String(client_id),
      userId: authCode.userId,
      scopes,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    });

    const accessToken = signAccessToken(authCode.userId, scopes);
    return res.json({
      access_token: accessToken,
      refresh_token: rawRefresh,
      token_type: "Bearer",
      expires_in: 3600,
      scope: scopes.join(" "),
    });
  }

  if (grant_type === "refresh_token") {
    if (!refresh_token) {
      return res.status(400).json({ error: "invalid_request" });
    }

    const existing = await RefreshToken.findOne({ tokenHash: hashToken(String(refresh_token)) });
    if (!existing || (existing.expiresAt && existing.expiresAt.getTime() < Date.now())) {
      if (existing) await existing.deleteOne();
      return res.status(400).json({ error: "invalid_grant" });
    }

    if (client_id && existing.clientId !== String(client_id)) {
      return res.status(400).json({ error: "invalid_grant" });
    }

    const scopes = Array.isArray(existing.scopes) && existing.scopes.length > 0
      ? existing.scopes
      : SUPPORTED_SCOPES;

    // Rotate refresh token
    await existing.deleteOne();
    const nextRefresh = crypto.randomBytes(32).toString("hex");
    await RefreshToken.create({
      tokenHash: hashToken(nextRefresh),
      clientId: existing.clientId,
      userId: existing.userId,
      scopes,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    });

    const accessToken = signAccessToken(existing.userId, scopes);
    return res.json({
      access_token: accessToken,
      refresh_token: nextRefresh,
      token_type: "Bearer",
      expires_in: 3600,
      scope: scopes.join(" "),
    });
  }

  return res.status(400).json({ error: "unsupported_grant_type" });
});
