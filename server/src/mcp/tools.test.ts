import { describe, it, expect, vi, beforeEach } from "vitest";
import { registerTools } from "./tools.js";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { extractUserFromMcpContext, extractScopesFromMcpContext } from "../middleware/oauthAuth.js";
import { contextualRecall } from "../services/recall.js";
import { Resource, Category } from "../models/index.js";

vi.mock("@modelcontextprotocol/ext-apps/server", () => ({
  registerAppTool: vi.fn()
}));
vi.mock("../middleware/oauthAuth.js", () => ({
  extractUserFromMcpContext: vi.fn(),
  extractScopesFromMcpContext: vi.fn().mockReturnValue(["knowhere:read", "knowhere:write"])
}));
vi.mock("../services/recall.js", () => ({
  contextualRecall: vi.fn()
}));
vi.mock("../services/embedding.js", () => ({
  generateResourceEmbedding: vi.fn().mockResolvedValue(null)
}));
vi.mock("../services/classifier.js", () => ({
  classifyResource: vi.fn().mockResolvedValue({ intentType: "knowledge", tags: [], aiDescription: "" })
}));
vi.mock("../services/transcription.js", () => ({
  enqueueResourceTranscription: vi.fn(),
  isTranscribableUrl: vi.fn().mockReturnValue(false)
}));
vi.mock("../models/index.js", () => ({
  Resource: {
    findOne: vi.fn(),
    findById: vi.fn().mockResolvedValue(null),
    create: vi.fn(),
    updateOne: vi.fn().mockResolvedValue({}),
    updateMany: vi.fn().mockResolvedValue({})
  },
  Category: {
    find: vi.fn().mockReturnValue({ sort: vi.fn().mockResolvedValue([]) }),
    findOne: vi.fn(),
    create: vi.fn()
  },
  SearchEvent: {
    create: vi.fn().mockResolvedValue({})
  },
  InteractionEvent: {
    create: vi.fn().mockResolvedValue({})
  }
}));

describe("MCP Tools", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(extractScopesFromMcpContext).mockReturnValue(["knowhere:read", "knowhere:write"]);
  });

  it("should register all 7 MCP tools", () => {
    registerTools();
    expect(registerAppTool).toHaveBeenCalledTimes(7);
    const names = vi.mocked(registerAppTool).mock.calls.map((call: any) => call[1]);
    expect(names).toEqual(expect.arrayContaining([
      "search",
      "fetch",
      "list_categories",
      "save_resource",
      "update_resource",
      "delete_resource",
      "create_category"
    ]));
  });

  describe("search handler", () => {
    it("should return auth error if no user", async () => {
      registerTools();
      const searchHandler = vi.mocked(registerAppTool).mock.calls.find((c: any) => c[1] === "search")![3];

      vi.mocked(extractUserFromMcpContext).mockReturnValue(null);
      const res = await searchHandler({ query: "test" }, {});
      expect((res as any).isError).toBe(true);
      expect((res as any)._meta["mcp/www_authenticate"]).toBeDefined();
    });

    it("should return empty results for blank query without calling hybridSearch", async () => {
      registerTools();
      const searchHandler = vi.mocked(registerAppTool).mock.calls.find((c: any) => c[1] === "search")![3];

      vi.mocked(extractUserFromMcpContext).mockReturnValue({ uid: "user1" });
      const res: any = await searchHandler({ query: "   " }, {});
      expect(contextualRecall).not.toHaveBeenCalled();
      expect(res.structuredContent.results).toEqual([]);
    });

    it("should clamp limit to [1, 20] and return structured results", async () => {
      registerTools();
      const searchHandler = vi.mocked(registerAppTool).mock.calls.find((c: any) => c[1] === "search")![3];

      vi.mocked(extractUserFromMcpContext).mockReturnValue({ uid: "user1" });
      vi.mocked(contextualRecall).mockResolvedValue([{
        resource: {
          _id: "doc1",
          title: "Striver DSA Playlist",
          url: "https://youtube.com/watch?v=123",
          type: "link",
          description: "Best DP and recursion playlist",
          metadata: { siteName: "YouTube" },
          tags: ["dsa", "youtube"]
        } as any,
        score: 0.9,
        semanticScore: 0.9,
        matchType: "semantic"
      }]);

      const res: any = await searchHandler({ query: "test", limit: 99 }, {});
      expect(contextualRecall).toHaveBeenCalledWith("user1", "test", { limit: 20 });
      expect(res.isError).toBeUndefined();
      expect(res.structuredContent.reminder).toContain("Highlight and prioritize");
      expect(res.structuredContent.results).toHaveLength(1);
      expect(res.structuredContent.results[0].title).toBe("Striver DSA Playlist");
      expect(res.structuredContent.results[0].whySaved).toBe("Best DP and recursion playlist");
      expect(res.structuredContent.results[0].siteName).toBe("YouTube");
      expect(res.structuredContent.results[0].score).toBe(0.9);
      expect(Resource.updateMany).toHaveBeenCalled();
    });
  });

  describe("fetch handler", () => {
    it("should reject invalid ObjectId without querying MongoDB", async () => {
      registerTools();
      const fetchHandler = vi.mocked(registerAppTool).mock.calls.find((c: any) => c[1] === "fetch")![3];

      vi.mocked(extractUserFromMcpContext).mockReturnValue({ uid: "user1" });
      const res: any = await fetchHandler({ id: "not-an-object-id" }, {});
      expect(res.isError).toBe(true);
      expect(Resource.findOne).not.toHaveBeenCalled();
    });

    it("should enforce userId, deletedAt: null, and locked: { $ne: true } when fetching", async () => {
      registerTools();
      const fetchHandler = vi.mocked(registerAppTool).mock.calls.find((c: any) => c[1] === "fetch")![3];

      vi.mocked(extractUserFromMcpContext).mockReturnValue({ uid: "user1" });
      vi.mocked(Resource.findOne).mockResolvedValue(null as any);

      const validId = "507f1f77bcf86cd799439011";
      const res: any = await fetchHandler({ id: validId }, {});
      expect(Resource.findOne).toHaveBeenCalledWith({
        _id: validId,
        userId: "user1",
        deletedAt: null,
        locked: { $ne: true }
      });
      expect(res.isError).toBe(true);
    });

    it("should return noteBody for authorized unlocked resource", async () => {
      registerTools();
      const fetchHandler = vi.mocked(registerAppTool).mock.calls.find((c: any) => c[1] === "fetch")![3];

      vi.mocked(extractUserFromMcpContext).mockReturnValue({ uid: "user1" });
      const validId = "507f1f77bcf86cd799439011";
      vi.mocked(Resource.findOne).mockResolvedValue({
        _id: validId,
        title: "My Note",
        noteBody: "Secret architecture plan",
      } as any);

      const res: any = await fetchHandler({ id: validId }, {});
      expect(res.isError).toBeUndefined();
      expect(res.structuredContent.content).toBe("Secret architecture plan");
    });
  });

  describe("list_categories handler", () => {
    it("should scope categories to authenticated user", async () => {
      registerTools();
      const listHandler = vi.mocked(registerAppTool).mock.calls.find((c: any) => c[1] === "list_categories")![3];

      vi.mocked(extractUserFromMcpContext).mockReturnValue({ uid: "user1" });
      vi.mocked(Category.find).mockReturnValue({
        sort: vi.fn().mockResolvedValue([{ categoryId: "general", name: "General" }])
      } as any);

      const res: any = await listHandler({}, {});
      expect(Category.find).toHaveBeenCalledWith({ userId: "user1" });
      expect(res.structuredContent.categories).toEqual([{ id: "general", name: "General" }]);
    });
  });

  describe("write tools (save, update, delete, create_category)", () => {
    it("should reject save_resource without knowhere:write scope", async () => {
      registerTools();
      const saveHandler = vi.mocked(registerAppTool).mock.calls.find((c: any) => c[1] === "save_resource")![3];

      vi.mocked(extractUserFromMcpContext).mockReturnValue({ uid: "user1" });
      vi.mocked(extractScopesFromMcpContext).mockReturnValue(["knowhere:read"]);

      const res: any = await saveHandler({ type: "note", noteBody: "hello" }, {});
      expect(res.isError).toBe(true);
      expect(Resource.create).not.toHaveBeenCalled();
    });

    it("should create a note via save_resource", async () => {
      registerTools();
      const saveHandler = vi.mocked(registerAppTool).mock.calls.find((c: any) => c[1] === "save_resource")![3];

      vi.mocked(extractUserFromMcpContext).mockReturnValue({ uid: "user1" });
      vi.mocked(Category.findOne).mockResolvedValue({ categoryId: "general" } as any);
      vi.mocked(Resource.create).mockResolvedValue({
        _id: "507f1f77bcf86cd799439012",
        title: "MCP Note",
        type: "note",
        categoryId: "general"
      } as any);

      const res: any = await saveHandler({ type: "note", title: "MCP Note", noteBody: "Saved from ChatGPT" }, {});
      expect(res.isError).toBeUndefined();
      expect(res.structuredContent).toEqual({
        id: "507f1f77bcf86cd799439012",
        title: "MCP Note",
        type: "note",
        categoryId: "general"
      });
    });

    it("should enforce locked: { $ne: true } on delete_resource", async () => {
      registerTools();
      const delHandler = vi.mocked(registerAppTool).mock.calls.find((c: any) => c[1] === "delete_resource")![3];

      vi.mocked(extractUserFromMcpContext).mockReturnValue({ uid: "user1" });
      vi.mocked(Resource.findOne).mockResolvedValue(null as any);

      const validId = "507f1f77bcf86cd799439011";
      const res: any = await delHandler({ id: validId }, {});
      expect(Resource.findOne).toHaveBeenCalledWith({
        _id: validId,
        userId: "user1",
        deletedAt: null,
        locked: { $ne: true }
      });
      expect(res.isError).toBe(true);
    });
  });
});
