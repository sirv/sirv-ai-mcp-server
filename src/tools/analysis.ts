import { z } from "zod";
import type { ToolRegistrar } from "./types.js";
import { formatError } from "./types.js";
import { PUBLIC_OPENAPI_TOOL_METADATA } from "../generated/public-openapi-tool-metadata.js";
import { toolMeta } from "../openai/meta.js";

const AltTextSchema = z.object({
  image_url: z
    .string()
    .url()
    .optional()
    .describe("Public URL of an image to describe. The tool returns the text and saves nothing. Leave it out when you give asset_id"),
  asset_id: z
    .string()
    .optional()
    .describe("Id of a Studio library asset, from sirv_list_assets. The tool saves the text on the asset. Leave it out when you give image_url"),
  orgId: z
    .string()
    .uuid()
    .optional()
    .describe("Workspace id from sirv_list_organizations, used with asset_id. Default: the workspace you signed in to"),
}).strict();

const DepthMapSchema = z.object({
  image_url: z.string().url().describe("Public URL of the image to make a depth map from"),
}).strict();

export const registerAnalysisTools: ToolRegistrar = (server, context) => {
  server.registerTool(
    "sirv_generate_alt_text",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_generate_alt_text.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_generate_alt_text.description,
      inputSchema: AltTextSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.altText,
    },
    async (params) => {
      if (!params.image_url === !params.asset_id) {
        return {
          content: [{ type: "text", text: "Error: Give exactly one of image_url or asset_id." }],
          isError: true,
        };
      }
      try {
        const client = context.getApiClient();
        const altText = params.asset_id
          ? (await client.generateAssetAltText(params.asset_id, params.orgId)).altText
          : await client.altText(params.image_url!);
        const saved = Boolean(params.asset_id);

        return {
          content: [
            {
              type: "text",
              text: saved ? `Alt text saved on asset ${params.asset_id}:\n\n"${altText}"` : `Alt text:\n\n"${altText}"`,
            },
          ],
          structuredContent: { success: true, alt_text: altText, saved, ...(saved && { asset_id: params.asset_id }) },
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
    "sirv_generate_depth_map",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_generate_depth_map.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_generate_depth_map.description,
      inputSchema: DepthMapSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.depthMap,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const result = await client.depthMap(params.image_url);

        const output = {
          success: true,
          result_url: result,
        };

        return {
          content: [
            {
              type: "text",
              text: `Depth map generated successfully.\n\nResult: ${result}`,
            },
          ],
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
