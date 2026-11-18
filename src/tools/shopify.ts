import { z } from "zod";
import type { ToolRegistrar } from "./types.js";
import { formatError } from "./types.js";
import { toolMeta } from "../openai/meta.js";

const orgId = z
  .string()
  .uuid()
  .optional()
  .describe("Workspace id from sirv_list_organizations. Default: the workspace you signed in to");

const ShopifyStatusSchema = z.object({
  orgId,
}).strict();

const PushImageToShopifySchema = z.object({
  productId: z.string().uuid().describe("Studio product id of a product imported from Shopify, from sirv_list_products"),
  assetId: z.string().uuid().describe("Studio asset id of the image to publish, from sirv_list_assets"),
  alt_text: z.string().max(512).optional().describe("Alt text for the image in Shopify, up to 512 characters"),
  set_as_featured: z.boolean().default(false).describe("true makes this image the product's featured image. Default: false"),
  idempotencyKey: z.string().uuid().optional().describe("Any UUID. Send the same one when you retry this publish, so Studio does not publish it twice"),
  orgId,
}).strict();

const SyncShopifyProductsSchema = z.object({
  importImages: z.boolean().default(true).describe("true also imports the products' images into the library as assets. Default: true"),
  orgId,
}).strict();

export const registerShopifyTools: ToolRegistrar = (server, context) => {
  server.registerTool(
    "sirv_get_shopify_status",
    {
      title: "Check Shopify Connection",
      description: `Check whether the workspace has a Shopify store connected and whether Studio's access to it still works.

Use it before sirv_push_image_to_shopify or sirv_sync_shopify_products. Do not use it to read products: use sirv_list_products. When needsReconnect is true, the user must reconnect the store in Studio.

Input: only the optional orgId; without it, the tool checks the workspace you signed in to.

Read-only: it changes nothing in Studio or in the store. Returns connected, valid, shop (the store domain), shopName and needsReconnect.

Credits: free.`,
      inputSchema: ShopifyStatusSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.shopifyStatus,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const status = await client.getShopifyStatus(params.orgId);

        let text: string;
        if (!status.connected) {
          text = "No Shopify store connected.";
        } else if (!status.valid) {
          text = `Shopify store ${status.shop} is connected but needs re-authentication.`;
        } else {
          text = `Connected to Shopify store: ${status.shopName || status.shop}`;
        }

        return {
          content: [{ type: "text", text }],
          structuredContent: status,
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
    "sirv_push_image_to_shopify",
    {
      title: "Push Image to Shopify",
      description: `Publish one library asset as an image of one Shopify product. The product must be imported from Shopify.

Use it to send a finished image to the store. To link an image to a product in Studio only, use sirv_link_assets_to_product.

This writes to the live store. Studio creates an approved publish plan and runs it in the background, so the image reaches Shopify a few seconds after this call returns. It only adds the image: replacing the store's images is done in Studio. Send the same idempotencyKey on a retry, so that the image is not published twice.

If Shopify changed the product since Studio last imported it, the publish fails with 409 "Shopify changed this product since it was imported". Run sirv_sync_shopify_products, then try again.

Returns the publish plan id, the run id and the run status.

Credits: free.`,
      inputSchema: PushImageToShopifySchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.pushImageToShopify,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const { productId, assetId, idempotencyKey, orgId: org, ...data } = params;
        const result = await client.pushImageToShopify(
          productId,
          { asset_id: assetId, ...data },
          org,
          idempotencyKey,
        );

        return {
          content: [{ type: "text", text: `Publishing the image to Shopify (plan ${result.planId}, run ${result.runId}, status ${result.status}).` }],
          structuredContent: { success: true, ...result },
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
    "sirv_sync_shopify_products",
    {
      title: "Sync Shopify Products",
      description: `Import the products of the connected Shopify store, and their images, into the Studio catalogue.

Use it to bring the store's catalogue into Studio, or after sirv_push_image_to_shopify reports that Shopify changed a product. To add one product by hand, use sirv_create_product.

Input: importImages (default true) also imports the products' images into the library as assets.

It starts a background import of the whole store and returns at once. Products appear in Studio while the import runs. A call while an import runs returns that run and starts no other.

Returns the import run id, whether this call started it, and the store domain.

Credits: free.`,
      inputSchema: SyncShopifyProductsSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.syncShopifyProducts,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const { orgId: org, ...options } = params;
        const result = await client.syncShopifyProducts(options, org);

        const text = result.created
          ? `Started a catalog import from ${result.shopDomain} (run ${result.runId}).`
          : `A catalog import from ${result.shopDomain} is already running (run ${result.runId}).`;

        return {
          content: [{ type: "text", text }],
          structuredContent: { success: true, ...result },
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
