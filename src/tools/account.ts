import { z } from "zod";
import type { ToolRegistrar } from "./types.js";
import { formatError } from "./types.js";
import { toolMeta } from "../openai/meta.js";

const GetUsageStatsSchema = z.object({}).strict();
const ListOrganizationsSchema = z.object({}).strict();

export const registerAccountTools: ToolRegistrar = (server, context) => {
  server.registerTool(
    "sirv_get_usage",
    {
      title: "Get Usage Statistics",
      description: `Show the workspace's credit balance and how it used credits.

Use it before a large run of AI tools, or when a tool reports too few credits. It takes no inputs.

Read-only. The balance is the one that AI tools charge, and reading it needs permission to view credits. When it cannot be read, the tool returns an error, never a balance of zero.

Returns:
- credits: the credit balance.
- tier: the plan, left out when this sign-in cannot read it.
- creditsUsed and totalOperations: credits and operations used so far.
- topOperations: the operations that used the most credits.
- topUpUrl: the Studio page where the workspace buys more credits.

Credits: free.`,
      inputSchema: GetUsageStatsSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.getUsage,
    },
    async () => {
      try {
        const client = context.getApiClient();
        const stats = await client.getUsageStats();

        const output = {
          success: true,
          stats,
        };

        const topOps = stats.topOperations
          .map(([name, { count, credits }]) => `  - ${name}: ${count} ops, ${credits} credits`)
          .join("\n");

        const text = `Account & Usage Statistics:
- Credit Balance: ${stats.credits.toLocaleString()}
- Tier: ${stats.tier ?? "not available to this sign-in"}
- Credits Used: ${stats.creditsUsed.toLocaleString()}
- Total Operations: ${stats.totalOperations.toLocaleString()}
- Top Operations:\n${topOps}
- Top up credits: ${stats.topUpUrl}`;

        return {
          content: [{ type: "text", text }],
          structuredContent: output,
        };
      } catch (error) {
        return {
          content: [{ type: "text", text: `Error: ${formatError(error)}` }],
          isError: true,
        };
      }
    }
  );

  server.registerTool(
    "sirv_list_organizations",
    {
      title: "List Organizations",
      description: `List the workspaces (organizations) that the signed-in user belongs to.

Use it when the user names another workspace: pass its id as orgId to the library, product, Shopify, Supplier Portal and Sirv file tools. Without orgId, those tools use the workspace you signed in to. It takes no inputs.

Read-only. Returns each workspace's id, name, slug, the user's role, and whether it is a personal workspace and whether the user owns it.

Credits: free.`,
      inputSchema: ListOrganizationsSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.listOrganizations,
    },
    async () => {
      try {
        const client = context.getApiClient();
        const organizations = await client.listOrganizations();

        const output = {
          success: true,
          organizations,
          count: organizations.length,
        };

        const lines = organizations.map((org) => {
          const flags = [
            org.role,
            org.isPersonal && "personal",
            org.isOwner && "owner",
          ].filter(Boolean).join(", ");
          return `- ${org.name} (${org.id}) [${flags}]`;
        });

        const text = organizations.length > 0
          ? `Organizations (${organizations.length}):\n${lines.join("\n")}`
          : "No organizations found.";

        return {
          content: [{ type: "text", text }],
          structuredContent: output,
        };
      } catch (error) {
        return {
          content: [{ type: "text", text: `Error: ${formatError(error)}` }],
          isError: true,
        };
      }
    }
  );
};
