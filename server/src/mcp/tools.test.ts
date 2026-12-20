import { describe, it, expect, vi, beforeEach } from "vitest";
import { registerTools } from "./tools.js";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { extractUserFromMcpContext } from "../middleware/oauthAuth.js";
import { hybridSearch } from "../services/search.js";
import { Resource, Category } from "../models/index.js";

vi.mock("@modelcontextprotocol/ext-apps/server", () => ({
  registerAppTool: vi.fn()
}));
vi.mock("../middleware/oauthAuth.js", () => ({
  extractUserFromMcpContext: vi.fn()
}));
vi.mock("../services/search.js", () => ({
  hybridSearch: vi.fn()
}));
vi.mock("../models/index.js", () => ({
  Resource: { findOne: vi.fn() },
  Category: { find: vi.fn().mockReturnValue({ sort: vi.fn().mockResolvedValue([]) }) }
}));

describe("MCP Tools", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should register search, fetch, and list_categories tools", () => {
    registerTools();
    expect(registerAppTool).toHaveBeenCalledTimes(3);
    const names = vi.mocked(registerAppTool).mock.calls.map((call: any) => call[1]);
    expect(names).toContain("search");
    expect(names).toContain("fetch");
    expect(names).toContain("list_categories");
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
      expect(hybridSearch).not.toHaveBeenCalled();
      expect(res.structuredContent.results).toEqual([]);
    });

    it("should clamp limit to [1, 20] and return structured results", async () => {
      registerTools();
      const searchHandler = vi.mocked(registerAppTool).mock.calls.find((c: any) => c[1] === "search")![3];

      vi.mocked(extractUserFromMcpContext).mockReturnValue({ uid: "user1" });
      vi.mocked(hybridSearch).mockResolvedValue([{
        resource: { _id: "doc1", title: "Doc 1", url: "http://doc", type: "link" } as any,
        score: 0.9,
        matchType: "semantic"
      }]);

      const res: any = await searchHandler({ query: "test", limit: 99 }, {});
      expect(hybridSearch).toHaveBeenCalledWith("user1", "test", { limit: 20 });
      expect(res.isError).toBeUndefined();
      expect(res.structuredContent.results).toHaveLength(1);
      expect(res.structuredContent.results[0].title).toBe("Doc 1");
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
});
