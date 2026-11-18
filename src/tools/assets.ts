import { z } from "zod";
import type { ToolRegistrar } from "./types.js";
import { formatError, nextPageHint } from "./types.js";
import { PUBLIC_OPENAPI_TOOL_METADATA } from "../generated/public-openapi-tool-metadata.js";
import { toolMeta } from "../openai/meta.js";
import { keepUserFields } from "./personal-data.js";

const orgId = z
  .string()
  .uuid()
  .optional()
  .describe("Workspace id from sirv_list_organizations. Default: the workspace you signed in to");
const assetId = z.string().describe("Asset id, from sirv_list_assets");

const ListAssetsSchema = z.object({
  q: z
    .string()
    .min(1)
    .optional()
    .describe("Words to search for. Switches to ranked search over file names, tags, linked products, alt text and metadata. Leave it out to list assets"),
  search: z.string().optional().describe("List mode only: show assets whose file name contains this text"),
  favorite: z.boolean().optional().describe("true: only favourite assets. Works in both modes"),
  tags: z.string().optional().describe("List mode only: comma-separated tag ids. Shows assets with these tags"),
  folderId: z.string().optional().describe("List mode only: folder id, or 'root' for the top level"),
  productId: z.string().optional().describe("List mode only: show assets linked to this product id"),
  mimeType: z.string().optional().describe("Search mode only (with q): MIME type, such as image/png"),
  sourceTool: z.string().optional().describe("Search mode only (with q): the AI tool that made the asset, such as upscale"),
  sortBy: z
    .enum(["created_at", "filename"])
    .optional()
    .describe("List mode only: sort field. Default: created_at. Search results are ranked by match"),
  sortOrder: z.enum(["asc", "desc"]).optional().describe("List mode only: sort direction. Default: desc"),
  limit: z.number().int().min(1).max(100).default(20).describe("Assets per page, 1 to 100. Default: 20"),
  offset: z.number().int().min(0).default(0).describe("Number of assets to skip, for the next page. Default: 0"),
  orgId,
}).strict();

const LIST_ONLY = ["search", "tags", "folderId", "productId", "sortBy", "sortOrder"] as const;
const SEARCH_ONLY = ["mimeType", "sourceTool"] as const;

const GetAssetSchema = z.object({
  id: assetId,
  includeTemplate: z
    .boolean()
    .default(false)
    .describe("true: also return the metadata template the asset uses, with its fields. Costs one more request. Default: false"),
  orgId,
}).strict();

const FindSimilarAssetsSchema = z.object({
  assetId: z.string().describe("Id of the asset to match, from sirv_list_assets"),
  limit: z.number().int().min(1).max(50).default(20).describe("Matches to return, 1 to 50. Default: 20"),
  orgId,
}).strict();

const UpdateAssetSchema = z.object({
  id: assetId,
  filename: z.string().optional().describe("New file name, with its extension"),
  altText: z.string().optional().describe("New alt text. An empty string clears it"),
  isFavorite: z.boolean().optional().describe("true to mark the asset as a favourite, false to clear it"),
  metadata: z
    .record(
      z.string(),
      z.object({
        value: z.unknown().default(null).describe("The field value. Default: null"),
        type: z.string().describe("The field type, such as text, number, date or select"),
      }),
    )
    .optional()
    .describe("Custom metadata fields to set, by field name. Merges into the existing fields"),
  templateId: z
    .string()
    .nullable()
    .optional()
    .describe("Metadata template id to apply to the asset. null removes the template"),
  orgId,
}).strict();

const DeleteAssetSchema = z.object({
  id: z.string().describe("Id of the asset to move to the trash, from sirv_list_assets"),
  orgId,
}).strict();

const BulkAssetOperationSchema = z.object({
  assetIds: z.array(z.string()).min(1).max(500).describe("Ids of the assets to change, 1 to 500"),
  operation: z
    .enum(["favorite", "unfavorite", "delete", "restore", "addTags", "removeTags", "moveToFolder", "copyToFolder"])
    .describe("The change to make to every asset"),
  tagIds: z.array(z.string()).optional().describe("Tag ids, not names. Needed for addTags and removeTags"),
  folderId: z
    .string()
    .nullable()
    .optional()
    .describe("Destination folder id for moveToFolder and copyToFolder. null means the top level"),
  orgId,
}).strict();

const ImportAssetUrlSchema = z.object({
  url: z.string().url().describe("Public HTTP or HTTPS URL of the file to import"),
  filename: z.string().describe("File name for the new asset, with its extension, such as boot.jpg"),
  fileSize: z.number().int().optional().describe("File size in bytes, when you know it"),
  orgId,
}).strict();

function errorResult(message: string) {
  return { content: [{ type: "text", text: `Error: ${message}` }], isError: true };
}

function metadataLines(metadata: unknown): string {
  const fields = Object.entries((metadata ?? {}) as Record<string, { value?: unknown; type?: string }>);
  return fields.map(([key, field]) => `- ${key}: ${JSON.stringify(field?.value)} (${field?.type})`).join("\n");
}

export const registerAssetTools: ToolRegistrar = (server, context) => {
  server.registerTool(
    "sirv_list_assets",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_list_assets.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_list_assets.description,
      inputSchema: ListAssetsSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.listAssets,
    },
    async (params) => {
      const misplaced = params.q
        ? LIST_ONLY.filter((key) => params[key] !== undefined)
        : SEARCH_ONLY.filter((key) => params[key] !== undefined);
      if (misplaced.length > 0) {
        return errorResult(
          params.q
            ? `${misplaced.join(", ")} only work without q. Leave out q to list assets.`
            : `${misplaced.join(", ")} only work with q.`,
        );
      }
      try {
        const client = context.getApiClient();
        if (params.q) {
          const result = await client.searchAssets({ ...params, q: params.q, isFavorite: params.favorite || undefined });
          const summary = result.hits.map((h) =>
            `- ${h.filename || "Untitled"} (${h.mimeType || "unknown"}) id: ${h.id}${h.isFavorite ? " [fav]" : ""}`
          ).join("\n");
          const more = nextPageHint(result.total, params.offset, result.hits.length);
          return {
            content: [{ type: "text", text: `Found ${result.total} results for "${result.query}".\n\n${summary}${more}` }],
            structuredContent: result,
          };
        }

        const result = await client.listAssets(params);
        const summary = result.assets.map((a) =>
          `- ${a.filename || "Untitled"} (${a.mimeType || "unknown"}) id: ${a.id} url: ${a.url}${a.isFavorite ? " [fav]" : ""}`
        ).join("\n");
        const more = nextPageHint(result.total, params.offset, result.assets.length);

        return {
          content: [{ type: "text", text: `Found ${result.total} assets.\n\n${summary}${more}` }],
          structuredContent: result,
        };
      } catch (error) {
        return errorResult(formatError(error));
      }
    }
  );

  server.registerTool(
    "sirv_get_asset",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_get_asset.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_get_asset.description,
      inputSchema: GetAssetSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.getAsset,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const asset = await client.getAsset(params.id, params.orgId);
        const template = params.includeTemplate
          ? (await client.getAssetMetadata(params.id, params.orgId)).template ?? null
          : undefined;
        const metadata = metadataLines(asset.customMetadata);

        const text = [
          `Filename: ${asset.filename || "Untitled"}`,
          `URL: ${asset.url}`,
          `Type: ${asset.mimeType || "unknown"}`,
          asset.width && asset.height ? `Dimensions: ${asset.width}x${asset.height}` : null,
          asset.fileSize ? `Size: ${(asset.fileSize / 1024).toFixed(1)} KB` : null,
          asset.altText ? `Alt text: ${asset.altText}` : null,
          `Favorite: ${asset.isFavorite}`,
          asset.metadataTemplateId ? `Metadata template: ${asset.metadataTemplateId}` : null,
          metadata ? `Custom metadata:\n${metadata}` : null,
        ].filter(Boolean).join("\n");

        return {
          content: [{ type: "text", text }],
          structuredContent: template === undefined ? asset : { ...asset, template },
        };
      } catch (error) {
        return errorResult(formatError(error));
      }
    }
  );

  server.registerTool(
    "sirv_find_similar_assets",
    {
      title: "Find Similar Assets",
      description: `Find library assets that look like one asset, ranked by visual similarity.

Use it to find duplicates or other shots of the same product. Do not use it for a search by words (use sirv_list_assets with q) or for files in the connected Sirv account (use sirv_cdn_search_files).

Inputs: assetId, the library asset to match, is required. limit is 1 to 50 (default 20).

It needs visual similarity in the workspace plan; without it, the tool returns an error. Read-only. Returns the matching assets with their ids, file names, types and a similarity score, best match first.

Credits: free.`,
      inputSchema: FindSimilarAssetsSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.findSimilarAssets,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const result = await client.findSimilarAssets(params.assetId, {
          limit: params.limit,
          orgId: params.orgId,
        });

        const count = result.results.length;
        const summary = result.results.map((match) => {
          const filename = match.asset.filename || "Untitled";
          const mimeType = match.asset.mimeType || "unknown";
          return `- ${filename} (${mimeType}) id: ${match.asset.id} score ${match.score.toFixed(2)}`;
        }).join("\n");

        return {
          content: [
            {
              type: "text",
              text: count > 0
                ? `Found ${count} visually similar ${count === 1 ? "asset" : "assets"} for "${result.assetId}".\n\n${summary}`
                : `No visually similar assets found for "${result.assetId}".`,
            },
          ],
          structuredContent: result,
        };
      } catch (error) {
        return errorResult(formatError(error));
      }
    }
  );

  server.registerTool(
    "sirv_update_asset",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_update_asset.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_update_asset.description,
      inputSchema: UpdateAssetSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.updateAsset,
    },
    async (params) => {
      const { id, orgId: org, metadata, templateId, ...fields } = params;
      const changesFields = Object.values(fields).some((value) => value !== undefined);
      const changesMetadata = metadata !== undefined || templateId !== undefined;
      if (!changesFields && !changesMetadata) {
        return errorResult("Nothing to change. Send at least one of filename, altText, isFavorite, metadata or templateId.");
      }
      try {
        const client = context.getApiClient();
        const asset = changesFields ? await client.updateAsset(id, fields, org) : undefined;
        const updated = changesMetadata
          ? await client.updateAssetMetadata(id, { metadata: metadata ?? {}, templateId }, org)
          : undefined;

        return {
          content: [{ type: "text", text: `Asset "${asset?.filename || id}" updated.` }],
          structuredContent: {
            success: true,
            ...(asset && { asset }),
            ...(updated && { metadata: keepUserFields(updated.metadata), templateId: updated.templateId ?? null }),
          },
        };
      } catch (error) {
        return errorResult(formatError(error));
      }
    }
  );

  server.registerTool(
    "sirv_delete_asset",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_delete_asset.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_delete_asset.description,
      inputSchema: DeleteAssetSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.deleteAsset,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        await client.deleteAsset(params.id, params.orgId);

        return {
          content: [{ type: "text", text: `Asset ${params.id} moved to the trash. It can be restored.` }],
          structuredContent: { success: true, id: params.id },
        };
      } catch (error) {
        return errorResult(formatError(error));
      }
    }
  );

  server.registerTool(
    "sirv_bulk_edit_assets",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_bulk_edit_assets.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_bulk_edit_assets.description,
      inputSchema: BulkAssetOperationSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
      _meta: toolMeta.bulkAssetOperation,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const { orgId: org, ...data } = params;
        const result = await client.bulkAssetOperation(data, org);

        return {
          content: [{ type: "text", text: `Bulk ${params.operation}: ${result.count} assets affected.` }],
          structuredContent: result,
        };
      } catch (error) {
        return errorResult(formatError(error));
      }
    }
  );

  server.registerTool(
    "sirv_import_asset_from_url",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_import_asset_from_url.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_import_asset_from_url.description,
      inputSchema: ImportAssetUrlSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.importAssetUrl,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const { orgId: org, ...data } = params;
        const asset = await client.importAssetUrl(data, org);

        return {
          content: [{ type: "text", text: `Imported "${params.filename}" successfully.\n\nURL: ${asset.url}` }],
          structuredContent: { success: true, asset },
        };
      } catch (error) {
        return errorResult(formatError(error));
      }
    }
  );
};
