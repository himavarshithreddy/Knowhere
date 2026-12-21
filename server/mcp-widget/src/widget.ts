import { App } from "@modelcontextprotocol/ext-apps";

const appClient = new App({ name: "KnowhereWidget", version: "1.0.0" });

function escapeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  return null;
}

function formatDate(raw: unknown): string {
  if (typeof raw !== "string" || !raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function renderResults(results: any[]) {
  const appElement = document.getElementById("app");
  if (!appElement) return;

  if (!results || results.length === 0) {
    appElement.innerHTML = `<div class="kw-empty">No matching memories found in Knowhere.</div>`;
    return;
  }

  const headerHtml = `
    <div class="kw-header">
      <span class="kw-brand"><span class="kw-dot"></span> Knowhere Memory</span>
      <span class="kw-count">${results.length} saved ${results.length === 1 ? "item" : "items"}</span>
    </div>
  `;

  const cardsHtml = results.map((result) => {
    const title = escapeHtml(result.title || "Untitled");
    const url = safeUrl(result.url);
    const type = escapeHtml(result.type || "link");
    const siteName = result.siteName ? `<span class="badge-site">· ${escapeHtml(result.siteName)}</span>` : "";
    const savedAt = formatDate(result.savedAt);
    const dateHtml = savedAt ? `<span class="badge-date">${escapeHtml(savedAt)}</span>` : "";

    const summary = result.whySaved || result.aiDescription || "";
    const descHtml = summary ? `<div class="result-desc">${escapeHtml(summary)}</div>` : "";

    const tags = Array.isArray(result.tags) ? result.tags.slice(0, 4) : [];
    const tagsHtml = tags.length > 0
      ? `<div class="result-tags">${tags.map((t: unknown) => `<span class="tag">#${escapeHtml(t)}</span>`).join("")}</div>`
      : "";

    const titleHtml = url
      ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${title}<span class="ext-arrow">↗</span></a>`
      : title;

    return `
      <div class="result-card">
        <div class="result-top">
          <div class="result-badges">
            <span class="badge-type">${type}</span>
            ${siteName}
          </div>
          ${dateHtml}
        </div>
        <div class="result-title">${titleHtml}</div>
        ${descHtml}
        ${tagsHtml}
      </div>
    `;
  }).join("");

  appElement.innerHTML = `${headerHtml}<div class="kw-grid">${cardsHtml}</div>`;
}

appClient.ontoolresult = (payload: any) => {
  if (payload.structuredContent?.results) {
    renderResults(payload.structuredContent.results);
  } else if (payload.structuredContent?.content) {
    renderResults([{
      title: payload.structuredContent.title,
      whySaved: payload.structuredContent.content,
      type: "note"
    }]);
  }
};

appClient.connect();
