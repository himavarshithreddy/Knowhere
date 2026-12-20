import { z } from "zod";
import { mcpServer } from "./server.js";

export const registerPrompts = (targetServer = mcpServer) => {
  targetServer.prompt(
    "summarize_topic",
    "Search Knowhere for a topic and synthesize key insights from saved resources.",
    { topic: z.string().describe("Topic or question to research in Knowhere") },
    async ({ topic }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Search my Knowhere knowledge base for "${topic}" using the search tool, fetch the most relevant resources with fetch, and synthesize the key takeaways with source titles and URLs.`,
          },
        },
      ],
    })
  );

  targetServer.prompt(
    "review_missions",
    "Review active missions in Knowhere and suggest concrete next steps.",
    {},
    async () => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: "Search my Knowhere knowledge base for active missions and projects, summarize their current status, and propose the highest-leverage next actions.",
          },
        },
      ],
    })
  );
};
