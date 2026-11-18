import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SERVER_VERSION } from "./constants.js";
import { registerPrompts } from "./prompts.js";
import { registerAllTools } from "./tools/index.js";
import type { ToolContext } from "./tools/types.js";

const INSTRUCTIONS = `Sirv AI Studio tools work on the user's Studio workspace.
- Not sure which tool fits? Call sirv_find_tools with the task in plain words.
- Image and video tools take a public file URL. To use a library file, pass its url from sirv_list_assets or sirv_get_asset.
- AI tools spend credits. Call sirv_get_usage to check the balance before you run many of them.
- List tools return ids and take limit and offset for paging.
- sirv_cdn_* tools work on files in the connected Sirv account, not on the Studio library.
- Library, product, Shopify, Supplier Portal and Sirv file tools take an optional orgId from sirv_list_organizations. Without it, they use the workspace the user signed in to.`;

export function createMcpServer(context: ToolContext): McpServer {
  const server = new McpServer(
    { name: "sirv-ai-mcp-server", version: SERVER_VERSION },
    // Well above a 500-asset bulk call; reject large records before schema validation.
    { instructions: INSTRUCTIONS, maxToolInputElements: 10_000 },
  );
  registerAllTools(server, context);
  registerPrompts(server);
  return server;
}
