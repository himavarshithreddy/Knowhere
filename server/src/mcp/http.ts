import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import { createMcpServer } from "./server.js";
import { registerTools } from "./tools.js";
import { registerWidget } from "./widget.js";
import { registerPrompts } from "./prompts.js";
import { mcpContextStorage } from "../middleware/oauthAuth.js";

export const mcpRouter = express.Router();

// Map to hold active legacy SSE client connections
const transports = new Map<string, SSEServerTransport>();

function createConfiguredServer() {
  const sessionServer = createMcpServer();
  registerTools(sessionServer);
  registerWidget(sessionServer);
  registerPrompts(sessionServer);
  return sessionServer;
}

// Streamable HTTP transport (preferred by ChatGPT & Claude MCP clients)
mcpRouter.post("/", async (req, res) => {
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  const sessionServer = createConfiguredServer();

  res.on("close", () => {
    transport.close().catch(() => {});
    sessionServer.close().catch(() => {});
  });

  await mcpContextStorage.run({ req }, async () => {
    await sessionServer.server.connect(transport);
    await transport.handleRequest(req as any, res as any, req.body);
  });
});

// Legacy SSE transport (/mcp and /mcp/sse)
mcpRouter.get(["/", "/sse"], async (req, res) => {
  const transport = new SSEServerTransport("/mcp/messages", res);
  const sessionServer = createConfiguredServer();

  transports.set(transport.sessionId, transport);

  res.on("close", () => {
    transports.delete(transport.sessionId);
    sessionServer.close().catch(() => {});
  });

  await mcpContextStorage.run({ req }, async () => {
    await sessionServer.server.connect(transport);
  });
});

mcpRouter.post("/messages", async (req, res) => {
  const sessionId = req.query.sessionId as string;
  const transport = transports.get(sessionId);

  if (transport) {
    await mcpContextStorage.run({ req }, async () => {
      await transport.handlePostMessage(req as any, res as any, req.body);
    });
  } else {
    res.status(400).send("Invalid or missing session ID");
  }
});
