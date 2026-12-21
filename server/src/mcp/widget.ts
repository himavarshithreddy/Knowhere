import { registerAppResource } from "@modelcontextprotocol/ext-apps/server";
import { mcpServer } from "./server.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const registerWidget = (targetServer = mcpServer) => {
  const candidates = [
    path.resolve(__dirname, "../../mcp-widget/dist/widget.html"),
    path.resolve(__dirname, "../../../mcp-widget/dist/widget.html"),
  ];
  const widgetPath = candidates.find((p) => fs.existsSync(p)) ?? candidates[0];

  registerAppResource(
    targetServer,
    "Search Results Widget",
    "ui://knowhere/search-results.html",
    {
      description: "Interactive UI for Knowhere search results"
    },
    async () => {
      const content = fs.existsSync(widgetPath)
        ? fs.readFileSync(widgetPath, "utf-8")
        : "<!DOCTYPE html><html><body><div id='app'>Knowhere Search Results</div></body></html>";
      return {
        contents: [{
          uri: "ui://knowhere/search-results.html",
          mimeType: "text/html;profile=mcp-app",
          text: content
        }]
      };
    }
  );
};
