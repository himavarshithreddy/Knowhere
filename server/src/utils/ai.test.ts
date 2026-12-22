import { describe, it, expect, vi } from "vitest";
import type OpenAI from "openai";
import { createChatCompletionWithDynamicTokens } from "./ai.js";

describe("createChatCompletionWithDynamicTokens", () => {
  it("applies defaultMaxTokens when max_tokens is undefined", async () => {
    const create = vi.fn().mockResolvedValue({ id: "ok" });
    const ai = { chat: { completions: { create } } } as unknown as OpenAI;

    const res = await createChatCompletionWithDynamicTokens(
      ai,
      { model: "m", messages: [{ role: "user", content: "hi" }] },
      512
    );

    expect(res).toEqual({ id: "ok" });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ max_tokens: 512 }));
  });

  it("preserves explicit max_tokens and does not overwrite it", async () => {
    const create = vi.fn().mockResolvedValue({ id: "explicit" });
    const ai = { chat: { completions: { create } } } as unknown as OpenAI;

    await createChatCompletionWithDynamicTokens(
      ai,
      { model: "m", messages: [{ role: "user", content: "hi" }], max_tokens: 120 },
      512
    );

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ max_tokens: 120 }));
  });

  it("retries with availableTokens - 5 on quota error", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const create = vi
      .fn()
      .mockRejectedValueOnce(new Error("only 150 tokens are available but you requested 500"))
      .mockResolvedValueOnce({ id: "retried" });
    const ai = { chat: { completions: { create } } } as unknown as OpenAI;

    const res = await createChatCompletionWithDynamicTokens(
      ai,
      { model: "m", messages: [{ role: "user", content: "hi" }] },
      500
    );

    expect(res).toEqual({ id: "retried" });
    expect(create).toHaveBeenNthCalledWith(2, expect.objectContaining({ max_tokens: 145 }));
    warnSpy.mockRestore();
  });

  it("clamps safeMaxTokens to at least 1 when available tokens <= 5", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const create = vi
      .fn()
      .mockRejectedValueOnce(new Error("only 3 tokens are available"))
      .mockResolvedValueOnce({ id: "min" });
    const ai = { chat: { completions: { create } } } as unknown as OpenAI;

    await createChatCompletionWithDynamicTokens(
      ai,
      { model: "m", messages: [{ role: "user", content: "hi" }] },
      100
    );

    expect(create).toHaveBeenNthCalledWith(2, expect.objectContaining({ max_tokens: 1 }));
    warnSpy.mockRestore();
  });

  it("rethrows retry error when second attempt fails", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const create = vi
      .fn()
      .mockRejectedValueOnce(new Error("only 50 tokens are available"))
      .mockRejectedValueOnce(new Error("downstream 500"));
    const ai = { chat: { completions: { create } } } as unknown as OpenAI;

    await expect(
      createChatCompletionWithDynamicTokens(
        ai,
        { model: "m", messages: [{ role: "user", content: "hi" }] },
        200
      )
    ).rejects.toThrow("downstream 500");
    warnSpy.mockRestore();
  });

  it("rethrows non-token-limit errors directly without retrying", async () => {
    const create = vi.fn().mockRejectedValueOnce(new Error("rate limit exceeded"));
    const ai = { chat: { completions: { create } } } as unknown as OpenAI;

    await expect(
      createChatCompletionWithDynamicTokens(
        ai,
        { model: "m", messages: [{ role: "user", content: "hi" }] },
        200
      )
    ).rejects.toThrow("rate limit exceeded");
    expect(create).toHaveBeenCalledTimes(1);
  });
});
