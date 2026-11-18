import { z } from "zod";
import type { ToolRegistrar } from "./types.js";
import { formatError } from "./types.js";
import { PUBLIC_OPENAPI_TOOL_METADATA } from "../generated/public-openapi-tool-metadata.js";
import { toolMeta } from "../openai/meta.js";

const RemoveBackgroundSchema = z.object({
  image_url: z.string().url().describe("Public URL of the image"),
  provider: z
    .enum(["birefnet", "bria", "pixelcut"])
    .default("birefnet")
    .describe(
      "Service that removes the background: birefnet (fine edges, such as hair), bria (faster) or pixelcut (made for product cut-outs). Default: birefnet",
    ),
  model: z
    .enum([
      "General Use (Light)",
      "General Use (Light 2K)",
      "General Use (Heavy)",
      "Matting",
      "Portrait",
      "General Use (Dynamic)",
    ])
    .default("General Use (Heavy)")
    .describe("BiRefNet model. Matting suits hair and fur; Portrait suits people. Default: General Use (Heavy)"),
  operating_resolution: z
    .enum(["1024x1024", "2048x2048", "2304x2304"])
    .default("1024x1024")
    .describe("BiRefNet working size. A larger size gives finer edges but is slower. Default: 1024x1024"),
}).strict();

const UpscaleSchema = z.object({
  image_url: z.string().url().describe("Public URL of the image to upscale"),
  scale: z
    .number()
    .int()
    .min(2)
    .max(4)
    .default(2)
    .describe("How many times larger: 2, 3 or 4. Default: 2"),
  model: z
    .enum(["esrgan", "clarity", "topaz"])
    .default("esrgan")
    .describe("Upscaler: esrgan (fast, general), clarity (adds AI detail) or topaz (slower, keeps fine detail). Default: esrgan"),
  prompt: z
    .string()
    .optional()
    .describe("For clarity only: what the image shows, to guide the added detail"),
  creativity: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe("For clarity only: how much new detail to add, 0 to 1. Higher adds more"),
}).strict();

export const BackgroundReplaceSchema = z.object({
  image_url: z.string().url().describe("Public URL of the image whose subject to keep"),
  prompt: z
    .string()
    .optional()
    .describe("The new background, in words. Give this or ref_image_url"),
  ref_image_url: z
    .string()
    .url()
    .optional()
    .describe("Public URL of an image whose style the new background copies. Give this or prompt"),
  model: z.preprocess(
    (value) => value === "nano-banana" ? "nano-banana-lite" : value,
    z.enum(["ideogram-keep", "nano-banana-lite", "bria", "flux3-edit"])
      .default("ideogram-keep"),
  )
    .describe("Model. ideogram-keep keeps the product's own pixels; the others can redraw the product. Default: ideogram-keep"),
}).strict();

const ObjectRemovalSchema = z.object({
  image_url: z.string().url().describe("Public URL of the image to edit"),
  mask_url: z
    .string()
    .url()
    .describe("Public URL of a black and white mask image, the same size as the image. White marks the area to change"),
  prompt: z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .optional()
    .describe("What fills the masked area, up to 1000 characters. Without it, the tool removes what the mask covers"),
}).strict();

export const registerImageProcessingTools: ToolRegistrar = (server, context) => {
  server.registerTool(
    "sirv_remove_background",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_remove_background.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_remove_background.description,
      inputSchema: RemoveBackgroundSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.removeBackground,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const result = await client.removeBackground(params.image_url, {
          provider: params.provider,
          v2Model: params.model,
          operatingResolution: params.operating_resolution,
          version: "v2",
        });

        return {
          content: [
            {
              type: "text",
              text: `Background removed successfully.\n\nResult: ${result}`,
            },
          ],
          structuredContent: {
            tool: "sirv_remove_background",
            success: true,
            input_url: params.image_url,
            result_url: result,
            settings: {
              provider: params.provider,
              model: params.model,
              operating_resolution: params.operating_resolution,
            },
          },
        };
      } catch (error) {
        return {
          content: [{ type: "text", text: `Error: ${formatError(error)}` }],
          isError: true,
          structuredContent: {
            tool: "sirv_remove_background",
            success: false,
            error: formatError(error),
          },
        };
      }
    }
  );

  server.registerTool(
    "sirv_upscale_image",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_upscale_image.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_upscale_image.description,
      inputSchema: UpscaleSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.upscale,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const result = await client.upscale(params.image_url, {
          scale: params.scale,
          model: params.model,
          prompt: params.prompt,
          creativity: params.creativity,
        });

        return {
          content: [
            {
              type: "text",
              text: `Image upscaled ${params.scale}x successfully.\n\nResult: ${result}`,
            },
          ],
          structuredContent: {
            tool: "sirv_upscale_image",
            success: true,
            input_url: params.image_url,
            result_url: result,
            settings: {
              scale: params.scale,
              model: params.model,
              prompt: params.prompt,
              creativity: params.creativity,
            },
          },
        };
      } catch (error) {
        return {
          content: [{ type: "text", text: `Error: ${formatError(error)}` }],
          isError: true,
          structuredContent: {
            tool: "sirv_upscale_image",
            success: false,
            error: formatError(error),
          },
        };
      }
    }
  );

  server.registerTool(
    "sirv_replace_background",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_replace_background.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_replace_background.description,
      inputSchema: BackgroundReplaceSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.backgroundReplace,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const result = await client.backgroundReplace(params.image_url, {
          prompt: params.prompt,
          refImageUrl: params.ref_image_url,
          model: params.model,
        });

        return {
          content: [
            {
              type: "text",
              text: `Background replaced successfully.\n\nResult: ${result}`,
            },
          ],
          structuredContent: {
            tool: "sirv_replace_background",
            success: true,
            input_url: params.image_url,
            result_url: result,
            settings: {
              prompt: params.prompt,
              ref_image_url: params.ref_image_url,
              model: params.model,
            },
          },
        };
      } catch (error) {
        return {
          content: [{ type: "text", text: `Error: ${formatError(error)}` }],
          isError: true,
          structuredContent: {
            tool: "sirv_replace_background",
            success: false,
            error: formatError(error),
          },
        };
      }
    }
  );

  server.registerTool(
    "sirv_remove_object",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_remove_object.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_remove_object.description,
      inputSchema: ObjectRemovalSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.objectRemoval,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const result = await client.objectRemoval(params.image_url, params.mask_url, params.prompt);

        return {
          content: [
            {
              type: "text",
              text: `Masked area edited successfully.\n\nResult: ${result}`,
            },
          ],
          structuredContent: {
            tool: "sirv_remove_object",
            success: true,
            input_url: params.image_url,
            mask_url: params.mask_url,
            result_url: result,
          },
        };
      } catch (error) {
        return {
          content: [{ type: "text", text: `Error: ${formatError(error)}` }],
          isError: true,
          structuredContent: {
            tool: "sirv_remove_object",
            success: false,
            error: formatError(error),
          },
        };
      }
    }
  );
};
