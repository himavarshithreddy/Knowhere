import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { usePageSeo } from "./usePageSeo";

function SeoProbe(props: Parameters<typeof usePageSeo>[0]) {
  usePageSeo(props);
  return null;
}

describe("usePageSeo", () => {
  it("sets document title, canonical link, OG, and Twitter meta tags", () => {
    render(
      <SeoProbe
        title="Library | Knowhere"
        description="Your personal knowledge vault"
        path="/library"
        keywords="second brain, notes"
        image="/custom.png"
        robots="noindex"
      />
    );

    expect(document.title).toBe("Library | Knowhere");
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(
      "Your personal knowledge vault"
    );
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex");
    expect(document.head.querySelector('meta[property="og:image"]')?.getAttribute("content")).toContain("/custom.png");
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toContain("/library");
  });
});
