import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, it } from "vitest";
import { registerAllTools } from "../../tools/index.js";

type Match = { name: string; title: string; summary: string; spendsCredits: boolean };

// The search needs no Studio call, so the API client throws if anything asks for it.
async function connect() {
  const server = new McpServer({ name: "test", version: "1.0.0" });
  registerAllTools(server, { getApiClient: () => { throw new Error("sirv_find_tools must not call Studio"); } } as never);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(clientTransport);
  return client;
}
async function find(query: string, limit?: number) {
  const client = await connect();
  const result = await client.callTool({ name: "sirv_find_tools", arguments: { query, ...(limit && { limit }) } });
  await client.close();
  return { result, tools: (result.structuredContent as { tools: Match[] }).tools };
}

describe("sirv_find_tools", () => {
  it("ranks the background removal tool first for 'remove background'", async () => {
    const { result, tools } = await find("remove background");

    expect(result.isError).toBeFalsy();
    expect(tools[0]).toMatchObject({ name: "sirv_remove_background", spendsCredits: true });
    expect(tools[0].summary).not.toContain("\n");
  });

  it("finds the Shopify tools for 'shopify'", async () => {
    const { tools } = await find("shopify", 10);

    expect(tools.map((tool) => tool.name)).toEqual(
      expect.arrayContaining(["sirv_get_shopify_status", "sirv_push_image_to_shopify", "sirv_sync_shopify_products"]),
    );
  });

  it("marks free tools as not spending credits", async () => {
    const { tools } = await find("list assets");

    expect(tools.find((tool) => tool.name === "sirv_list_assets")).toMatchObject({ spendsCredits: false });
  });

  it("returns an empty list for words no tool uses", async () => {
    const { result, tools } = await find("zebra quasar");

    expect(result.isError).toBeFalsy();
    expect(tools).toEqual([]);
  });

  it("returns no more tools than the limit", async () => {
    const { tools } = await find("image", 3);

    expect(tools).toHaveLength(3);
  });

  it("never lists itself", async () => {
    const { tools } = await find("find tools search", 10);

    expect(tools.map((tool) => tool.name)).not.toContain("sirv_find_tools");
  });
});
