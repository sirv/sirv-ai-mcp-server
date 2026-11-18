import { z } from "zod";
import type { ToolRegistrar } from "./types.js";
import { formatError, nextPageHint } from "./types.js";
import { PUBLIC_OPENAPI_TOOL_METADATA } from "../generated/public-openapi-tool-metadata.js";
import { toolMeta } from "../openai/meta.js";

const orgId = z
  .string()
  .uuid()
  .optional()
  .describe("Workspace id from sirv_list_organizations. Default: the workspace you signed in to");
const productId = z.string().describe("Product id, from sirv_list_products");
const status = z.enum(["active", "draft", "archived"]);
const externalSource = z.enum(["shopify", "woocommerce", "manual", "csv"]);

const ListProductsSchema = z.object({
  q: z
    .string()
    .min(1)
    .max(100)
    .optional()
    .describe("Words to search for. Switches to ranked search over names, SKUs and other product text. Only limit and offset work with it"),
  includeAssets: z
    .boolean()
    .optional()
    .describe("true: list products with their linked assets and asset counts. Default: false"),
  search: z.string().optional().describe("Show products whose name or SKU contains this text. Not with q"),
  status: status.optional().describe("Default mode only: show products with this status"),
  externalSource: externalSource.optional().describe("Default mode only: show products from this source"),
  hideEmpty: z
    .boolean()
    .optional()
    .describe("With includeAssets only: true hides products with no linked assets. Default: true"),
  sortBy: z
    .enum(["createdAt", "updatedAt", "name", "sku", "assetCount"])
    .optional()
    .describe("Sort field. Default: createdAt, or name with includeAssets. sku and updatedAt work only without includeAssets; assetCount only with it"),
  sortOrder: z
    .enum(["asc", "desc"])
    .optional()
    .describe("Sort direction. Default: desc, or asc with includeAssets"),
  limit: z.number().int().min(1).max(100).default(20).describe("Products per page, 1 to 100. Default: 20"),
  offset: z.number().int().min(0).default(0).describe("Number of products to skip, for the next page. Default: 0"),
  orgId,
}).strict();

function listProductsMisuse(params: z.output<typeof ListProductsSchema>): string | null {
  const set = (keys: readonly (keyof typeof params)[]) => keys.filter((key) => params[key] !== undefined);
  if (params.q) {
    const extra = set(["includeAssets", "search", "status", "externalSource", "hideEmpty", "sortBy", "sortOrder"]);
    return extra.length ? `${extra.join(", ")} do not work with q. Only limit and offset do.` : null;
  }
  if (params.includeAssets) {
    const extra = set(["status", "externalSource"]);
    if (params.sortBy === "sku" || params.sortBy === "updatedAt") extra.push("sortBy");
    return extra.length ? `${extra.join(", ")} do not work with includeAssets.` : null;
  }
  if (params.hideEmpty !== undefined) return "hideEmpty works only with includeAssets.";
  if (params.sortBy === "assetCount") return "sortBy assetCount works only with includeAssets.";
  return null;
}

const GetProductSchema = z.object({
  id: productId,
  orgId,
}).strict();

const CreateProductSchema = z.object({
  sku: z.string().min(1).max(100).describe("The product's SKU, up to 100 characters"),
  name: z.string().min(1).max(255).describe("Product name, up to 255 characters"),
  description: z.string().max(5000).optional().describe("Product description, up to 5000 characters"),
  status: status.default("active").describe("Product status. Default: active"),
  externalId: z.string().max(255).optional().describe("The product's id in another system, such as a store"),
  externalSource: externalSource.optional().describe("The system the product comes from"),
  externalUrl: z.string().url().max(2000).optional().describe("The product's page URL in that system"),
  orgId,
}).strict();

const UpdateProductSchema = z.object({
  id: productId,
  sku: z.string().min(1).max(100).optional().describe("New SKU, up to 100 characters"),
  name: z.string().min(1).max(255).optional().describe("New name, up to 255 characters"),
  description: z.string().max(5000).nullable().optional().describe("New description, up to 5000 characters. null clears it"),
  status: status.optional().describe("New status"),
  brand: z.string().max(255).nullable().optional().describe("Brand name. null clears it"),
  productCategory: z.string().max(255).nullable().optional().describe("Category name. null clears it"),
  productType: z.string().max(255).nullable().optional().describe("Product type. null clears it"),
  tags: z
    .array(z.string().max(100))
    .max(50)
    .optional()
    .describe("The complete tag list, up to 50 tags. Replaces the old tags; [] removes them all"),
  orgId,
}).strict();

const DeleteProductSchema = z.object({
  id: z.string().describe("Id of the product to delete for good, from sirv_list_products"),
  orgId,
}).strict();

const LinkAssetsToProductSchema = z.object({
  productId,
  assetIds: z.array(z.string()).min(1).max(100).describe("Ids of the library assets to link, 1 to 100"),
  role: z
    .enum(["main", "gallery", "lifestyle", "detail", "swatch"])
    .optional()
    .describe("The images' role on the product. Leave it out for no role"),
  orgId,
}).strict();

// Product deletes are permanent (products have no trash), so an agent gets no
// deleteAll and at most MAX_PRODUCT_DELETES_PER_CALL per call. People delete
// more from Studio.
const MAX_PRODUCT_DELETES_PER_CALL = 25;

const BulkProductActionSchema = z.object({
  action: z.enum(["delete", "updateStatus", "linkAssets", "updateFields"]).describe("The change to make to every product"),
  productIds: z
    .array(z.string())
    .optional()
    .describe(`Ids of the products to change, from sirv_list_products. At most ${MAX_PRODUCT_DELETES_PER_CALL} for delete`),
  status: status.optional().describe("New status. Needed for updateStatus"),
  assetIds: z.array(z.string()).optional().describe("Ids of the library assets to link, up to 100. Needed for linkAssets"),
  role: z
    .enum(["main", "gallery", "swatch", "lifestyle", "detail"])
    .optional()
    .describe("For linkAssets: the images' role. main takes one asset"),
  fields: z.object({
    brand: z.string().nullable().optional().describe("Brand name. null clears it"),
    productCategory: z.string().nullable().optional().describe("Category name. null clears it"),
    description: z.string().nullable().optional().describe("Description. null clears it"),
    status: status.optional().describe("New status"),
    tags: z.array(z.string()).optional().describe("Tags. tagMode decides whether they add to or replace the old tags"),
  }).optional().describe("Needed for updateFields: the fields to set on every product. Fields you leave out stay"),
  tagMode: z
    .enum(["merge", "replace"])
    .default("merge")
    .describe("For updateFields with tags: merge adds the tags, replace swaps the old tags for these. Default: merge"),
  orgId,
}).strict();

export const registerProductManagementTools: ToolRegistrar = (server, context) => {
  server.registerTool(
    "sirv_list_products",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_list_products.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_list_products.description,
      inputSchema: ListProductsSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.listProducts,
    },
    async (params) => {
      const misuse = listProductsMisuse(params);
      if (misuse) {
        return { content: [{ type: "text", text: `Error: ${misuse}` }], isError: true };
      }
      try {
        const client = context.getApiClient();
        if (params.q) {
          const result = await client.searchProducts({ ...params, q: params.q });
          const summary = result.products.map((p) => `- ${p.name} (SKU: ${p.sku}) [${p.status}] id: ${p.id}`).join("\n");
          return {
            content: [{ type: "text", text: `Found ${result.products.length} products.\n\n${summary}` }],
            structuredContent: result,
          };
        }

        const result = params.includeAssets
          ? await client.listProductsWithAssets(params)
          : await client.listProducts(params);
        const summary = result.products.map((p) =>
          "assetCount" in p
            ? `- ${p.name} (${p.assetCount} assets) [${p.status}] id: ${p.id}`
            : `- ${p.name} (SKU: ${p.sku}) [${p.status}] id: ${p.id}`
        ).join("\n");
        const more = nextPageHint(result.total, params.offset, result.products.length);

        return {
          content: [{ type: "text", text: `Found ${result.total} products.\n\n${summary}${more}` }],
          structuredContent: result,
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
    "sirv_get_product",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_get_product.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_get_product.description,
      inputSchema: GetProductSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.getProduct,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const product = await client.getProduct(params.id, params.orgId);

        const text = [
          `Name: ${product.name}`,
          `SKU: ${product.sku}`,
          `Status: ${product.status}`,
          product.description ? `Description: ${product.description}` : null,
          product.brand ? `Brand: ${product.brand}` : null,
          product.externalSource ? `Source: ${product.externalSource}` : null,
          product.externalUrl ? `URL: ${product.externalUrl}` : null,
        ].filter(Boolean).join("\n");

        return {
          content: [{ type: "text", text }],
          structuredContent: product,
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
    "sirv_create_product",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_create_product.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_create_product.description,
      inputSchema: CreateProductSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
      _meta: toolMeta.createProduct,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const { orgId: org, ...data } = params;
        const product = await client.createProduct(data, org);

        return {
          content: [{ type: "text", text: `Product "${product.name}" created (ID: ${product.id}).` }],
          structuredContent: { success: true, product },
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
    "sirv_update_product",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_update_product.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_update_product.description,
      inputSchema: UpdateProductSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: true,
      },
      _meta: toolMeta.updateProduct,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const { id, orgId: org, ...updates } = params;
        const product = await client.updateProduct(id, updates, org);

        return {
          content: [{ type: "text", text: `Product "${product.name}" updated.` }],
          structuredContent: { success: true, product },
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
    "sirv_delete_product",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_delete_product.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_delete_product.description,
      inputSchema: DeleteProductSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.deleteProduct,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        await client.deleteProduct(params.id, params.orgId);

        return {
          content: [{ type: "text", text: `Product ${params.id} deleted for good.` }],
          structuredContent: { success: true, id: params.id },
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
    "sirv_link_assets_to_product",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_link_assets_to_product.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_link_assets_to_product.description,
      inputSchema: LinkAssetsToProductSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.linkAssetsToProduct,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const { productId, orgId: org, ...data } = params;
        const result = await client.linkAssetsToProduct(productId, data, org);

        return {
          content: [{ type: "text", text: `Linked ${result.linked} asset(s) to product.` }],
          structuredContent: result,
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
    "sirv_bulk_edit_products",
    {
      title: PUBLIC_OPENAPI_TOOL_METADATA.sirv_bulk_edit_products.title,
      description: PUBLIC_OPENAPI_TOOL_METADATA.sirv_bulk_edit_products.description,
      inputSchema: BulkProductActionSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.bulkProductAction,
    },
    async (params) => {
      if (params.action === "delete" && (params.productIds?.length ?? 0) > MAX_PRODUCT_DELETES_PER_CALL) {
        return {
          content: [{ type: "text", text: `Error: Delete at most ${MAX_PRODUCT_DELETES_PER_CALL} products per call. Product deletes cannot be undone.` }],
          isError: true,
        };
      }
      try {
        const client = context.getApiClient();
        const { orgId: org, ...data } = params;
        const result = await client.bulkProductAction(data as Record<string, unknown>, org);

        return {
          content: [{ type: "text", text: `Bulk ${params.action} completed.` }],
          structuredContent: result,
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
