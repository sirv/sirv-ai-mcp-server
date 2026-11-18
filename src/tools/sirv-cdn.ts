import { z } from "zod";
import type { ToolContext, ToolRegistrar } from "./types.js";
import { formatError, truncateIfNeeded } from "./types.js";
import { PUBLIC_OPENAPI_TOOL_METADATA } from "../generated/public-openapi-tool-metadata.js";
import { openaiToolMeta } from "../openai/meta.js";
import { stripPersonalData } from "./personal-data.js";

// Tools for the workspace's connected Sirv account. Studio validates every
// field again; these schemas only guide the model.
const orgId = z
  .string()
  .uuid()
  .optional()
  .describe("Workspace id from sirv_list_organizations. Default: the workspace you signed in to");
const filePath = z.string().min(1).describe("Full path of the file in Sirv, such as /products/hero.jpg");
const tags = z.array(z.string().min(1).max(32)).min(1).max(50);

const SIRV_CDN_TOOLS = [
  {
    name: "sirv_cdn_search_files",
    action: "search",
    readOnly: true,
    destructive: false,
    schema: z.object({
      query: z.string().min(1).describe("Sirv search query, such as a file name, a folder, a tag or an extension"),
      from: z.number().int().min(0).max(1000).optional().describe("Number of results to skip, for the next page, 0 to 1000. Default: 0"),
      size: z.number().int().min(1).max(100).optional().describe("Results per page, 1 to 100. Default: 100"),
      sort_field: z
        .enum(["filename.raw", "basename.raw", "dirname.raw", "contentType.raw", "mtime", "ctime", "size"])
        .optional()
        .describe("Field to sort by. Needs sort_order. Default: Sirv's relevance order"),
      sort_order: z.enum(["asc", "desc"]).optional().describe("Sort direction. Needs sort_field"),
      orgId,
    }).strict(),
  },
  {
    name: "sirv_cdn_get_file_metadata",
    action: "get-metadata",
    readOnly: true,
    destructive: false,
    schema: z.object({ file_path: filePath, orgId }).strict(),
  },
  {
    name: "sirv_cdn_manage_folder",
    action: "folder",
    readOnly: false,
    destructive: false,
    schema: z.object({
      action: z.enum(["create", "list"]).describe("create makes the folder; list returns its contents"),
      folder_path: z.string().min(1).describe("Full path of the folder in Sirv, such as /products"),
      continuation: z.string().min(1).optional().describe("For list: the cursor from the previous page"),
      orgId,
    }).strict(),
  },
  {
    name: "sirv_cdn_upload_from_url",
    action: "upload",
    readOnly: false,
    destructive: true,
    schema: z.object({
      image_url: z.string().url().describe("Public URL of the file to copy into Sirv"),
      filename: z.string().min(1).optional().describe("File name in Sirv, with its extension. Default: the name in the URL"),
      folder: z.string().min(1).optional().describe("Destination folder in Sirv. Default: /ai-tools"),
      target_path: z.string().min(1).optional().describe("Full destination path, such as /products/boot.jpg. Use it in place of folder and filename"),
      orgId,
    }).strict(),
  },
  {
    name: "sirv_cdn_update_file_metadata",
    action: "metadata",
    readOnly: false,
    destructive: true,
    schema: z.object({
      file_path: filePath,
      title: z.string().max(256).optional().describe("New title, up to 256 characters"),
      description: z
        .string()
        .max(1024)
        .optional()
        .describe("New description, up to 1024 characters. Sirv uses it as the image's alt text"),
      add_tags: tags.optional().describe("Tags to add, up to 50 of 32 characters each. The file keeps its other tags"),
      remove_tags: tags.optional().describe("Tags to remove, up to 50. The file keeps its other tags"),
      product: z.object({
        id: z.string().max(256).optional().describe("Product id or SKU"),
        name: z.string().max(256).optional().describe("Product name"),
        brand: z.string().max(256).optional().describe("Brand"),
        category1: z.string().max(256).optional().describe("Top-level category"),
        category2: z.string().max(256).optional().describe("Second-level category"),
      }).strict().optional().describe("Product fields to set on the file"),
      orgId,
    }).strict(),
  },
  {
    name: "sirv_cdn_manage_file",
    action: "file",
    readOnly: false,
    destructive: true,
    schema: z.object({
      action: z.enum(["rename", "copy", "delete"]).describe("What to do with the file"),
      file_path: filePath,
      target_path: z.string().min(1).optional().describe("Needed for rename and copy: the new full path, such as /products/boot-2.jpg"),
      orgId,
    }).strict(),
  },
] as const;

// One tool for the file's fields and its tags: a removal goes to the tags
// endpoint, while the metadata endpoint adds the tags it receives.
async function updateFileMetadata(
  client: ReturnType<ToolContext["getApiClient"]>,
  data: Record<string, unknown>,
  org: string | undefined,
): Promise<Record<string, unknown>> {
  const { add_tags, remove_tags, ...fields } = data;
  const changesFields = add_tags !== undefined || ["title", "description", "product"].some((key) => fields[key] !== undefined);
  if (!changesFields && remove_tags === undefined) {
    throw new Error("Nothing to change. Send at least one of title, description, product, add_tags or remove_tags.");
  }
  return {
    ...(changesFields && { metadata: await client.callSirvCdn("metadata", { ...fields, tags: add_tags }, org) }),
    ...(remove_tags !== undefined && {
      removed_tags: await client.callSirvCdn("tags", { file_path: fields.file_path, action: "remove", tags: remove_tags }, org),
    }),
  };
}

export const registerSirvCdnTools: ToolRegistrar = (server, context) => {
  for (const tool of SIRV_CDN_TOOLS) {
    const metadata = PUBLIC_OPENAPI_TOOL_METADATA[tool.name];
    server.registerTool(
      tool.name,
      {
        title: metadata.title,
        description: metadata.description,
        inputSchema: tool.schema as z.ZodObject<z.ZodRawShape>,
        annotations: {
          readOnlyHint: tool.readOnly,
          destructiveHint: tool.destructive,
          idempotentHint: tool.readOnly,
          // Only the URL upload reaches outside the user's own Sirv account.
          openWorldHint: tool.name === "sirv_cdn_upload_from_url",
        },
        _meta: openaiToolMeta(`${metadata.title}...`, "Done"),
      },
      async (params) => {
        try {
          const { orgId: org, ...data } = params as Record<string, unknown> & { orgId?: string };
          // Redact before the JSON becomes text: the result wrapper cannot read a truncated string.
          const client = context.getApiClient();
          const raw = tool.name === "sirv_cdn_update_file_metadata"
            ? await updateFileMetadata(client, data, org)
            : await client.callSirvCdn(tool.action, data, org);
          const result = stripPersonalData(raw) as Record<string, unknown>;
          return {
            content: [{ type: "text", text: truncateIfNeeded(JSON.stringify(result, null, 2)) }],
            structuredContent: result,
          };
        } catch (error) {
          return {
            content: [{ type: "text", text: `Error: ${formatError(error)}` }],
            isError: true,
          };
        }
      },
    );
  }
};
