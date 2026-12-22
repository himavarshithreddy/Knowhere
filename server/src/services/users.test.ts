import { describe, it, expect, vi, beforeEach } from "vitest";

const { categoryCreateMock, userFindOneMock, userCreateMock } = vi.hoisted(() => ({
  categoryCreateMock: vi.fn(),
  userFindOneMock: vi.fn(),
  userCreateMock: vi.fn(),
}));

vi.mock("../models/index.js", () => ({
  Category: { create: categoryCreateMock },
  User: {
    findOne: userFindOneMock,
    create: userCreateMock,
  },
}));

import {
  createDefaultCategories,
  bootstrapGoogleUser,
  createCoordsUser,
} from "./users.js";

describe("users service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates default General category", async () => {
    await createDefaultCategories("u1");
    expect(categoryCreateMock).toHaveBeenCalledWith({
      categoryId: "general",
      userId: "u1",
      name: "General",
      normalizedName: "general",
      order: 0,
      isDefault: true,
    });
  });

  it("bootstrapGoogleUser updates linked Coords account without overwriting displayName", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const linked = {
      uid: "coords_1",
      authProvider: "coords",
      displayName: "AB-1234",
      email: "",
      photoURL: null,
      save,
    };
    userFindOneMock.mockResolvedValueOnce(linked);

    const res = await bootstrapGoogleUser({
      uid: "fb-1",
      email: " User@Example.com ",
      name: "Google Name",
      picture: "https://pic",
    } as any);

    expect(res).toBe(linked);
    expect(linked.displayName).toBe("AB-1234");
    expect(linked.email).toBe("user@example.com");
    expect(linked.photoURL).toBe("https://pic");
    expect(save).toHaveBeenCalled();
  });

  it("bootstrapGoogleUser updates existing Google user and creates new Google user with defaults", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const existingGoogle = {
      uid: "fb-2",
      authProvider: "google",
      displayName: "Old",
      email: "old@example.com",
      photoURL: null,
      save,
    };
    userFindOneMock.mockResolvedValueOnce(existingGoogle);
    await bootstrapGoogleUser({ uid: "fb-2", name: "New", email: "new@example.com", picture: "p" } as any);
    expect(existingGoogle.displayName).toBe("New");
    expect(save).toHaveBeenCalled();

    userFindOneMock.mockResolvedValueOnce(null);
    userCreateMock.mockResolvedValueOnce({ uid: "fb-3" });
    const created = await bootstrapGoogleUser({ uid: "fb-3" } as any);
    expect(created).toEqual({ uid: "fb-3" });
    expect(userCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({ uid: "fb-3", authProvider: "google", displayName: "Traveler" })
    );
    expect(categoryCreateMock).toHaveBeenCalledWith(expect.objectContaining({ userId: "fb-3" }));
  });

  it("createCoordsUser enforces unique coords & email and creates user with initial passkey", async () => {
    userFindOneMock.mockResolvedValueOnce({ uid: "taken" });
    await expect(createCoordsUser("AB-1234")).rejects.toThrow("Those Coords are already claimed");

    userFindOneMock.mockResolvedValueOnce(null).mockResolvedValueOnce({ uid: "dup-email" });
    await expect(createCoordsUser("AB-1234", "DUP@EXAMPLE.COM")).rejects.toThrow("An account with this email already exists");

    userFindOneMock.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    userCreateMock.mockImplementationOnce(async (doc: any) => doc);

    const passkey = {
      credentialId: "cred-1",
      publicKey: "pk",
      counter: 0,
      transports: ["internal"],
      deviceName: "Pixel",
      createdAt: new Date(),
    };
    const user: any = await createCoordsUser("XY-4321", " Me@Test.com ", "fb-linked", passkey);
    expect(user.authProvider).toBe("coords");
    expect(user.firebaseUid).toBe("fb-linked");
    expect(user.email).toBe("me@test.com");
    expect(user.passkeys).toHaveLength(1);
    expect(categoryCreateMock).toHaveBeenCalledWith(expect.objectContaining({ userId: user.uid }));
  });
});
