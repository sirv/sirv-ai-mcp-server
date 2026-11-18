import { z } from "zod";
import type { ToolRegistrar } from "./types.js";
import { formatError, truncateIfNeeded } from "./types.js";
import { toolMeta } from "../openai/meta.js";

const ListWorkflowsSchema = z.object({}).strict();

const GetWorkflowSchema = z
  .object({
    workflow_id: z.string().uuid().describe("Workflow id, from sirv_list_workflows"),
  })
  .strict();

export const registerWorkflowTools: ToolRegistrar = (server, context) => {
  server.registerTool(
    "sirv_list_workflows",
    {
      title: "List Workflows",
      description: `List the saved workflows that you can see: each one's id, name, description, step count and step types, such as removeBackground and upscale.

Use it to find a workflow, then sirv_get_workflow for its settings. MCP cannot run a workflow: it runs in Studio. To repeat a step here, call that step's own tool, such as sirv_remove_background. It takes no inputs.

Read-only.

Credits: free.`,
      inputSchema: ListWorkflowsSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.listWorkflows,
    },
    async () => {
      try {
        const client = context.getApiClient();
        const workflows = await client.listWorkflows();

        if (workflows.length === 0) {
          return {
            content: [
              {
                type: "text",
                text: "No workflows found. Create workflows in the Sirv AI Studio web app.",
              },
            ],
            structuredContent: { workflows: [] },
          };
        }

        let text = `Found ${workflows.length} workflow(s):\n\n`;
        for (const w of workflows) {
          text += `**${w.name}** (${w.id})\n`;
          if (w.description) text += `  ${w.description}\n`;
          text += `  Steps: ${w.stepTypes.join(" -> ")}\n\n`;
        }

        return {
          content: [{ type: "text", text: truncateIfNeeded(text) }],
          structuredContent: { workflows },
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
    "sirv_get_workflow",
    {
      title: "Get Workflow Details",
      description: `Get one saved workflow by its id in \`workflow_id\`: its name, description and every step with its type and settings.

Use it to see what a workflow does, or to copy a step's settings into that step's own tool. MCP cannot run a workflow: it runs in Studio. Find the id with sirv_list_workflows.

Read-only.

Credits: free.`,
      inputSchema: GetWorkflowSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.getWorkflow,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const workflow = await client.getWorkflow(params.workflow_id);

        let text = `**${workflow.name}**\n`;
        if (workflow.description) text += `${workflow.description}\n`;
        text += `\nSteps (${workflow.stepCount}):\n`;

        for (let i = 0; i < workflow.steps.length; i++) {
          const step = workflow.steps[i];
          text += `${i + 1}. ${step.type}`;
          if (step.variations && step.variations > 1) {
            text += ` (${step.variations} variations)`;
          }
          text += `\n`;
        }

        return {
          content: [{ type: "text", text: truncateIfNeeded(text) }],
          structuredContent: { workflow },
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
