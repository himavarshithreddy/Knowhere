import cron from "node-cron";
import { cleanupExpiredPairingCodes } from "../services/instagramLinking.js";
import { retryDueInstagramEvents } from "../services/instagramProcessor.js";
import { refreshInstagramAccessToken } from "../services/instagramToken.js";

/**
 * Periodically cleans up expired Instagram pairing codes, refreshes
 * long-lived Instagram access tokens, and retries due failed events.
 */
export function startInstagramMaintenanceJob() {
  cron.schedule("0 */12 * * *", async () => {
    try {
      await cleanupExpiredPairingCodes();
      await refreshInstagramAccessToken(false);
    } catch (err) {
      console.error("[InstagramMaintenanceJob] Error:", err);
    }
  });

  cron.schedule("*/2 * * * *", async () => {
    try {
      await retryDueInstagramEvents();
    } catch (err) {
      console.error("[InstagramRetryJob] Error:", err);
    }
  });
}
