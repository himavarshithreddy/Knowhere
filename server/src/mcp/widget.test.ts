import { describe, it, expect, vi } from "vitest";

const { registerAppResourceMock } = vi.hoisted(() => ({
  registerAppResourceMock: vi.fn(),
}));

vi.mock("@modelcontextprotocol/ext-apps/server", () => ({
  registerAppResource: registerAppResourceMock,
}));

import { registerWidget } from "./widget.js";

describe("MCP widget resource", () => {
  it("registers ui://knowhere/search-results.html and serves widget HTML", async () => {
    const fakeServer: any = {};
    registerWidget(fakeServer);

    expect(registerAppResourceMock).toHaveBeenCalledWith(
      fakeServer,
      "Search Results Widget",
      "ui://knowhere/search-results.html",
      { description: "Interactive UI for Knowhere search results" },
      expect.any(Function)
    );

    const loader = registerAppResourceMock.mock.calls[0][4];
    const result = await loader();
    expect(result.contents[0]).toMatchObject({
      uri: "ui://knowhere/search-results.html",
      mimeType: "text/html;profile=mcp-app",
    });
    expect(result.contents[0].text.length).toBeGreaterThan(20);
  });
});
