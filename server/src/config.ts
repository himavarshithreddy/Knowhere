import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), "../.env") });

function requiredEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`${key} is not set. Set it in your .env file.`);
  }
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 3000),
  nodeEnv: process.env.NODE_ENV ?? "development",
  clientUrl: process.env.CLIENT_URL ?? "http://localhost:5173",
  mongoUri: process.env.MONGODB_URI ?? "mongodb://localhost:27017/knowhere",
  jwtSecret: process.env.JWT_SECRET ?? "dev-only-change-in-production",
  firebaseServiceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT ?? "",
  firebaseServiceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH ?? "",
  coordsPepper: process.env.COORDS_PEPPER ?? process.env.ACCESS_CODE_PEPPER ?? process.env.JWT_SECRET ?? "dev-only-change-in-production",
  firebaseStorageBucket: (process.env.FIREBASE_STORAGE_BUCKET ?? "knowhere-30ac9.firebasestorage.app").replace(/^gs:\/\//, ""),
  openRouterKey: process.env.OPENROUTER_KEY ?? "",
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY ?? "",
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY ?? "",
  vapidSubject: process.env.VAPID_SUBJECT ?? "",
  notifCooldownDays: Number(process.env.NOTIF_COOLDOWN_DAYS ?? 5),
  notifCriticalCooldownDays: Number(process.env.NOTIF_CRITICAL_COOLDOWN_DAYS ?? 2),
  notifMaxImpressions: Number(process.env.NOTIF_MAX_IMPRESSIONS ?? 5),
  notifImpressionDecay: Number(process.env.NOTIF_IMPRESSION_DECAY ?? 0.6),
  notifHibernationDays: Number(process.env.NOTIF_HIBERNATION_DAYS ?? 30),
  embeddingModel: requiredEnv("EMBEDDING_MODEL"),
  llmModel: requiredEnv("LLM_MODEL"),
  whisperModel: requiredEnv("WHISPER_MODEL"),
  groqApiKey: process.env.GROQ_API_KEY ?? "",
  ytDlpPath: process.env.YT_DLP_PATH ?? "yt-dlp",
  igCookiesPath: process.env.IG_COOKIES_PATH ?? "",
  ytCookiesPath: process.env.YT_COOKIES_PATH ?? "",
  mcpPort: Number(process.env.MCP_PORT ?? 3001),
  mcpResourceUrl: process.env.MCP_RESOURCE_URL ?? "https://mcp.knowhere.app",
  oauthIssuerUrl: process.env.OAUTH_ISSUER_URL ?? "http://localhost:3000",
  instagramAppId: process.env.INSTAGRAM_APP_ID ?? "",
  instagramAppSecret: process.env.INSTAGRAM_APP_SECRET ?? "",
  instagramWebhookVerifyToken: process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN ?? "",
  instagramAccessToken: process.env.INSTAGRAM_ACCESS_TOKEN ?? "",
  instagramAccountId: process.env.INSTAGRAM_ACCOUNT_ID ?? "",
  instagramHandle: (process.env.INSTAGRAM_HANDLE ?? "knowhere.space").replace(/^@/, ""),
  instagramGraphBaseUrl: (process.env.INSTAGRAM_GRAPH_BASE_URL ?? "https://graph.instagram.com").replace(/\/+$/, ""),
  instagramGraphVersion: process.env.INSTAGRAM_GRAPH_VERSION ?? "v21.0",
  instagramTokenEncryptionKey: process.env.INSTAGRAM_TOKEN_ENCRYPTION_KEY ?? "",
};

export const assertAuthConfig = () => {
  if (!config.firebaseServiceAccountJson && !config.firebaseServiceAccountPath) {
    throw new Error("Set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT for Firebase Auth.");
  }
  if (config.nodeEnv === "production" && config.jwtSecret === "dev-only-change-in-production") {
    throw new Error("Set JWT_SECRET in production.");
  }
};

