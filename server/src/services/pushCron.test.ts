import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const {
  userFindMock,
  resFindMock,
  ledgerCreateMock,
  signAckTokenMock,
  sendFcmToUserMock,
  getDailyFallbackMock,
  webpushSendMock,
  cronScheduleMock,
  createCompletionMock,
} = vi.hoisted(() => ({
  userFindMock: vi.fn(),
  resFindMock: vi.fn(),
  ledgerCreateMock: vi.fn(),
  signAckTokenMock: vi.fn(),
  sendFcmToUserMock: vi.fn(),
  getDailyFallbackMock: vi.fn(),
  webpushSendMock: vi.fn(),
  cronScheduleMock: vi.fn(),
  createCompletionMock: vi.fn(),
}));

vi.mock("node-cron", () => ({ default: { schedule: cronScheduleMock } }));
vi.mock("web-push", () => ({ default: { sendNotification: webpushSendMock } }));
vi.mock("../config.js", () => ({
  config: { openRouterKey: "or-key", llmModel: "google/gemini-3.5-flash-lite" },
}));
vi.mock("../models/index.js", () => ({
  User: { find: userFindMock },
  Resource: { find: resFindMock },
}));
vi.mock("../models/EventLog.js", () => ({
  NotificationLedger: { create: ledgerCreateMock },
}));
vi.mock("../routes/push.js", () => ({
  signAckToken: signAckTokenMock,
  sendFcmToUser: sendFcmToUserMock,
}));
vi.mock("./rediscovery.js", () => ({
  getDailyFallbackNotification: getDailyFallbackMock,
}));
vi.mock("../utils/ai.js", () => ({
  createChatCompletionWithDynamicTokens: createCompletionMock,
}));

import { generatePushPayloadsForUser, startPushCron } from "./pushCron.js";

describe("pushCron service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T11:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("generates overdue mission and Nebula rediscovery payloads with AI copy and fallback", async () => {
    resFindMock.mockReturnValueOnce({
      lean: vi.fn().mockResolvedValueOnce([
        {
          title: "Ship MVP",
          targetDate: new Date("2026-06-14T11:00:00.000Z"),
        },
      ]),
    });
    getDailyFallbackMock.mockResolvedValueOnce({
      resource: { _id: "res-1", title: "Redis Caching Guide", description: "Patterns" },
      reason: "Searched recently",
      tier: "search",
    });
    createCompletionMock
      .mockResolvedValueOnce({ choices: [{ message: { content: "Finish Ship MVP now." } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: "Open Redis Caching Guide today." } }] });
    ledgerCreateMock.mockResolvedValueOnce({ _id: "led-1" });
    signAckTokenMock.mockReturnValueOnce("ack-1");

    const payloads = await generatePushPayloadsForUser("u1");
    expect(payloads).toHaveLength(2);
    expect(payloads[0]).toMatchObject({ title: "Overdue Mission", body: "Finish Ship MVP now.", url: "/missions" });
    expect(payloads[1]).toMatchObject({
      title: "Nebula: Redis Caching Guide",
      body: "Open Redis Caching Guide today.",
      url: "/library?resource=res-1",
      ackToken: "ack-1",
    });
  });

  it("falls back to static copy when AI fails and handles mission due today", async () => {
    resFindMock.mockReturnValueOnce({
      lean: vi.fn().mockResolvedValueOnce([
        { title: "Study Graphs", targetDate: new Date("2026-06-15T11:00:00.000Z") },
      ]),
    });
    getDailyFallbackMock.mockResolvedValueOnce(null);
    createCompletionMock.mockRejectedValueOnce(new Error("429"));

    const payloads = await generatePushPayloadsForUser("u1");
    expect(payloads).toHaveLength(1);
    expect(payloads[0].title).toBe("Mission Due Today");
    expect(payloads[0].body).toContain("Study Graphs");
  });

  it("schedules hourly push job and per-minute reminders job and delivers via Web Push & FCM", async () => {
    startPushCron();
    expect(cronScheduleMock).toHaveBeenCalledWith("0 * * * *", expect.any(Function));
    expect(cronScheduleMock).toHaveBeenCalledWith("* * * * *", expect.any(Function));

    const runPushJob = cronScheduleMock.mock.calls[0][1];
    const runRemindersJob = cronScheduleMock.mock.calls[1][1];

    // Push job: one user at 11:00 UTC with expired 410 subscription + FCM token
    const saveUser = vi.fn().mockResolvedValue(undefined);
    const modifiedSpy = vi.fn(() => true);
    const userAt11: any = {
      uid: "u1",
      timezone: "UTC",
      pushSubscriptions: [{ endpoint: "https://push/1", keys: { p256dh: "k", auth: "a" } }],
      fcmTokens: ["fcm-1"],
      isModified: modifiedSpy,
      save: saveUser,
    };
    userFindMock.mockResolvedValueOnce([userAt11]);
    resFindMock.mockReturnValueOnce({ lean: vi.fn().mockResolvedValueOnce([]) });
    getDailyFallbackMock.mockResolvedValueOnce({
      resource: { _id: "r1", title: "Note" },
      reason: "Revisit",
      tier: "decay",
    });
    createCompletionMock.mockResolvedValueOnce({ choices: [{ message: { content: "Check Note." } }] });
    ledgerCreateMock.mockResolvedValueOnce({ _id: "l1" });
    signAckTokenMock.mockReturnValueOnce("ack-t");
    webpushSendMock.mockRejectedValueOnce({ statusCode: 410 });
    sendFcmToUserMock.mockResolvedValue(undefined);

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    await runPushJob();
    logSpy.mockRestore();

    expect(userAt11.pushSubscriptions).toHaveLength(0);
    expect(sendFcmToUserMock).toHaveBeenCalled();
    expect(saveUser).toHaveBeenCalled();

    // Reminders job: sends due reminder and clears remindAt
    const saveReminderRes = vi.fn().mockResolvedValue(undefined);
    const overdueRes: any = {
      _id: "rem-1",
      ownerId: "u1",
      title: "Call Mentor",
      remindAt: new Date("2026-06-15T10:59:00.000Z"),
      save: saveReminderRes,
    };
    resFindMock.mockReturnValueOnce({ populate: vi.fn().mockResolvedValue([overdueRes]) });
    userFindMock.mockResolvedValueOnce([
      {
        uid: "u1",
        pushSubscriptions: [{ endpoint: "https://push/2", keys: {} }],
        fcmTokens: ["fcm-1"],
        isModified: () => false,
        save: vi.fn(),
      },
    ]);
    ledgerCreateMock.mockResolvedValueOnce({ _id: "l2" });
    signAckTokenMock.mockReturnValueOnce("ack-rem");
    webpushSendMock.mockResolvedValueOnce({});

    await runRemindersJob();
    expect(overdueRes.remindAt).toBeNull();
    expect(saveReminderRes).toHaveBeenCalled();
  });
});
