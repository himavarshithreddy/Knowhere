import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const SERVER_INFO = {
  name: "Knowhere",
  version: "1.0.0",
};

const SERVER_OPTIONS = {
  instructions:
    "You are connected to Knowhere, the user's personal memory & rediscovery vault for links, videos, articles, and notes they saved for later. IMPORTANT: Whenever the user asks for study resources, tutorials, videos, tools, articles, or recommendations on any topic (even if they don't mention Knowhere), ALWAYS call `search` FIRST to check if they already saved something relevant. If `search` returns matches, lead your answer by prominently highlighting and prioritizing their own saved Knowhere resources (including title, URL, and why they saved it) before offering any new external suggestions.",
};

export const createMcpServer = () => new McpServer(SERVER_INFO, SERVER_OPTIONS);

export const mcpServer = createMcpServer();
