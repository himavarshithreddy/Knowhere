import OpenAI from "openai";
import { config } from "../config.js";
import { createChatCompletionWithDynamicTokens } from "../utils/ai.js";
import type { IntentType, ExtractedMetadata } from "@knowhere/shared";

// Create the OpenAI client for OpenRouter. We initialize it lazily if needed.
let ai: OpenAI | null = null;
if (config.openRouterKey) {
  ai = new OpenAI({ 
    baseURL: "https://openrouter.ai/api/v1",
    apiKey: config.openRouterKey 
  });
}

export interface ClassificationResult {
  intentType: IntentType;
  tags: string[];
  aiDescription?: string;
}

export const classifyResource = async (
  title: string,
  description: string,
  url?: string,
  metadata?: ExtractedMetadata,
  transcript?: string
): Promise<ClassificationResult> => {
  const contentToAnalyze = [
    title,
    description,
    url,
    metadata?.title,
    metadata?.description,
    metadata?.caption,
    metadata?.content,
    metadata?.tags ? `Tags: ${metadata.tags.join(', ')}` : '',
    metadata?.siteName,
    transcript ? `Spoken Video/Reel Transcript:\n${transcript.slice(0, 6000)}` : ''
  ].filter(Boolean).join("\n\n");

  // If Gemini is available, use it for intelligent classification
  if (ai) {
    try {
      const prompt = `Analyze the following saved web resource or note content and classify it.
        
Content:
"""
${contentToAnalyze}
"""

Task 1: Determine the user's intent for saving this resource.
- "mission": if it relates to building, creating, coding, launching something, learning, achieving, reading, or a personal challenge.
- "knowledge": if it's a tutorial, article, reference, guide, or tool that doesn't fit the above.
- "unclassified": if you cannot determine the intent.

Task 2: Extract 1-5 highly relevant topic tags or phrases based on the subject, theme, and specific content described in the title and description. Do NOT just tag based on the format (e.g., do not just tag as "video" or "article" unless the content itself is about videography). Tags can be multi-word phrases (e.g., "web development", "react native", "fitness tracking"). Use lowercase alphanumeric characters, spaces, and hyphens only.

Task 3: ${transcript ? "Because this is a video or Instagram Reel transcript, generate a clear, information-dense 3 to 5 sentence summary capturing the specific topics, concepts, tools, steps, and key takeaways actually spoken in the video so an AI assistant can recall its exact contents later. Do not use emojis." : "Generate a short, 1-2 sentence description summarizing what this resource is and why it might be useful. Do not use emojis."}`;

      const response = await createChatCompletionWithDynamicTokens(
        ai,
        {
          model: "google/gemini-2.5-flash",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.1,
          response_format: {
          type: "json_schema",
          json_schema: {
            name: "classification_result",
            strict: true,
            schema: {
              type: "object",
              properties: {
                intentType: {
                  type: "string",
                  enum: ["unclassified", "knowledge", "mission"]
                },
                tags: {
                  type: "array",
                  items: { type: "string" },
                  description: "1 to 5 highly relevant topic tags or phrases based on the content, subject, and theme, not just the format"
                },
                aiDescription: {
                  type: "string",
                  description: "A short, 1-2 sentence description or summary of what this resource is and why it's useful. Do not use emojis."
                }
              },
              required: ["intentType", "tags", "aiDescription"],
              additionalProperties: false
            }
          }
        }
      }, 1000);

      const content = response.choices[0]?.message?.content;
      if (content) {
        const result = JSON.parse(content);
        return {
          intentType: result.intentType as IntentType,
          tags: result.tags || [],
          aiDescription: result.aiDescription,
        };
      }
    } catch (err) {
      console.warn("Gemini classification failed, falling back to heuristics:", err);
    }
  }

  // Fallback to keyword heuristics if Gemini is unavailable or fails
  const fallback = fallbackClassification(contentToAnalyze, url);
  if (!fallback.aiDescription && transcript) {
    fallback.aiDescription = transcript.replace(/\s+/g, " ").trim().slice(0, 280);
  }
  return fallback;
};

const fallbackClassification = (content: string, url?: string): ClassificationResult => {
  const lowerContent = content.toLowerCase();
  
  let intentType: IntentType = "unclassified";
  
  const projectRegex = /\b(build|create|make|develop|launch|ship|deploy|saas|mvp|prototype)\b/i;
  const ideaRegex = /\b(startup idea|business idea|monetize|what if we|opportunity)\b/i;
  const goalRegex = /\b(learn|master|achieve|become|challenge|read 10|habit)\b/i;

  if (projectRegex.test(lowerContent) || ideaRegex.test(lowerContent) || goalRegex.test(lowerContent)) {
    intentType = "mission";
  }

  // Simple tag extraction based on a predefined list
  const possibleTags = [
    "react", "vue", "angular", "svelte", "javascript", "typescript", "node", "python", "go", "rust",
    "firebase", "mongodb", "postgres", "sql", "aws", "gcp", "azure", "docker", "kubernetes",
    "android", "ios", "react-native", "flutter", "swift", "kotlin",
    "css", "html", "tailwind", "ui", "ux", "design", "figma",
    "ai", "ml", "machine-learning", "llm", "data-science",
    "startup", "business", "marketing", "seo", "sales", "productivity", "fitness", "health"
  ];

  const tags = new Set<string>();
  
  // Check URL domain for hints
  if (url) {
    try {
      const hostname = new URL(url).hostname;
      if (hostname.includes("github") || hostname.includes("stackoverflow")) tags.add("open source");
    } catch {
      // invalid URL, ignore
    }
  }

  // Check content against possible tags
  for (const tag of possibleTags) {
    if (new RegExp(`\\b${tag}\\b`, 'i').test(lowerContent)) {
      tags.add(tag);
      if (tags.size >= 5) break;
    }
  }

  return {
    intentType,
    tags: Array.from(tags)
  };
};
