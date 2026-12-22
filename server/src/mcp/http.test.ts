import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const {
  streamableConnectMock,
  handleRequestMock,
  sseHandlePostMock,
  sseSessionId,
} = vi.hoisted(() => ({
  streamableConnectMock: vi.fn(),
  handleRequestMock: vi.fn(),
  sseHandlePostMock: vi.fn(),
  sseSessionId: { value: "sse-sess-1" },
}));

vi.mock("@modelcontextprotocol/sdk/server/streamableHttp.js", () => ({
  StreamableHTTPServerTransport: class {
    handleRequest = handleRequestMock;
    close = vi.fn().mockResolvedValue(undefined);
  },
}));

vi.mock("@modelcontextprotocol/sdk/server/sse.js", () => ({
  SSEServerTransport: class {
    sessionId = sseSessionId.value;
    handlePostMessage = sseHandlePostMock;
  },
}));

vi.mock("./server.js", () => ({
  createMcpServer: () => ({
    server: { connect: streamableConnectMock },
    close: vi.fn().mockResolvedValue(undefined),
  }),
  mcpServer: {},
}));
vi.mock("./tools.js", () => ({ registerTools: vi.fn() }));
vi.mock("./widget.js", () => ({ registerWidget: vi.fn() }));
vi.mock("./prompts.js", () => ({ registerPrompts: vi.fn() }));

import { mcpRouter } from "./http.js";

describe("MCP HTTP router", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles Streamable HTTP POST /", async () => {
    streamableConnectMock.mockResolvedValueOnce(undefined);
    handleRequestMock.mockImplementationOnce(async (_req: any, res: any) => {
      res.status(200).json({ jsonrpc: "2.0", result: {} });
    });

    const app = express();
    app.use(express.json());
    app.use("/mcp", mcpRouter);

    const res = await request(app).post("/mcp").send({ jsonrpc: "2.0", method: "ping" });
    expect(res.status).toBe(200);
    expect(streamableConnectMock).toHaveBeenCalledTimes(1);
    expect(handleRequestMock).toHaveBeenCalledTimes(1);
  });

  it("returns 400 for /messages when sessionId is missing or invalid", async () => {
    const app = express();
    app.use(express.json());
    app.use("/mcp", mcpRouter);

    const res = await request(app).post("/mcp/messages?sessionId=unknown").send({});
    expect(res.status).toBe(400);
    expect(res.text).toContain("Invalid or missing session ID");
  });

  it("connects legacy SSE GET /sse and routes POST /messages for active session", async () => {
    const app = express();
    app.use(express.json());
    app.use("/mcp", mcpRouter);

    const server = app.listen(0);
    const addr: any = server.address();
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    streamableConnectMock.mockResolvedValueOnce(undefined);
    sseHandlePostMock.mockImplementationOnce(async (_req: any, res: any) => {
      res.status(202).send("accepted");
    });

    const ac = new AbortController();
    const sseFetch = fetch(`${baseUrl}/mcp/sse`, { signal: ac.signal }).catch(() => {});
    await new Promise((r) => setTimeout(r, 30));

    const msgRes = await fetch(`${baseUrl}/mcp/messages?sessionId=sse-sess-1`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "ping" }),
    });
    expect(msgRes.status).toBe(202);

    ac.abort();
    await sseFetch;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
});
