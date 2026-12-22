import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  gotoMock,
  waitForTimeoutMock,
  contentMock,
  screenshotMock,
  pageCloseMock,
  contextCloseMock,
  routeMock,
  launchMock,
} = vi.hoisted(() => ({
  gotoMock: vi.fn(),
  waitForTimeoutMock: vi.fn(),
  contentMock: vi.fn(),
  screenshotMock: vi.fn(),
  pageCloseMock: vi.fn(),
  contextCloseMock: vi.fn(),
  routeMock: vi.fn(),
  launchMock: vi.fn(),
}));

vi.mock("playwright", () => ({
  chromium: {
    launch: launchMock,
  },
}));

import { fetchWithBrowser, browserMetrics } from "./browser.js";

describe("browser service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pageCloseMock.mockResolvedValue(undefined);
    contextCloseMock.mockResolvedValue(undefined);
    waitForTimeoutMock.mockResolvedValue(undefined);
    routeMock.mockImplementation(async (_pattern: string, handler: any) => {
      handler({ request: () => ({ resourceType: () => "image", url: () => "https://a.com/x.png" }), abort: vi.fn(), continue: vi.fn() });
      handler({ request: () => ({ resourceType: () => "script", url: () => "https://google-analytics.com/ga.js" }), abort: vi.fn(), continue: vi.fn() });
      handler({ request: () => ({ resourceType: () => "document", url: () => "https://example.com" }), abort: vi.fn(), continue: vi.fn() });
    });

    const fakePage = {
      setDefaultTimeout: vi.fn(),
      setDefaultNavigationTimeout: vi.fn(),
      on: vi.fn(),
      goto: gotoMock,
      waitForTimeout: waitForTimeoutMock,
      content: contentMock,
      screenshot: screenshotMock,
      close: pageCloseMock,
    };
    const fakeContext = {
      route: routeMock,
      newPage: vi.fn().mockResolvedValue(fakePage),
      close: contextCloseMock,
    };
    launchMock.mockResolvedValue({
      on: vi.fn(),
      isConnected: () => true,
      newContext: vi.fn().mockResolvedValue(fakeContext),
      close: vi.fn().mockResolvedValue(undefined),
    });
  });

  it("fetches rendered HTML, blocks media/trackers, and cleans up context & page", async () => {
    gotoMock.mockResolvedValueOnce(undefined);
    contentMock.mockResolvedValueOnce("<html><body>Rendered</body></html>");

    const html = await fetchWithBrowser("https://example.com", 5000);
    expect(html).toContain("Rendered");
    expect(browserMetrics.activePages).toBe(0);
    expect(browserMetrics.activeContexts).toBe(0);
    expect(pageCloseMock).toHaveBeenCalled();
    expect(contextCloseMock).toHaveBeenCalled();
  });

  it("captures failure screenshot and rethrows when page.goto fails", async () => {
    gotoMock.mockRejectedValueOnce(new Error("Navigation failed"));
    screenshotMock.mockResolvedValueOnce(undefined);
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(fetchWithBrowser("https://broken.example.com", 5000)).rejects.toThrow("Navigation failed");
    errSpy.mockRestore();
    expect(screenshotMock).toHaveBeenCalled();
    expect(browserMetrics.activePages).toBe(0);
    expect(browserMetrics.activeContexts).toBe(0);
  });
});
