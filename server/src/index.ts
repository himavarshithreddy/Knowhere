import path from "node:path";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import cors from "cors";
import compression from "compression";
import express from "express";
import { assertAuthConfig, config } from "./config.js";
import { connectDb } from "./db.js";
import { initFirebase } from "./firebase.js";
import { startPurgeTrashJob } from "./jobs/purgeTrash.js";
import { startAgingJob } from "./jobs/aging.js";
import { startTranscriptionRetryJob } from "./jobs/transcriptionRetry.js";
import { startEmbeddingBackfillJob } from "./jobs/embeddingBackfill.js";
import { startInstagramMaintenanceJob } from "./jobs/instagramMaintenance.js";
import { setInstagramContentSaveHandler } from "./services/instagramProcessor.js";
import { ingestInstagramEventToLibrary } from "./services/instagramIngestion.js";
import { startPushCron } from "./services/pushCron.js";
import { accountRouter } from "./routes/account.js";
import { authRouter } from "./routes/auth.js";
import { coordsAuthRouter } from "./routes/coordsAuth.js";
import { categoriesRouter } from "./routes/categories.js";
import { exportRouter } from "./routes/export.js";
import { filesRouter } from "./routes/files.js";
import { instagramRouter } from "./routes/instagram.js";
import { interestsRouter } from "./routes/interests.js";
import { meRouter } from "./routes/me.js";
import { metadataRouter } from "./routes/metadata.js";
import { rediscoveryRouter } from "./routes/rediscovery.js";
import { resourcesRouter } from "./routes/resources.js";
import { statsRouter } from "./routes/stats.js";
import { vaultRouter } from "./routes/vault.js";
import { pushRouter } from "./routes/push.js";
import { oauthRouter } from "./routes/oauth.js";
import { mcpRouter } from "./mcp/http.js";
import { browserMetrics } from "./services/browser.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  assertAuthConfig();
  initFirebase();
  try {
    await connectDb();
  } catch (error) {
    console.error("\n[ERROR] DATABASE CONNECTION ERROR:");
    console.error(error);
    console.error("\nTroubleshooting Tips:");
    console.error("1. If using MongoDB Atlas, verify your current IP address is whitelisted in the Atlas console (Network Access).");
    console.error("2. Check if your internet connection is active.");
    console.error("3. If you want to use a local MongoDB instance instead, update MONGODB_URI in `server/.env` to: `mongodb://localhost:27017/knowhere`\n");
    process.exit(1);
  }

  const app = express();
  app.use(compression({
    filter: (req, res) => {
      if (req.path.startsWith("/mcp")) return false;
      return compression.filter(req, res);
    }
  }) as never);
  app.use(cors({ origin: config.clientUrl, credentials: true }));
  app.use(express.json({
    limit: "2mb",
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    }
  }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser() as never);

  // Allow external MCP hosts (ChatGPT, Claude, Inspector) to access discovery, OAuth registration/token, and /mcp
  const mcpCors = cors({ origin: "*", methods: ["GET", "POST", "DELETE", "OPTIONS"], allowedHeaders: ["Content-Type", "Authorization", "Mcp-Session-Id"] });
  app.use("/mcp", mcpCors);
  app.use("/.well-known", mcpCors);
  app.use("/oauth/register", mcpCors);
  app.use("/oauth/token", mcpCors);

  app.get("/api/health", (_req, res) => res.json({ ok: true, browser: browserMetrics }));

  // Digital Asset Links for sharing WebAuthn Passkeys between theknowhere.space and app.knowhere.space
  app.get("/.well-known/assetlinks.json", (_req, res) => {
    const fingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    res.json([
      {
        relation: [
          "delegate_permission/common.handle_all_urls",
          "delegate_permission/common.get_login_creds",
        ],
        target: {
          namespace: "android_app",
          package_name: "app.knowhere.space",
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ]);
  });

  app.use("/api/auth", authRouter);
  app.use("/api/auth/coords", coordsAuthRouter);
  app.use("/api/me", meRouter);
  app.use("/api/categories", categoriesRouter);
  app.use("/api/interests", interestsRouter);
  app.use("/api/resources", resourcesRouter);
  app.use("/api/rediscovery", rediscoveryRouter);
  app.use("/api/stats", statsRouter);
  app.use("/api/metadata", metadataRouter);
  app.use("/api/export", exportRouter);
  app.use("/api/files", filesRouter);
  app.use("/api/account", accountRouter);
  app.use("/api/vault", vaultRouter);
  app.use("/api/push", pushRouter);
  app.use("/api/integrations/instagram", instagramRouter);
  app.use("/mcp", mcpRouter);
  app.use("/", oauthRouter);

  if (config.nodeEnv === "production") {
    const dist = path.join(__dirname, "../../web/dist");
    app.use(express.static(dist));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api") || req.path.startsWith("/mcp") || req.path.startsWith("/oauth") || req.path.startsWith("/.well-known")) return next();
      res.sendFile(path.join(dist, "index.html"));
    });
  }

  setInstagramContentSaveHandler(ingestInstagramEventToLibrary);
  startPurgeTrashJob();
  startAgingJob();
  startTranscriptionRetryJob();
  startEmbeddingBackfillJob();
  startInstagramMaintenanceJob();
  startPushCron();
  
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("Unhandled Express error:", err);
    if (!res.headersSent) {
      res.status(500).json({ error: "Internal server error" });
    }
  });

  app.listen(config.port, () => {
    console.log(`Knowhere server listening on http://localhost:${config.port}`);
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
