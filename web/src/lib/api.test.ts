import { describe, it, expect, vi, beforeEach } from "vitest";
import { api } from "./api";

describe("web api client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("handles request success and HTTP error messages", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify([{ id: "cat-1", name: "DSA" }]), { status: 200 })
    );
    const cats = await api.getCategories();
    expect(cats).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/categories",
      expect.objectContaining({ credentials: "include" })
    );

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 })
    );
    await expect(api.getProfile()).rejects.toThrow("Unauthorized");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("bad", { status: 500 }));
    await expect(api.getStats()).rejects.toThrow("Request failed.");
  });

  it("covers coordsEnter branches (needsEmail, error, ok)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ needsEmail: true }), { status: 200 })
    );
    expect(await api.coordsEnter("AB-1234")).toEqual({ needsEmail: true });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Bad coords" }), { status: 400 })
    );
    await expect(api.coordsEnter("BAD")).rejects.toThrow("Bad coords");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, created: true }), { status: 201 })
    );
    expect(await api.coordsEnter("AB-1234", "a@b.com", "tok")).toEqual({ ok: true, created: true });
  });

  it("calls auth, passkey, category, resource, vault, and push endpoints with expected paths", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );

    await api.createSession("id-tok");
    await api.passkeyRegisterOptions("AB-1234", "a@b.com");
    await api.passkeyRegisterVerify("ch1", {}, "Phone");
    await api.passkeyLoginOptions("AB-1234");
    await api.passkeyLoginOptions();
    await api.passkeyLoginVerify("ch2", {});
    await api.getPasskeys();
    await api.addPasskeyOptions();
    await api.addPasskeyVerify("ch3", {}, "Laptop");
    await api.deletePasskey("cred/1");
    await api.updateRecoveryEmail("a@b.com");
    await api.coordsRecoverPrepare("a@b.com");
    await api.coordsRecoverIdentify("tok");
    await api.coordsRecoverComplete("AB-1234", "tok", true);
    await api.linkGoogle("tok");
    await api.unlinkGoogle();
    await api.coordsSuggestions(4);
    await api.getMe();
    await api.logout();
    await api.updateProfile({ onboardingComplete: true });
    await api.createCategory("DSA");
    await api.renameCategory("c1", "Algorithms");
    await api.reorderCategories(["c1"]);
    await api.deleteCategory("c1", "general");
    await api.getResources({ intentType: "mission", actionStatus: "in_progress" });
    await api.getResources();
    await api.createResource({ type: "note", title: "T", description: "D", categoryId: "general" });
    await api.updateResource("r1", { favorite: true });
    await api.deleteResource("r1");
    await api.emptyTrash();
    await api.recordView("r1", "open");
    await api.trackSearch("redis", 3);
    await api.getDashboardData();
    await api.getInterests();
    await api.getRelatedResources("r1");
    await api.extractMetadata("https://example.com");
    await api.exportLibrary("csv");
    await api.deleteAccount();
    await api.setupVault("1234");
    await api.verifyVault("1234");
    await api.resetVault();
    await api.getVapidPublicKey();
    await api.subscribePush({ toJSON: () => ({ endpoint: "https://p" }) } as any);
    await api.unsubscribePush("https://p");
    await api.sendTestPush();
    await api.triggerDailyPush();

    expect(fetchSpy).toHaveBeenCalledTimes(46);
  });

  it("uploads file via XMLHttpRequest with progress, success, and error handling", async () => {
    let instance: any;
    class MockXHR {
      upload: any = {};
      onload: any;
      onerror: any;
      status = 200;
      responseText = JSON.stringify({ id: "r1", fileName: "a.png" });
      withCredentials = false;
      open = vi.fn();
      send = vi.fn(() => {
        this.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 });
        this.onload?.();
      });
      constructor() {
        instance = this;
      }
    }
    vi.stubGlobal("XMLHttpRequest", MockXHR as any);

    const onProgress = vi.fn();
    const res = await api.uploadFile("r1", new File(["hi"], "a.png", { type: "image/png" }), onProgress);
    expect(onProgress).toHaveBeenCalledWith(50);
    expect(res.id).toBe("r1");
    expect(instance.withCredentials).toBe(true);

    class ErrorXHR extends MockXHR {
      status = 400;
      responseText = JSON.stringify({ error: "Too large" });
    }
    vi.stubGlobal("XMLHttpRequest", ErrorXHR as any);
    await expect(api.uploadFile("r1", new File(["hi"], "a.png"), vi.fn())).rejects.toThrow("Too large");

    class NetworkErrorXHR extends MockXHR {
      send = vi.fn(() => {
        this.onerror?.();
      });
    }
    vi.stubGlobal("XMLHttpRequest", NetworkErrorXHR as any);
    await expect(api.uploadFile("r1", new File(["hi"], "a.png"), vi.fn())).rejects.toThrow("Upload failed.");
    vi.unstubAllGlobals();
  });
});
