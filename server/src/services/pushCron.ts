import cron from "node-cron";
import webpush from "web-push";
import OpenAI from "openai";
import { User, Resource } from "../models/index.js";
import { NotificationLedger } from "../models/EventLog.js";
import { signAckToken, sendFcmToUser } from "../routes/push.js";
import { getDailyFallbackNotification } from "./rediscovery.js";
import { config } from "../config.js";
import { createChatCompletionWithDynamicTokens } from "../utils/ai.js";

let ai: OpenAI | null = null;
if (config.openRouterKey) {
  ai = new OpenAI({ 
    baseURL: "https://openrouter.ai/api/v1",
    apiKey: config.openRouterKey 
  });
}

export const generatePushPayloadsForUser = async (userId: string) => {
  const notificationsToSend: { title: string; body: string; url: string; ackToken?: string }[] = [];
  
  // 1. Check for overdue missions
  const activeMissions = await Resource.find({
    userId,
    intentType: "mission",
    actionStatus: "in_progress",
    deletedAt: null,
    archived: false,
    locked: false,
    targetDate: { $ne: null }
  }).lean();

  const today = new Date();
  let hasMissionNotif = false;
  
  for (const mission of activeMissions) {
    if (mission.targetDate) {
      const daysLeft = Math.ceil((new Date(mission.targetDate).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      
      if ((daysLeft < 0 && daysLeft >= -3) || daysLeft === 0) {
        let body = daysLeft === 0 
          ? `"${mission.title}" is due today. Let's get it done.` 
          : `"${mission.title}" was due ${Math.abs(daysLeft)} days ago.`;

        if (ai) {
          try {
            const prompt = `You are Knowhere, an uncompromising AI mission control. The user has a mission named "${mission.title}" that is ${daysLeft === 0 ? "due today" : `overdue by ${Math.abs(daysLeft)} days`}.
Write a highly intense, urgent, and punchy push notification body (1 to 2 short sentences, max 120 characters) that holds them strictly accountable, breaks their procrastination, and pushes them to work immediately. Use a commanding, direct tone that makes procrastination uncomfortable. Do not include the title in the body. Do not use quotes. Do not use emojis under any circumstances.`;
            const response = await createChatCompletionWithDynamicTokens(
              ai,
              {
                model: config.llmModel,
                messages: [{ role: "user", content: prompt }],
                temperature: 0.7
              },
              200
            );
            const content = response.choices[0]?.message?.content;
            if (content) body = content.trim();
          } catch (e) { /* ignore and fallback */ }
        }

        notificationsToSend.push({
          title: daysLeft === 0 ? "Mission Due Today" : "Overdue Mission",
          body,
          url: `/missions`
        });
        hasMissionNotif = true;
        break; // Only send max 1 mission notification
      }
    }
  }

  // 2. Nebula Recommendation
  const fallback = await getDailyFallbackNotification(userId);
  if (fallback) {
    const resourceTitle = fallback.resource.title || fallback.resource.metadata?.title || "this forgotten item";
    const resourceDesc = fallback.resource.description 
      || fallback.resource.aiDescription 
      || fallback.resource.metadata?.description 
      || "";
    let body = fallback.reason;
    
    if (ai) {
      try {
        const styles = [
          "Phrase this as a direct, slightly sarcastic question about why they haven't touched this yet.",
          "Phrase this as a commanding statement highlighting the risk of letting this knowledge go to waste.",
          "Phrase this as a short, high-energy prompt forcing them to act right now.",
          "Phrase this as a brief reality check pointing out exactly how much time has passed since they hoarded it."
        ];
        const randomStyle = styles[Math.floor(Math.random() * styles.length)];

        const vibes = [
          "Vibe constraint: Aggressive accountability. Challenge them directly on why they hoarded this.",
          "Vibe constraint: Socratic questioning. Make them reflect on whether this resource is still worth keeping or if it is dead weight.",
          "Vibe constraint: High-intensity enthusiasm. Fire them up about the potential of what they can build or learn from this.",
          "Vibe constraint: Pragmatic realism. Remind them that reviewing this now takes less than 3 minutes, whereas hoarding it forever is a mental tax.",
          "Vibe constraint: Curiosity gap. Focus on what they might have forgotten or what mystery lies inside this resource.",
          "Vibe constraint: Intent alignment. Ask if their current projects could benefit from this specific resource right now.",
          "Vibe constraint: Cognitive relief. Emphasize how satisfying it will feel to check this off their mental backlog.",
          "Vibe constraint: Uncompromising focus. Force them to choose between opening it now or deleting it from their vault."
        ];
        const randomVibe = vibes[Math.floor(Math.random() * vibes.length)];
        const entropySeed = Math.random().toString(36).substring(7);

        const prompt = `You are Nebula, an AI intelligence layer powering a contextual recommendation system for Knowhere. Write a highly compelling, punchy push notification body (1 to 2 short sentences, max 120 characters) to push the user to act.

Resource Title: "${resourceTitle}"
Resource Description: "${resourceDesc}"
Nebula Context: "${fallback.reason}"
Tier: ${fallback.tier}
Entropy Seed: "${entropySeed}"

Instructions:
1. Use the specific facts provided in the "Nebula Context" to tailor the notification specifically to this item.
2. Focus heavily on the Resource Title and Resource Description to construct your message. Use concrete details from what this resource is actually about (from its description or tags) to make the motivation highly specific and relevant.
3. ${randomStyle}
4. ${randomVibe}
5. Use an urgent, direct, and slightly challenging tone to break their procrastination. Wake them up.
6. You may creatively reference the title or topic, but keep the overall length extremely punchy (under 120 characters).
7. Do not use quotes or emojis under any circumstances.`;
        const response = await createChatCompletionWithDynamicTokens(
          ai,
          {
            model: config.llmModel,
            messages: [{ role: "user", content: prompt }],
            temperature: 0.95
          },
          200
        );
        const content = response.choices[0]?.message?.content;
        if (content) body = content.trim();
      } catch (e) { /* ignore and fallback */ }
    }

    const shortTitle = resourceTitle.length > 40 ? resourceTitle.substring(0, 37) + "..." : resourceTitle;
    
    let ackToken: string | undefined = undefined;
    try {
      const ledgerEntry = await NotificationLedger.create({
        userId,
        resourceId: String(fallback.resource._id),
        tier: fallback.tier,
        selectionReason: fallback.selectionReason ?? "unknown"
      });
      ackToken = signAckToken(String(ledgerEntry._id));
      
      console.log('[pushCron] notification_sent', JSON.stringify({
        userId,
        resourceId: String(fallback.resource._id),
        tier: fallback.tier,
        selectionReason: fallback.selectionReason ?? "unknown",
        wasEscapeHatch: fallback.wasEscapeHatch ?? false,
        engagementLevel: fallback.engagementLevel ?? "unknown",
        impressionCount: fallback.impressionCount ?? 0,
      }));
    } catch (err) {
      console.error('[pushCron] Failed to record notification history', { userId, err });
    }

    notificationsToSend.push({
      title: `Nebula: ${shortTitle}`,
      body,
      url: `/library?resource=${fallback.resource._id}`,
      ...(ackToken ? { ackToken } : {})
    });
  }

  return notificationsToSend.slice(0, 2);
};

function getUserLocalHour(timezone?: string | null): number {
  try {
    const formatted = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone || "UTC",
      hour: "numeric",
      hour12: false,
    }).format(new Date());
    const parsed = Number.parseInt(formatted, 10);
    return Number.isFinite(parsed) ? parsed % 24 : new Date().getUTCHours();
  } catch {
    return new Date().getUTCHours();
  }
}

export const startPushCron = () => {
  const runPushJob = async () => {
    console.log("[Push Cron] Running timezone-aware push notification job...");

    try {
      const usersWithPush = await User.find({
        $or: [
          { "pushSubscriptions.0": { $exists: true } },
          { "fcmTokens.0": { $exists: true } }
        ]
      });

      for (const user of usersWithPush) {
        const localHour = getUserLocalHour(user.timezone);
        if (localHour !== 11 && localHour !== 19) continue;

        const hasWeb = Boolean(user.pushSubscriptions && user.pushSubscriptions.length > 0);
        const hasFcm = Boolean(user.fcmTokens && user.fcmTokens.length > 0);
        if (!hasWeb && !hasFcm) continue;

        const toSend = await generatePushPayloadsForUser(user.uid);

        for (const notif of toSend) {
          if (hasWeb) {
            const payload = JSON.stringify(notif);
            for (let i = user.pushSubscriptions.length - 1; i >= 0; i--) {
              const sub = user.pushSubscriptions[i];
              try {
                await webpush.sendNotification(
                  { endpoint: sub.endpoint, keys: sub.keys as any },
                  payload,
                  { headers: { Urgency: "high" }, TTL: 86400 }
                );
              } catch (err: any) {
                if (err.statusCode === 410 || err.statusCode === 404) {
                  user.pushSubscriptions.splice(i, 1);
                } else {
                  console.error(`[Push Cron] Failed to send to endpoint ${sub.endpoint}:`, err);
                }
              }
            }
          }

          if (hasFcm) {
            try {
              await sendFcmToUser(user, notif.title, notif.body, {
                route: notif.url || "/dashboard",
                ...(notif.ackToken ? { ackToken: notif.ackToken } : {})
              });
            } catch (err) {
              console.error(`[Push Cron] Failed to send FCM for user ${user.uid}:`, err);
            }
          }
        }

        if (user.isModified("pushSubscriptions")) {
          await user.save();
        }
      }
      
      console.log("[Push Cron] Push job completed.");
    } catch (err) {
      console.error("[Push Cron] Error running push job:", err);
    }
  };

  // Run every hour and deliver to users whose local timezone is 11:00 AM or 7:00 PM
  cron.schedule("0 * * * *", runPushJob);

  const runRemindersJob = async () => {
    try {
      const now = new Date();
      const overdueReminders = await Resource.find({
        remindAt: { $lte: now, $ne: null },
        deletedAt: null,
        locked: { $ne: true }
      });

      const userIds = [...new Set(overdueReminders.map(r => r.userId || r.ownerId))];
      const users = await User.find({
        uid: { $in: userIds },
        $or: [
          { "pushSubscriptions.0": { $exists: true } },
          { "fcmTokens.0": { $exists: true } }
        ]
      });
      const userMap = new Map(users.map(u => [u.uid, u]));

      for (const resource of overdueReminders) {
        const user = userMap.get(resource.userId || resource.ownerId);
        const hasWeb = Boolean(user?.pushSubscriptions && user.pushSubscriptions.length > 0);
        const hasFcm = Boolean(user?.fcmTokens && user.fcmTokens.length > 0);
        if (!user || (!hasWeb && !hasFcm)) continue;

        // Atomically claim this reminder before sending so overlapping ticks/instances never double-send
        const claimed = await Resource.findOneAndUpdate(
          { _id: resource._id, remindAt: { $lte: now, $ne: null } },
          { $set: { remindAt: null } },
          { new: false }
        );
        if (!claimed) continue;

        let ackToken: string | undefined = undefined;
        try {
          const ledgerEntry = await NotificationLedger.create({
            userId: user.uid,
            resourceId: String(resource._id),
            tier: 0,
            selectionReason: "user_reminder"
          });
          ackToken = signAckToken(String(ledgerEntry._id));
        } catch (err) {
          console.error('[pushCron] Failed to record reminder history', { userId: user.uid, err });
        }

        const title = resource.title || resource.metadata?.title || "Your Reminder";
        const shortTitle = title.length > 40 ? title.substring(0, 37) + "..." : title;
        const reminderTitle = `Reminder: ${shortTitle}`;
        const reminderBody = "It's time to check this out. Tap to open.";
        const reminderUrl = `/library?resource=${resource._id}`;

        if (hasWeb) {
          const payload = JSON.stringify({
            title: reminderTitle,
            body: reminderBody,
            url: reminderUrl,
            ...(ackToken ? { ackToken } : {})
          });

          for (let i = user.pushSubscriptions.length - 1; i >= 0; i--) {
            const sub = user.pushSubscriptions[i];
            try {
              await webpush.sendNotification(
                { endpoint: sub.endpoint, keys: sub.keys as any },
                payload,
                { headers: { Urgency: "high" }, TTL: 86400 }
              );
            } catch (err: any) {
              if (err.statusCode === 410 || err.statusCode === 404) {
                user.pushSubscriptions.splice(i, 1);
              }
            }
          }

          if (user.isModified("pushSubscriptions")) {
            await user.save();
          }
        }

        if (hasFcm) {
          try {
            await sendFcmToUser(user, reminderTitle, reminderBody, {
              resourceId: String(resource._id),
              route: reminderUrl,
              ...(ackToken ? { ackToken } : {})
            });
          } catch (err) {
            console.error(`[Push Cron] Failed to send reminder FCM for user ${user.uid}:`, err);
          }
        }
      }
    } catch (err) {
      console.error("[Push Cron] Error running reminders job:", err);
    }
  };

  // Run every minute for user set reminders
  cron.schedule("* * * * *", runRemindersJob);
};
