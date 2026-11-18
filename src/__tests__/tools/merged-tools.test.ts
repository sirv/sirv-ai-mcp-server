import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { afterEach, describe, expect, it } from "vitest";
import { SirvApiClient } from "../../api-client.js";
import { registerAllTools } from "../../tools/index.js";

// Version 2.0 merged several tools into one. A real local server stands in for
// Studio's REST API and records each request, so each test shows which Studio
// endpoint a mode reaches.
type Seen = { method: string; path: string; query: URLSearchParams; body: Record<string, unknown> };
const servers: Server[] = [];
const seen: Seen[] = [];
async function studio(reply: (req: Seen) => unknown = () => ({}), authorize: unknown = { allowed: true }) {
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      const url = new URL(req.url ?? "/", "http://studio.test");
      const entry = { method: req.method ?? "", path: url.pathname, query: url.searchParams, body: JSON.parse(raw || "{}") };
      seen.push(entry);
      const body = entry.path === "/api/mcp/authorize-tool" ? authorize : reply(entry);
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
    });
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const api = new SirvApiClient(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, {
    kind: "apiKey",
    apiKey: "sk_live_test",
  });
  const mcp = new McpServer({ name: "test", version: "1.0.0" });
  registerAllTools(mcp, { getApiClient: () => api });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await mcp.connect(serverTransport);
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(clientTransport);
  return client;
}
function text(result: Awaited<ReturnType<Client["callTool"]>>) {
  return (result.content as { text: string }[]).map((part) => part.text).join("\n");
}
const studioCalls = () =>
  seen.filter((req) => req.path !== "/api/mcp/authorize-tool").map((req) => `${req.method} ${req.path}`);

afterEach(async () => {
  seen.length = 0;
  await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
});

describe("sirv_generate_alt_text", () => {
  it("describes an image URL and saves nothing", async () => {
    const client = await studio(() => ({ results: "A brown leather boot" }));

    const result = await client.callTool({
      name: "sirv_generate_alt_text",
      arguments: { image_url: "https://cdn.test/boot.jpg" },
    });

    expect(studioCalls()).toEqual(["POST /api/tools/alt-text"]);
    expect(seen.at(-1)?.body).toMatchObject({ image_url: "https://cdn.test/boot.jpg" });
    expect(result.structuredContent).toMatchObject({ alt_text: "A brown leather boot", saved: false });
  });

  it("writes alt text for a library asset and saves it on the asset", async () => {
    const client = await studio(() => ({ altText: "A brown leather boot" }));

    const result = await client.callTool({ name: "sirv_generate_alt_text", arguments: { asset_id: "asset-7" } });

    expect(studioCalls()).toEqual(["POST /api/assets/asset-7/alt-text"]);
    expect(result.structuredContent).toMatchObject({ alt_text: "A brown leather boot", saved: true, asset_id: "asset-7" });
  });

  it.each([
    ["both", { image_url: "https://cdn.test/boot.jpg", asset_id: "asset-7" }],
    ["neither", {}],
  ])("refuses %s of image_url and asset_id without calling Studio", async (_case, args) => {
    const client = await studio();

    const result = await client.callTool({ name: "sirv_generate_alt_text", arguments: args });

    expect(result.isError).toBe(true);
    expect(studioCalls()).toEqual([]);
  });
});

describe("sirv_list_assets", () => {
  it("lists the library with filters when no q is given", async () => {
    const client = await studio(() => ({ assets: [{ id: "asset-7", url: "https://cdn.test/boot.jpg" }], total: 1 }));

    await client.callTool({ name: "sirv_list_assets", arguments: { search: "boot", folderId: "root" } });

    expect(studioCalls()).toEqual(["GET /api/assets"]);
    expect(seen.at(-1)?.query.get("search")).toBe("boot");
  });

  it("runs a ranked full-text search when q is given", async () => {
    const client = await studio(() => ({
      hits: [{ id: "asset-9", filename: "boot.png", mimeType: "image/png", isFavorite: false }],
      total: 1,
      query: "leather boot",
    }));

    const result = await client.callTool({
      name: "sirv_list_assets",
      arguments: { q: "leather boot", mimeType: "image/png", sourceTool: "upscale", favorite: true },
    });

    expect(studioCalls()).toEqual(["GET /api/assets/search"]);
    expect(Object.fromEntries(seen.at(-1)!.query)).toMatchObject({
      q: "leather boot",
      mimeType: "image/png",
      sourceTool: "upscale",
      isFavorite: "true",
    });
    expect(text(result)).toContain("asset-9");
  });

  it.each([
    ["a folder filter with q", { q: "boot", folderId: "root" }],
    ["a search-only filter without q", { mimeType: "image/png" }],
  ])("refuses %s without calling Studio", async (_case, args) => {
    const client = await studio();

    const result = await client.callTool({ name: "sirv_list_assets", arguments: args });

    expect(result.isError).toBe(true);
    expect(studioCalls()).toEqual([]);
  });
});

describe("sirv_get_asset", () => {
  const custom = { season: { value: "Winter", type: "text" } };

  it("returns the asset with its custom metadata in one call", async () => {
    const client = await studio(() => ({
      id: "asset-7",
      url: "https://cdn.test/boot.jpg",
      customMetadata: custom,
      metadataTemplateId: "tpl-1",
    }));

    const result = await client.callTool({ name: "sirv_get_asset", arguments: { id: "asset-7" } });

    expect(studioCalls()).toEqual(["GET /api/assets/asset-7"]);
    expect(text(result)).toContain("Winter");
    expect(result.structuredContent).toMatchObject({ customMetadata: custom, metadataTemplateId: "tpl-1" });
  });

  it("adds the metadata template when asked", async () => {
    const client = await studio((req) =>
      req.path.endsWith("/metadata")
        ? { metadata: custom, templateId: "tpl-1", template: { id: "tpl-1", name: "Footwear" } }
        : { id: "asset-7", url: "https://cdn.test/boot.jpg", customMetadata: custom },
    );

    const result = await client.callTool({ name: "sirv_get_asset", arguments: { id: "asset-7", includeTemplate: true } });

    expect(studioCalls()).toEqual(["GET /api/assets/asset-7", "GET /api/assets/asset-7/metadata"]);
    expect(result.structuredContent).toMatchObject({ template: { name: "Footwear" } });
  });
});

describe("sirv_update_asset", () => {
  it("changes asset fields only through the asset endpoint", async () => {
    const client = await studio(() => ({ id: "asset-7", url: "https://cdn.test/boot.jpg", filename: "boot.jpg" }));

    await client.callTool({ name: "sirv_update_asset", arguments: { id: "asset-7", filename: "boot.jpg" } });

    expect(studioCalls()).toEqual(["PATCH /api/assets/asset-7"]);
  });

  it("changes custom metadata only through the metadata endpoint", async () => {
    const client = await studio(() => ({ metadata: { season: { value: "Winter", type: "text" } }, templateId: null }));

    const result = await client.callTool({
      name: "sirv_update_asset",
      arguments: { id: "asset-7", metadata: { season: { value: "Winter", type: "text" } }, templateId: null },
    });

    expect(studioCalls()).toEqual(["PATCH /api/assets/asset-7/metadata"]);
    expect(seen.at(-1)?.body).toEqual({ metadata: { season: { value: "Winter", type: "text" } }, templateId: null });
    expect(result.structuredContent).toMatchObject({ metadata: { season: { value: "Winter" } } });
  });

  it("changes fields and metadata together in one call", async () => {
    const client = await studio((req) =>
      req.path.endsWith("/metadata") ? { metadata: {}, templateId: null } : { id: "asset-7", url: "https://cdn.test/a.jpg" },
    );

    await client.callTool({
      name: "sirv_update_asset",
      arguments: { id: "asset-7", altText: "A boot", metadata: { season: { value: "Winter", type: "text" } } },
    });

    expect(studioCalls()).toEqual(["PATCH /api/assets/asset-7", "PATCH /api/assets/asset-7/metadata"]);
  });

  it("refuses a call that changes nothing", async () => {
    const client = await studio();

    const result = await client.callTool({ name: "sirv_update_asset", arguments: { id: "asset-7" } });

    expect(result.isError).toBe(true);
    expect(studioCalls()).toEqual([]);
  });
});

describe("sirv_list_products", () => {
  it("lists products with filters by default", async () => {
    const client = await studio(() => ({ products: [], total: 0 }));

    await client.callTool({ name: "sirv_list_products", arguments: { status: "active" } });

    expect(studioCalls()).toEqual(["GET /api/products"]);
  });

  it("runs a fuzzy name and SKU search when q is given", async () => {
    const client = await studio(() => ({ products: [{ id: "prod-3", name: "Boot", sku: "B1", status: "active" }] }));

    const result = await client.callTool({ name: "sirv_list_products", arguments: { q: "bot", limit: 5 } });

    expect(studioCalls()).toEqual(["GET /api/products/search"]);
    expect(Object.fromEntries(seen.at(-1)!.query)).toMatchObject({ q: "bot", limit: "5" });
    expect(text(result)).toContain("prod-3");
  });

  it("adds linked assets and counts when includeAssets is set", async () => {
    const client = await studio(() => ({
      products: [{ id: "prod-3", name: "Boot", status: "active", assetCount: 4, assets: [] }],
      total: 1,
      hasMore: false,
    }));

    const result = await client.callTool({
      name: "sirv_list_products",
      arguments: { includeAssets: true, hideEmpty: false, sortBy: "assetCount" },
    });

    expect(studioCalls()).toEqual(["GET /api/products/with-assets"]);
    expect(Object.fromEntries(seen.at(-1)!.query)).toMatchObject({ hideEmpty: "false", sortBy: "assetCount" });
    expect(text(result)).toContain("4 assets");
  });

  it.each([
    ["q with includeAssets", { q: "boot", includeAssets: true }],
    ["an asset-count sort without includeAssets", { sortBy: "assetCount" }],
    ["a status filter with includeAssets", { includeAssets: true, status: "active" }],
  ])("refuses %s without calling Studio", async (_case, args) => {
    const client = await studio();

    const result = await client.callTool({ name: "sirv_list_products", arguments: args });

    expect(result.isError).toBe(true);
    expect(studioCalls()).toEqual([]);
  });
});

describe("sirv_get_supplier_portal_settings", () => {
  const requirements = { hasRequirements: false, requirement: null };

  it("returns the SFTP connection and the submission requirements", async () => {
    const client = await studio((req) =>
      req.path === "/api/vendor/sftp"
        ? { configured: true, host: "sftp.vendor.test", sftpPort: 2022, username: "supplier", rootPath: "/" }
        : requirements,
    );

    const result = await client.callTool({ name: "sirv_get_supplier_portal_settings", arguments: {} });

    expect(seen.find((req) => req.path === "/api/mcp/authorize-tool")?.body).toEqual({ toolName: "supplier.sftp.ingest" });
    expect(studioCalls().sort()).toEqual(["GET /api/vendor/requirements", "GET /api/vendor/sftp"]);
    expect(result.structuredContent).toMatchObject({
      sftp: { configured: true, host: "sftp.vendor.test" },
      requirements,
    });
  });

  it("still returns the requirements when the workspace has no SFTP access", async () => {
    // This workspace's plan does not include supplier SFTP.
    const client = await studio(() => requirements, { allowed: false, code: "SUPPLIER_SFTP_NOT_AVAILABLE", error: "No SFTP." });

    const result = await client.callTool({ name: "sirv_get_supplier_portal_settings", arguments: {} });

    expect(result.isError).toBeFalsy();
    expect(studioCalls()).toEqual(["GET /api/vendor/requirements"]);
    expect(result.structuredContent).toMatchObject({
      sftp: { available: false, code: "SUPPLIER_SFTP_NOT_AVAILABLE" },
      requirements,
    });
  });
});

describe("sirv_cdn_update_file_metadata", () => {
  it("sends fields and tags to add as one metadata update", async () => {
    const client = await studio(() => ({ queued: true }));

    await client.callTool({
      name: "sirv_cdn_update_file_metadata",
      arguments: { file_path: "/products/boot.jpg", title: "Boot", add_tags: ["winter"] },
    });

    expect(studioCalls()).toEqual(["POST /api/zapier/sirv/metadata"]);
    expect(seen.at(-1)?.body).toEqual({ file_path: "/products/boot.jpg", title: "Boot", tags: ["winter"] });
  });

  it("removes tags through the tag endpoint", async () => {
    const client = await studio(() => ({ queued: true }));

    await client.callTool({
      name: "sirv_cdn_update_file_metadata",
      arguments: { file_path: "/products/boot.jpg", remove_tags: ["summer"] },
    });

    expect(studioCalls()).toEqual(["POST /api/zapier/sirv/tags"]);
    expect(seen.at(-1)?.body).toEqual({ file_path: "/products/boot.jpg", action: "remove", tags: ["summer"] });
  });

  it("refuses a call that changes nothing", async () => {
    const client = await studio();

    const result = await client.callTool({
      name: "sirv_cdn_update_file_metadata",
      arguments: { file_path: "/products/boot.jpg" },
    });

    expect(result.isError).toBe(true);
    expect(studioCalls()).toEqual([]);
  });
});

it("lists none of the tool names that version 2.0 removed", async () => {
  const client = await studio();
  const { tools } = await client.listTools();
  const names = tools.map((tool) => tool.name);

  for (const removed of [
    "sirv_alt_text",
    "sirv_generate_asset_alt_text",
    "sirv_search_assets",
    "sirv_get_asset_metadata",
    "sirv_update_asset_metadata",
    "sirv_search_products",
    "sirv_list_products_with_assets",
    "sirv_get_supplier_sftp_status",
    "sirv_get_supplier_review_assist_requirements",
    "sirv_cdn_update_file_tags",
    "sirv_batch_remove_background",
    "sirv_batch_upscale",
    "sirv_upscale",
    "sirv_generate",
  ]) {
    expect(names, removed).not.toContain(removed);
  }
  expect(names).toHaveLength(45);
});
