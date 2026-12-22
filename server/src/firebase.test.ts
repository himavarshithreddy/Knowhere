import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  getAppsMock,
  initializeAppMock,
  certMock,
  getAuthMock,
  getFirestoreMock,
  getMessagingMock,
  getStorageMock,
  readFileSyncMock,
  mockConfig,
} = vi.hoisted(() => ({
  getAppsMock: vi.fn(),
  initializeAppMock: vi.fn(),
  certMock: vi.fn((x) => x),
  getAuthMock: vi.fn(() => "auth"),
  getFirestoreMock: vi.fn(() => "db"),
  getMessagingMock: vi.fn(() => "msg"),
  getStorageMock: vi.fn(() => ({ bucket: vi.fn((b) => `bucket:${b}`) })),
  readFileSyncMock: vi.fn(),
  mockConfig: {
    firebaseStorageBucket: "bkt",
    firebaseServiceAccountPath: "",
    firebaseServiceAccountJson: "",
  },
}));

vi.mock("node:fs", () => ({ readFileSync: readFileSyncMock }));
vi.mock("firebase-admin/app", () => ({
  getApps: getAppsMock,
  initializeApp: initializeAppMock,
  cert: certMock,
}));
vi.mock("firebase-admin/auth", () => ({ getAuth: getAuthMock }));
vi.mock("firebase-admin/firestore", () => ({ getFirestore: getFirestoreMock }));
vi.mock("firebase-admin/messaging", () => ({ getMessaging: getMessagingMock }));
vi.mock("firebase-admin/storage", () => ({ getStorage: getStorageMock }));
vi.mock("./config.js", () => ({ config: mockConfig }));

import {
  initFirebase,
  firebaseAuth,
  firebaseDb,
  firebaseMessaging,
  firebaseStorage,
  storageBucket,
} from "./firebase.js";

describe("firebase helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConfig.firebaseServiceAccountPath = "";
    mockConfig.firebaseServiceAccountJson = "";
  });

  it("skips init when already initialized, otherwise initializes from path or json or throws", () => {
    getAppsMock.mockReturnValueOnce([{}]);
    initFirebase();
    expect(initializeAppMock).not.toHaveBeenCalled();

    getAppsMock.mockReturnValueOnce([]);
    mockConfig.firebaseServiceAccountPath = "/tmp/sa.json";
    readFileSyncMock.mockReturnValueOnce(JSON.stringify({ project_id: "p1" }));
    initFirebase();
    expect(initializeAppMock).toHaveBeenCalledTimes(1);

    getAppsMock.mockReturnValueOnce([]);
    mockConfig.firebaseServiceAccountPath = "";
    mockConfig.firebaseServiceAccountJson = JSON.stringify({ project_id: "p2" });
    initFirebase();
    expect(initializeAppMock).toHaveBeenCalledTimes(2);

    getAppsMock.mockReturnValueOnce([]);
    mockConfig.firebaseServiceAccountJson = "";
    expect(() => initFirebase()).toThrow("Set FIREBASE_SERVICE_ACCOUNT_PATH");
  });

  it("exposes auth, firestore, messaging, storage, and bucket accessors", () => {
    expect(firebaseAuth()).toBe("auth");
    expect(firebaseDb()).toBe("db");
    expect(firebaseMessaging()).toBe("msg");
    expect(firebaseStorage()).toBeTruthy();
    expect(storageBucket()).toBe("bucket:bkt");
  });
});
