import { describe, it, expect, vi, beforeEach } from "vitest";

const { createUserMock, getUserByEmailMock } = vi.hoisted(() => ({
  createUserMock: vi.fn(),
  getUserByEmailMock: vi.fn(),
}));

vi.mock("../firebase.js", () => ({
  firebaseAuth: () => ({
    createUser: createUserMock,
    getUserByEmail: getUserByEmailMock,
  }),
}));

import {
  createFirebaseRecoveryAccount,
  ensureFirebaseRecoveryAccount,
} from "./firebaseRecovery.js";

describe("firebaseRecovery service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a Firebase recovery account and returns its uid", async () => {
    createUserMock.mockResolvedValueOnce({ uid: "fb-new-1" });
    const uid = await createFirebaseRecoveryAccount("user@example.com");
    expect(uid).toBe("fb-new-1");
    expect(createUserMock).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "user@example.com",
        password: expect.any(String),
      })
    );
  });

  it("returns existingUid immediately when already set", async () => {
    const uid = await ensureFirebaseRecoveryAccount("user@example.com", "existing-fb-uid");
    expect(uid).toBe("existing-fb-uid");
    expect(createUserMock).not.toHaveBeenCalled();
  });

  it("looks up user by email when Firebase reports auth/email-already-exists", async () => {
    createUserMock.mockRejectedValueOnce({ code: "auth/email-already-exists" });
    getUserByEmailMock.mockResolvedValueOnce({ uid: "fb-existing-2" });

    const uid = await ensureFirebaseRecoveryAccount("dup@example.com");
    expect(uid).toBe("fb-existing-2");
    expect(getUserByEmailMock).toHaveBeenCalledWith("dup@example.com");
  });

  it("rethrows unexpected Firebase errors", async () => {
    createUserMock.mockRejectedValueOnce(Object.assign(new Error("boom"), { code: "auth/internal-error" }));
    await expect(ensureFirebaseRecoveryAccount("err@example.com")).rejects.toThrow("boom");
  });
});
