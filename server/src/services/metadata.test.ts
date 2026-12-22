import { describe, it, expect, vi, beforeEach } from "vitest";

const { assertSafePublicUrlMock, safeFetchMock, fetchWithBrowserMock } = vi.hoisted(() => ({
  assertSafePublicUrlMock: vi.fn(),
  safeFetchMock: vi.fn(),
  fetchWithBrowserMock: vi.fn(),
}));

vi.mock("../utils/security.js", () => ({
  assertSafePublicUrl: assertSafePublicUrlMock,
  safeFetch: safeFetchMock,
}));
vi.mock("./browser.js", () => ({
  fetchWithBrowser: fetchWithBrowserMock,
}));

import { extractMetadata } from "./metadata.js";

describe("metadata service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    assertSafePublicUrlMock.mockImplementation(async (raw: string) => new URL(raw));
  });

  it("extracts X status via oEmbed and caches subsequent calls", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          author_name: "Alice",
          html: '<blockquote><p>Hello &amp; welcome <a href="https://x.com">link</a></p></blockquote>',
        }),
        { status: 200 }
      )
    );

    const first = await extractMetadata("https://x.com/alice/status/123456");
    expect(first).toMatchObject({
      title: "Alice on X",
      description: "Hello & welcome link",
      siteName: "X",
      author: "Alice",
    });

    const cached = await extractMetadata("https://x.com/alice/status/123456");
    expect(cached).toEqual(first);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("extracts YouTube oEmbed + ytInitialData description and keywords", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          title: "React Hooks Deep Dive",
          author_name: "Dev Channel",
          thumbnail_url: "https://i.ytimg.com/vi/abc/hq.jpg",
        }),
        { status: 200 }
      )
    );
    const ytHtml = `
      <html><head><meta name="keywords" content="react, hooks, frontend"></head>
      <body><script>var ytInitialData = ${JSON.stringify({
        contents: {
          twoColumnWatchNextResults: {
            results: {
              results: {
                contents: [
                  {},
                  { videoSecondaryInfoRenderer: { attributedDescription: { content: "Full YT description" } } },
                ],
              },
            },
          },
        },
      })};</script></body></html>`;
    safeFetchMock.mockResolvedValueOnce(new Response(ytHtml, { status: 200 }));

    const res = await extractMetadata("https://www.youtube.com/watch?v=abc");
    expect(res).toMatchObject({
      title: "React Hooks Deep Dive",
      description: "Full YT description",
      tags: ["react", "hooks", "frontend"],
      siteName: "YouTube",
      author: "Dev Channel",
    });
  });

  it("extracts Instagram via Microlink and parses quoted caption", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: "success",
          data: {
            title: "Reel by creator",
            description: 'creator on Instagram: “Learn Redis in 60 seconds”',
            author: "creator",
            image: { url: "https://cdn.ig/thumb.jpg" },
          },
        }),
        { status: 200 }
      )
    );

    const res = await extractMetadata("https://www.instagram.com/reel/XYZ/");
    expect(res).toMatchObject({
      title: "Reel by creator",
      caption: "Learn Redis in 60 seconds",
      siteName: "Instagram",
    });
  });

  it("extracts generic HTML OpenGraph tags, skips profile images, and parses article:tag", async () => {
    const html = `
      <html><head>
        <meta property="og:title" content="Distributed Systems Guide">
        <meta property="og:description" content="Caching and consensus">
        <meta property="og:image" content="https://pbs.twimg.com/profile_images/avatar.png">
        <meta property="twitter:image" content="/cover.png">
        <meta property="og:site_name" content="bytebytego">
        <meta name="keywords" content="caching, systems">
        <meta property="article:tag" content="distributed">
        <meta name="author" content="Alex Xu">
        <link rel="icon" href="/favicon.png">
      </head><body><article>Main article body text</article></body></html>`;
    safeFetchMock.mockResolvedValueOnce(new Response(html, { status: 200 }));

    const res = await extractMetadata("https://blog.bytebytego.com/p/caching");
    expect(res).toMatchObject({
      title: "Distributed Systems Guide",
      description: "Caching and consensus",
      imageUrl: "https://blog.bytebytego.com/cover.png",
      faviconUrl: "https://blog.bytebytego.com/favicon.png",
      siteName: "Bytebytego",
      tags: ["caching", "systems", "distributed"],
      author: "Alex Xu",
    });
  });

  it("falls back to Playwright on bot challenge or Notion domain, and URL fallback on HTTP-only errors", async () => {
    fetchWithBrowserMock.mockResolvedValueOnce(
      "<html><head><title>My Notion Doc</title></head><body><div class='notion-page-content'>Notes</div></body></html>"
    );
    const notion = await extractMetadata("https://www.notion.so/team/My-Doc-123");
    expect(notion).toMatchObject({ title: "My Notion Doc" });
    expect(fetchWithBrowserMock).toHaveBeenCalled();

    safeFetchMock.mockResolvedValueOnce(new Response("<title>Just a moment...</title>", { status: 200 }));
    fetchWithBrowserMock.mockResolvedValueOnce("<html><head><title>Real Page</title></head><body>Ok</body></html>");
    const cf = await extractMetadata("https://protected.example.org/post");
    expect(cf.title).toBe("Real Page");

    safeFetchMock.mockResolvedValueOnce(new Response("err", { status: 500 }));
    const gh = await extractMetadata("https://github.com/facebook/react");
    expect(gh).toMatchObject({
      title: "facebook/react | GitHub",
      siteName: "Github",
      previewUnavailable: true,
    });
  });

  it("covers fallbackTitleFromUrl variants for LinkedIn profiles, Medium posts, and generic URLs", async () => {
    safeFetchMock.mockResolvedValue(new Response("err", { status: 403 }));
    fetchWithBrowserMock.mockRejectedValue(new Error("blocked"));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const li = await extractMetadata("https://www.linkedin.com/in/ada-lovelace/");
    expect(li.title).toBe("Ada Lovelace | LinkedIn");

    const med = await extractMetadata("https://medium.com/@dev/how-caching-works-abcdef123456");
    expect(med.title).toBe("How Caching Works | Medium");

    const gen = await extractMetadata("https://docs.example.io/guides/distributed-locks.html");
    expect(gen.title).toBe("Distributed Locks | Example");

    warnSpy.mockRestore();
    logSpy.mockRestore();
  });
});
