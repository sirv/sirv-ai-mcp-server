import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { openaiToolMeta } from "../openai/meta.js";

const NAME = "sirv_find_tools";

type ToolEntry = {
  name: string;
  title: string;
  description: string;
  annotations?: { readOnlyHint?: boolean };
};

// Words that match nearly every tool, so they would rank nothing.
const COMMON = new Set(
  "a an and are as at be by can do for from how i in into is it me my of on or please the this to tool tools use want what which with you your sirv studio".split(" "),
);

// Lower-case words with a plural s dropped, so "products" finds "product".
function words(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((word) => !COMMON.has(word))
    .map((word) => (word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word));
}

function score(query: string[], tool: ToolEntry): number {
  const name = new Set(words(tool.name.replaceAll("_", " ")));
  const title = new Set(words(tool.title));
  const description = new Set(words(tool.description));
  return query.reduce(
    (total, word) => total + (name.has(word) ? 5 : 0) + (title.has(word) ? 3 : 0) + (description.has(word) ? 1 : 0),
    0,
  );
}

function summary(description: string): string {
  const firstLine = description.split("\n")[0];
  return firstLine.match(/^.*?[.:](?=\s|$)/)?.[0] ?? firstLine;
}

// Every description ends with a "Credits:" line; a tool without one spends
// credits unless it only reads.
function spendsCredits(tool: ToolEntry): boolean {
  const credits = tool.description.match(/Credits: (\w+)/)?.[1];
  return credits ? credits !== "free" : tool.annotations?.readOnlyHint !== true;
}

const FindToolsSchema = z.object({
  query: z
    .string()
    .min(1)
    .max(200)
    .describe("The task in plain words, such as 'remove background', 'shopify image' or 'product alt text'"),
  limit: z.number().int().min(1).max(10).default(5).describe("Most tools to return, 1 to 10. Default: 5"),
}).strict();

/**
 * Registers sirv_find_tools and records every tool registered after it, so the
 * search reads the server's real tool list. Install it before the other tools.
 */
export function installToolSearch(server: McpServer): void {
  const tools: ToolEntry[] = [];
  const mutable = server as unknown as {
    registerTool: (name: string, config: Record<string, unknown>, handler: unknown) => unknown;
  };
  const registerTool = mutable.registerTool.bind(server);
  mutable.registerTool = (name, config, handler) => {
    tools.push({ name, ...(config as Omit<ToolEntry, "name">) });
    return registerTool(name, config, handler);
  };

  registerTool(
    NAME,
    {
      title: "Find Tools",
      description: `Find the right Sirv AI Studio tool for a task. Give the task in plain words in query, such as "remove background" or "shopify image".

Call it first when you are not sure which of this server's tools fits. When you already know the tool, call that tool directly.

It only searches this server's tool list: it runs no tool, calls no Studio API and changes nothing.

Returns up to limit tools (default 5), best match first, each with its name, title, a one-sentence summary and whether it spends credits. An empty list means that no tool matched: read tools/list instead.

Credits: free.`,
      inputSchema: FindToolsSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: openaiToolMeta("Finding tools...", "Tools found"),
    },
    async ({ query, limit }: z.output<typeof FindToolsSchema>) => {
      const queryWords = words(query);
      const matches = tools
        .map((tool) => ({ tool, score: score(queryWords, tool) }))
        .filter((match) => match.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map(({ tool }) => ({
          name: tool.name,
          title: tool.title,
          summary: summary(tool.description),
          spendsCredits: spendsCredits(tool),
        }));

      const text = matches.length
        ? matches
            .map((match) => `- ${match.name} (${match.title}): ${match.summary} ${match.spendsCredits ? "Spends credits." : "Free."}`)
            .join("\n")
        : `No tool matches "${query}". Call tools/list to see every tool.`;

      return { content: [{ type: "text", text }], structuredContent: { query, tools: matches } };
    },
  );
}
