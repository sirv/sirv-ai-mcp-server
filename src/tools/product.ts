import { z } from "zod";
import type { ToolRegistrar } from "./types.js";
import { formatError } from "./types.js";
import { PUBLIC_OPENAPI_TOOL_METADATA } from "../generated/public-openapi-tool-metadata.js";
import { toolMeta } from "../openai/meta.js";

const ProductLifestyleSchema = z.object({
  image_url: z.string().url().describe("Public URL of the product image. A transparent background works best"),
  scene_description: z
    .string()
    .optional()
    .describe("The scene, in words. Give this or ref_image_url"),
  ref_image_url: z
    .string()
    .url()
    .optional()
    .describe("Public URL of an image whose style the scene copies. Give this or scene_description"),
  model: z
    .enum(["ideogram-keep", "nano-banana-lite", "bria", "gemini", "gpt-image-2", "seedream", "flux3"])
    .default("ideogram-keep")
    .describe("Model. ideogram-keep keeps the product's own pixels; the others can redraw the product. Default: ideogram-keep"),
  placement_type: z
    .enum(["original", "automatic", "manual_placement", "manual_padding"])
    .default("automatic")
    .describe("How the product is placed. original keeps its place in the photo; manual_placement uses position. Default: automatic"),
  position: z
    .enum([
      "bottom_center",
      "bottom_left",
      "bottom_right",
      "upper_center",
      "upper_left",
      "upper_right",
      "center_vertical",
      "center_horizontal",
      "left_center",
      "right_center",
    ])
    .optional()
    .describe("Where the product sits, for manual_placement"),
  num_results: z
    .number()
    .int()
    .min(1)
    .max(4)
    .default(1)
    .describe("How many variations to make, 1 to 4. Default: 1"),
}).strict();

const VirtualTryOnSchema = z.object({
  person_image_url: z.string().url().describe("Public URL of a photo of the person or model"),
  garment_image_url: z.string().url().describe("Public URL of a photo of the garment"),
}).strict();

const ImageTo3DSchema = z.object({
  image_url: z.string().url().describe("Public URL of the product photo"),
  model: z
    .enum(["meshy", "meshy-multi", "seed3d", "trellis", "trellis2", "hunyuan3d"])
    .default("meshy")
    .describe("3D model generator. Default: meshy"),
  topology: z
    .enum(["triangle", "quad"])
    .default("triangle")
    .describe("Mesh faces: triangle or quad. Default: triangle"),
  target_polycount: z
    .number()
    .int()
    .min(1000)
    .max(200000)
    .optional()
    .describe("Polygons to aim for, 1000 to 200000. Default: the model's own"),
  enable_pbr: z
    .boolean()
    .default(true)
    .describe("true adds PBR (physically based rendering) textures. Default: true"),
}).strict();

const OptimizeGlbSchema = z.object({
  glb_url: z.string().url().describe("Public HTTPS URL of a binary .glb file, up to 100 MB"),
  simplify_ratio: z
    .number()
    .min(0)
    .max(1)
    .default(1)
    .describe("Share of the mesh to keep, 0 to 1. 1 keeps all of it. Default: 1"),
  simplify_error: z
    .number()
    .min(0)
    .max(1)
    .default(0.001)
    .describe("Largest shape error simplification may cause, 0 to 1. Default: 0.001"),
  dedup: z.boolean().default(true).describe("Remove duplicate meshes, textures and materials. Default: true"),
  prune: z.boolean().default(true).describe("Remove unused data. Default: true"),
  draco: z.boolean().default(true).describe("Compress the mesh with Draco. Default: true"),
  instance: z.boolean().default(true).describe("Store repeated meshes once. Default: true"),
  flatten: z.boolean().default(true).describe("Flatten the scene hierarchy. Default: true"),
  join: z.boolean().default(true).describe("Join separate meshes where possible. Default: true"),
  weld: z.boolean().default(true).describe("Merge vertices that sit at the same point. Default: true"),
  quantize: z.boolean().default(true).describe("Store vertex data with fewer bits before compression. Default: true"),
  texture_format: z
    .enum(["jpeg", "png", "webp", "avif"])
    .nullable()
    .default(null)
    .describe("Convert textures to this format. Default: null, which keeps their format"),
  texture_size: z
    .union([
      z.literal(256),
      z.literal(512),
      z.literal(1024),
      z.literal(2048),
      z.literal(4096),
      z.null(),
    ])
    .default(null)
    .describe("Largest texture side in pixels. Default: null, which keeps their size"),
}).strict();

export const registerProductTools: ToolRegistrar = (server, context) => {
  server.registerTool(
    "sirv_place_product_in_scene",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_place_product_in_scene.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_place_product_in_scene.description,
      inputSchema: ProductLifestyleSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.productLifestyle,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const results = await client.productLifestyle(params.image_url, {
          model: params.model,
          sceneDescription: params.scene_description,
          refImageUrl: params.ref_image_url,
          placementType: params.placement_type,
          position: params.position,
          numResults: params.num_results,
        });

        const output = {
          success: true,
          result_urls: results,
          count: results.length,
        };

        const urlList = results.map((url, i) => `${i + 1}. ${url}`).join("\n");

        return {
          content: [
            {
              type: "text",
              text: `Generated ${results.length} lifestyle shot(s) successfully.\n\n${urlList}`,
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

  server.registerTool(
    "sirv_try_on_garment",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_try_on_garment.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_try_on_garment.description,
      inputSchema: VirtualTryOnSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.virtualTryOn,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const result = await client.virtualTryOn(
          params.person_image_url,
          params.garment_image_url
        );

        const output = {
          success: true,
          result_url: result,
        };

        return {
          content: [
            {
              type: "text",
              text: `Virtual try-on completed successfully.\n\nResult: ${result}`,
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

  server.registerTool(
    "sirv_generate_3d_model",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_generate_3d_model.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_generate_3d_model.description,
      inputSchema: ImageTo3DSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.imageTo3d,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const result = await client.imageTo3d(params.image_url, {
          model: params.model,
          topology: params.topology,
          targetPolycount: params.target_polycount,
          enablePbr: params.enable_pbr,
        });

        const output = {
          success: true,
          model_url: result.modelUrl,
          formats: result.formats,
          thumbnail: result.thumbnail,
        };

        let text = `3D model generated successfully.\n\nPrimary Model: ${result.modelUrl}`;
        if (result.formats && Object.keys(result.formats).length > 1) {
          text += "\n\nAvailable formats:";
          for (const [format, url] of Object.entries(result.formats)) {
            text += `\n- ${format.toUpperCase()}: ${url}`;
          }
        }
        if (result.thumbnail) {
          text += `\n\nThumbnail: ${result.thumbnail}`;
        }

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
    "sirv_optimize_glb",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_optimize_glb.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_optimize_glb.description,
      inputSchema: OptimizeGlbSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.optimizeGlb,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const result = await client.optimizeGlb(params.glb_url, {
          simplifyRatio: params.simplify_ratio,
          simplifyError: params.simplify_error,
          dedup: params.dedup,
          prune: params.prune,
          draco: params.draco,
          instance: params.instance,
          flatten: params.flatten,
          join: params.join,
          weld: params.weld,
          quantize: params.quantize,
          textureFormat: params.texture_format,
          textureSize: params.texture_size,
        });

        const output = {
          success: true,
          optimized_url: result.optimizedUrl,
          original_size: result.originalSize,
          optimized_size: result.optimizedSize,
          reduction_percent: result.reductionPercent,
          vertex_count: result.vertexCount,
          triangle_count: result.triangleCount,
        };

        return {
          content: [
            {
              type: "text",
              text:
                `GLB optimized successfully.\n\nOptimized model: ${result.optimizedUrl}`
                + `\nOriginal size: ${result.originalSize} bytes`
                + `\nOptimized size: ${result.optimizedSize} bytes`
                + `\nReduction: ${result.reductionPercent}%`,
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
