import { describe, it, expect } from "vitest";
import { assertAuthConfig, config } from "./config.js";

describe("config.assertAuthConfig", () => {
  it("throws when Firebase service account config is missing and succeeds when present", () => {
    const prevJson = config.firebaseServiceAccountJson;
    const prevPath = config.firebaseServiceAccountPath;
    const prevEnv = config.nodeEnv;
    const prevSecret = config.jwtSecret;

    try {
      config.firebaseServiceAccountJson = "";
      config.firebaseServiceAccountPath = "";
      expect(() => assertAuthConfig()).toThrow("Set FIREBASE_SERVICE_ACCOUNT_PATH");

      config.firebaseServiceAccountPath = "/tmp/fb.json";
      config.nodeEnv = "production";
      config.jwtSecret = "dev-only-change-in-production";
      expect(() => assertAuthConfig()).toThrow("Set JWT_SECRET in production.");

      config.jwtSecret = "real-secret";
      expect(() => assertAuthConfig()).not.toThrow();
    } finally {
      config.firebaseServiceAccountJson = prevJson;
      config.firebaseServiceAccountPath = prevPath;
      config.nodeEnv = prevEnv;
      config.jwtSecret = prevSecret;
    }
  });
});
