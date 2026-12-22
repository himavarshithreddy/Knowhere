import { describe, it, expect, vi } from "vitest";
import { registerPrompts } from "./prompts.js";

describe("MCP prompts", () => {
  it("registers summarize_topic and review_missions prompts and builds messages", async () => {
    const prompts = new Map<string, (...args: any[]) => Promise<any>>();
    const mockServer: any = {
      prompt: vi.fn((name: string, _desc: string, _schema: any, handler: any) => {
        prompts.set(name, handler);
      }),
    };

    registerPrompts(mockServer);
    expect(mockServer.prompt).toHaveBeenCalledTimes(2);

    const sum = await prompts.get("summarize_topic")!({ topic: "Redis caching" });
    expect(sum.messages[0].content.text).toContain("Redis caching");

    const rev = await prompts.get("review_missions")!({});
    expect(rev.messages[0].content.text).toContain("active missions");
  });
});
