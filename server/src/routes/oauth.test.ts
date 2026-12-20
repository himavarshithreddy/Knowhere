import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import crypto from "node:crypto";
import request from "supertest";
import { oauthRouter } from "./oauth.js";
import { AuthCode, OAuthClient, RefreshToken } from "../models/OAuth.js";
import jwt from "jsonwebtoken";
import { config } from "../config.js";

const app = express();
app.use(express.json());
// Mock cookie parser since oauthRouter checks req.cookies
app.use((req, res, next) => {
  req.cookies = {};
  if (req.headers.cookie) {
    req.headers.cookie.split(";").forEach(c => {
      const [k, v] = c.split("=");
      req.cookies[k.trim()] = v.trim();
    });
  }
  next();
});
app.use("/", oauthRouter);

vi.mock("../models/OAuth.js", () => {
  return {
    AuthCode: {
      create: vi.fn(),
      findOne: vi.fn(),
      deleteOne: vi.fn(),
    },
    RefreshToken: {
      create: vi.fn(),
      findOne: vi.fn(),
    },
    OAuthClient: {
      create: vi.fn(),
      findOne: vi.fn().mockResolvedValue(null),
    }
  };
});

describe("OAuth Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /.well-known/oauth-protected-resource", () => {
    it("should return resource metadata", async () => {
      const res = await request(app).get("/.well-known/oauth-protected-resource");
      expect(res.status).toBe(200);
      expect(res.body.resource).toBeDefined();
    });
  });

  describe("GET /oauth/authorize", () => {
    it("should fail with missing params", async () => {
      const res = await request(app).get("/oauth/authorize");
      expect(res.status).toBe(400);
    });

    it("should redirect to login if not authenticated", async () => {
      const res = await request(app).get("/oauth/authorize?client_id=123&redirect_uri=https://test.example/cb&code_challenge=abc&code_challenge_method=S256");
      expect(res.status).toBe(302);
      expect(res.header.location).toContain("/login");
    });

    it("should create auth code and redirect to client if authenticated", async () => {
      const validToken = jwt.sign({ uid: "user1" }, config.jwtSecret);
      
      const res = await request(app)
        .get("/oauth/authorize?client_id=123&redirect_uri=https://test.com/cb&code_challenge=abc&code_challenge_method=S256&state=xyz")
        .set("Cookie", `token=${validToken}`);

      expect(res.status).toBe(302);
      expect(res.header.location).toContain("https://test.com/cb");
      expect(res.header.location).toContain("code=");
      expect(res.header.location).toContain("state=xyz");
      
      expect(AuthCode.create).toHaveBeenCalled();
    });
  });

  describe("POST /oauth/token", () => {
    it("should fail with invalid grant_type", async () => {
      const res = await request(app).post("/oauth/token").send({ grant_type: "password" });
      expect(res.status).toBe(400);
    });

    it("should fail if code is invalid", async () => {
      vi.mocked(AuthCode.findOne).mockResolvedValue(null);
      const res = await request(app).post("/oauth/token").send({
        grant_type: "authorization_code",
        client_id: "123",
        code: "invalid",
        code_verifier: "verifier"
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("invalid_grant");
    });

    it("should fail if authCode is expired", async () => {
      const verifier = "my-secret-code-verifier";
      const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
      const deleteOne = vi.fn().mockResolvedValue({});
      vi.mocked(AuthCode.findOne).mockResolvedValue({
        code: "expired-code",
        clientId: "123",
        codeChallenge: challenge,
        redirectUri: "https://client.example/cb",
        userId: "user1",
        expiresAt: new Date(Date.now() - 60_000),
        deleteOne
      } as any);

      const res = await request(app).post("/oauth/token").send({
        grant_type: "authorization_code",
        client_id: "123",
        code: "expired-code",
        code_verifier: verifier,
        redirect_uri: "https://client.example/cb"
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("invalid_grant");
      expect(deleteOne).toHaveBeenCalled();
    });

    it("should exchange valid PKCE S256 code for MCP audience JWT", async () => {
      const verifier = "valid-pkce-verifier-string";
      const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
      const deleteOne = vi.fn().mockResolvedValue({});
      vi.mocked(AuthCode.findOne).mockResolvedValue({
        code: "good-code",
        clientId: "123",
        codeChallenge: challenge,
        redirectUri: "https://client.example/cb",
        userId: "user1",
        expiresAt: new Date(Date.now() + 60_000),
        deleteOne
      } as any);

      const res = await request(app).post("/oauth/token").send({
        grant_type: "authorization_code",
        client_id: "123",
        code: "good-code",
        code_verifier: verifier,
        redirect_uri: "https://client.example/cb"
      });
      expect(res.status).toBe(200);
      expect(res.body.token_type).toBe("Bearer");
      expect(res.body.refresh_token).toBeDefined();
      const decoded = jwt.verify(res.body.access_token, config.jwtSecret) as any;
      expect(decoded.sub).toBe("user1");
      expect(decoded.aud).toBe(config.mcpResourceUrl);
      expect(decoded.scopes).toEqual(["knowhere:read", "knowhere:write"]);
    });

    it("should rotate refresh_token and issue new access_token", async () => {
      const deleteOne = vi.fn().mockResolvedValue({});
      vi.mocked(RefreshToken.findOne).mockResolvedValue({
        clientId: "123",
        userId: "user1",
        scopes: ["knowhere:read", "knowhere:write"],
        expiresAt: new Date(Date.now() + 60_000),
        deleteOne
      } as any);

      const res = await request(app).post("/oauth/token").send({
        grant_type: "refresh_token",
        client_id: "123",
        refresh_token: "raw-refresh-token"
      });
      expect(res.status).toBe(200);
      expect(deleteOne).toHaveBeenCalled();
      expect(RefreshToken.create).toHaveBeenCalled();
      expect(res.body.access_token).toBeDefined();
      expect(res.body.refresh_token).toBeDefined();
    });
  });

  describe("POST /oauth/register", () => {
    it("should register a dynamic OAuth client with valid redirect_uris", async () => {
      const res = await request(app).post("/oauth/register").send({
        client_name: "ChatGPT",
        redirect_uris: ["https://chatgpt.com/connector_platform_oauth_redirect"]
      });
      expect(res.status).toBe(201);
      expect(res.body.client_id).toMatch(/^kw_/);
      expect(OAuthClient.create).toHaveBeenCalled();
    });

    it("should reject invalid redirect_uris in /oauth/register", async () => {
      const res = await request(app).post("/oauth/register").send({
        redirect_uris: ["http://evil.com/cb"]
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("invalid_redirect_uri");
    });
  });

  describe("GET /oauth/authorize redirect validation", () => {
    it("should reject javascript: or non-localhost http redirect_uri", async () => {
      const resJs = await request(app).get(
        "/oauth/authorize?client_id=123&redirect_uri=javascript:alert(1)&code_challenge=abc&code_challenge_method=S256"
      );
      expect(resJs.status).toBe(400);

      const resHttp = await request(app).get(
        "/oauth/authorize?client_id=123&redirect_uri=http://evil.com/cb&code_challenge=abc&code_challenge_method=S256"
      );
      expect(resHttp.status).toBe(400);
    });
  });
});
