import { z } from "zod";
import type { ToolRegistrar } from "./types.js";
import { formatError } from "./types.js";
import { PUBLIC_OPENAPI_TOOL_METADATA } from "../generated/public-openapi-tool-metadata.js";
import { toolMeta } from "../openai/meta.js";

const GenerateSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(2000)
    .describe("The image to make, in words, up to 2000 characters"),
  model: z
    .enum(["nano-banana-2-lite", "nano-banana-2", "flux3", "zimage", "gemini", "seedream", "gpt-image-2"])
    .default("nano-banana-2-lite")
    .describe("Image model. Default: nano-banana-2-lite"),
  aspect_ratio: z
    .enum(["1:1", "16:9", "9:16", "4:3", "3:4", "21:9"])
    .default("1:1")
    .describe("Width to height of the images. Default: 1:1"),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(4)
    .default(1)
    .describe("How many images to make, 1 to 4. Default: 1"),
}).strict();

const ImageToImageSchema = z.object({
  image_url: z.string().url().describe("Public URL of the image to edit"),
  prompt: z
    .string()
    .min(1)
    .max(2000)
    .describe("The change to make, in words, up to 2000 characters"),
  strength: z
    .number()
    .min(0)
    .max(1)
    .default(0.75)
    .describe("How far the result may move from the source, 0 to 1. Higher changes more. Default: 0.75"),
  model: z
    .enum(["nano-banana-lite-edit", "nano-banana-2-edit", "flux3-edit", "qwen-integrate-product", "seedream-edit", "gpt-image-2-edit", "zimage-i2i"])
    .default("nano-banana-lite-edit")
    .describe("Edit model. Default: nano-banana-lite-edit"),
}).strict();

const ImageTranslationSchema = z.object({
  image_url: z.string().url().describe("Public URL of the image whose text to translate"),
  target_language: z
    .string()
    .min(1)
    .describe("Language to translate into, as a code or a name, such as es or Spanish"),
  source_language: z
    .string()
    .min(1)
    .optional()
    .describe("Language of the text in the image now, as a code or a name. Optional"),
  model: z
    .enum(["nano-banana-lite-edit", "gemini", "gpt-image-2-edit", "seedream-edit"])
    .default("nano-banana-lite-edit")
    .describe("Translation model. Default: nano-banana-lite-edit"),
}).strict();

const VideoGenerationSchema = z.object({
  prompt: z.string().min(1).max(2000).describe("The video to make, in words, up to 2000 characters"),
  image_url: z
    .string()
    .url()
    .optional()
    .describe("Public URL of the first frame. Needed for gemini-omni-flash, ltx and kling; optional for h3-max; not used by gemini-omni-flash-ref"),
  image_urls: z
    .array(z.string().url())
    .min(1)
    .max(10)
    .optional()
    .describe("1 to 10 public image URLs that keep the subject the same. Needed for gemini-omni-flash-ref; not used by other models"),
  model: z
    .enum(["gemini-omni-flash", "gemini-omni-flash-ref", "ltx", "kling", "h3-max", "veo31", "veo31ref"])
    .default("gemini-omni-flash")
    .describe("Video model. The retired veo31 and veo31ref run on gemini-omni-flash and gemini-omni-flash-ref. Default: gemini-omni-flash"),
  duration: z
    .string()
    .optional()
    .describe("Length in seconds, as text, such as '6'. gemini-omni-flash takes 3 to 15. Default: the model's own"),
  resolution: z
    .enum(["360p", "480P", "768P", "720p", "1080p", "1440p", "2160p", "4k"])
    .optional()
    .describe("Output resolution. Default: the model's own"),
  aspect_ratio: z
    .enum(["auto", "16:9", "9:16", "1:1"])
    .optional()
    .describe("Width to height of the video. Default: the model's own"),
  generate_audio: z
    .boolean()
    .default(false)
    .describe("true adds a sound track. Default: false"),
}).strict();

const VideoUpscaleSchema = z.object({
  video_url: z.string().url().describe("Public URL of the video to upscale"),
  model: z
    .enum(["seedvr-video", "topaz-video"])
    .default("seedvr-video")
    .describe("Upscaler. Default: seedvr-video"),
  scale: z
    .union([z.literal(2), z.literal(4)])
    .default(2)
    .describe("How many times larger: 2 or 4. Default: 2"),
  target_resolution: z
    .enum(["auto", "720p", "1080p", "1440p", "2160p"])
    .default("auto")
    .describe("Output resolution. Default: auto"),
  source_width: z
    .number()
    .int()
    .positive()
    .describe("Width of the source video in pixels"),
  source_height: z
    .number()
    .int()
    .positive()
    .describe("Height of the source video in pixels"),
  source_duration_seconds: z
    .number()
    .positive()
    .describe("Length of the source video in seconds"),
  source_frame_rate: z
    .number()
    .positive()
    .optional()
    .describe("Frames per second of the source video, when you know it"),
}).strict();

export const registerGenerationTools: ToolRegistrar = (server, context) => {
  server.registerTool(
    "sirv_generate_image",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_generate_image.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_generate_image.description,
      inputSchema: GenerateSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
      _meta: toolMeta.generate,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const results = await client.generate(params.prompt, {
          model: params.model,
          aspectRatio: params.aspect_ratio,
          numImages: params.num_images,
        });

        const output = {
          success: true,
          result_urls: results,
          count: results.length,
          model: params.model,
          aspect_ratio: params.aspect_ratio,
        };

        const urlList = results.map((url, i) => `${i + 1}. ${url}`).join("\n");

        return {
          content: [
            {
              type: "text",
              text: `Generated ${results.length} image(s) successfully.\n\n${urlList}`,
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
    "sirv_edit_image",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_edit_image.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_edit_image.description,
      inputSchema: ImageToImageSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.imageToImage,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        // Report the strength that was sent; 0 is a valid strength.
        const strength = params.strength ?? 0.75;
        const result = await client.imageToImage(params.image_url, params.prompt, {
          strength,
          model: params.model,
        });

        const output = {
          success: true,
          result_url: result,
          model: params.model,
          strength,
        };

        return {
          content: [
            {
              type: "text",
              text: `Image transformed successfully.\n\nResult: ${result}`,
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
    "sirv_translate_image_text",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_translate_image_text.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_translate_image_text.description,
      inputSchema: ImageTranslationSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.imageTranslation,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const result = await client.imageTranslation(params.image_url, params.target_language, {
          sourceLanguage: params.source_language,
          model: params.model,
        });

        const output = {
          success: true,
          result_url: result,
          model: params.model,
          target_language: params.target_language,
          source_language: params.source_language,
        };

        return {
          content: [
            {
              type: "text",
              text: `Image text translated successfully.\n\nResult: ${result}`,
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
    "sirv_generate_video",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_generate_video.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_generate_video.description,
      inputSchema: VideoGenerationSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.videoGeneration,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const result = await client.videoGeneration(params.prompt, {
          imageUrl: params.image_url,
          imageUrls: params.image_urls,
          model: params.model,
          duration: params.duration,
          resolution: params.resolution,
          aspectRatio: params.aspect_ratio,
          generateAudio: params.generate_audio,
        });

        const output = {
          success: true,
          video_url: result,
          model: params.model,
          duration: params.duration,
        };

        return {
          content: [
            {
              type: "text",
              text: `Video generated successfully.\n\nResult: ${result}`,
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
    "sirv_upscale_video",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_upscale_video.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_upscale_video.description,
      inputSchema: VideoUpscaleSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.videoUpscale,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const result = await client.videoUpscale(params.video_url, {
          model: params.model,
          scale: params.scale,
          targetResolution: params.target_resolution,
          sourceWidth: params.source_width,
          sourceHeight: params.source_height,
          sourceDurationSeconds: params.source_duration_seconds,
          sourceFrameRate: params.source_frame_rate,
        });

        const output = {
          success: true,
          video_url: result,
          model: params.model,
          scale: params.scale,
          target_resolution: params.target_resolution,
        };

        return {
          content: [
            {
              type: "text",
              text: `Video upscaled successfully.\n\nResult: ${result}`,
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
