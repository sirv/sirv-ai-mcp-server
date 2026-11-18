import { describe, expect, it, vi } from "vitest";
import { registerSupplierPortalTools } from "../../tools/supplier-portal.js";
import type { ToolContext, ToolServer } from "../../tools/types.js";

function createFakeServer() {
  const handlers = new Map<string, (...args: unknown[]) => Promise<unknown>>();
  const configs = new Map<string, Record<string, unknown>>();
  const server = {
    registerTool: vi.fn((name: string, config: Record<string, unknown>, handler: (...args: unknown[]) => Promise<unknown>) => {
      configs.set(name, config);
      handlers.set(name, handler);
      return { name };
    }),
  };

  return {
    configs,
    handlers,
    server: server as unknown as ToolServer,
  };
}

describe("Supplier Portal MCP tools", () => {
  it("returns the SFTP connection details and the requirement rules together", async () => {
    const { configs, handlers, server } = createFakeServer();
    const getSupplierSftpStatus = vi.fn().mockResolvedValue({
      configured: true,
      host: "sftp.vendor.test",
      rootPath: "/",
      sftpPort: 2022,
      username: "supplier@example.com",
    });
    const getSupplierReviewAssistRequirements = vi.fn().mockResolvedValue({
      hasRequirements: true,
      requirement: {
        autofixEnabled: true,
        failAction: "queue_manual",
        filenamePolicy: null,
        passThreshold: 0.95,
        rules: [
          {
            description: "Images must be at least 1200 px wide.",
            label: "Minimum width",
            type: "min_dimension",
          },
        ],
        scope: "organization",
        specDescription: "Hero image intake rules",
        specName: "Hero images",
        strictMode: true,
        videoAutofixTarget: null,
      },
    });
    const context = {
      getApiClient: () => ({
        authorizeTool: vi.fn().mockResolvedValue({ allowed: true }),
        getSupplierReviewAssistRequirements,
        getSupplierSftpStatus,
      }),
    } as unknown as ToolContext;

    registerSupplierPortalTools(server, context);

    const result = (await handlers.get("sirv_get_supplier_portal_settings")?.({
      orgId: "org-1",
    })) as { content: { text: string }[] };

    expect(configs.get("sirv_get_supplier_portal_settings")).toMatchObject({
      annotations: { destructiveHint: false, readOnlyHint: true },
    });
    expect(getSupplierSftpStatus).toHaveBeenCalledWith("org-1");
    expect(getSupplierReviewAssistRequirements).toHaveBeenCalledWith("org-1");
    for (const value of ["sftp.vendor.test", "2022", "supplier@example.com", "Hero images", "Minimum width", "0.95"]) {
      expect(result.content[0].text).toContain(value);
    }
    expect(result).toMatchObject({
      structuredContent: {
        sftp: { configured: true, host: "sftp.vendor.test" },
        requirements: { hasRequirements: true, requirement: { autofixEnabled: true, specName: "Hero images" } },
      },
    });
  });

  it("reports a workspace with neither SFTP nor requirements set up", async () => {
    const { handlers, server } = createFakeServer();
    const context = {
      getApiClient: () => ({
        authorizeTool: vi.fn().mockResolvedValue({ allowed: true }),
        getSupplierReviewAssistRequirements: vi.fn().mockResolvedValue({ hasRequirements: false, requirement: null }),
        getSupplierSftpStatus: vi.fn().mockResolvedValue({ configured: false }),
      }),
    } as unknown as ToolContext;

    registerSupplierPortalTools(server, context);

    const result = await handlers.get("sirv_get_supplier_portal_settings")?.({});

    expect(result).toMatchObject({
      structuredContent: {
        sftp: { configured: false },
        requirements: { hasRequirements: false, requirement: null },
      },
    });
  });

  it("registers a Supplier autofix tool that returns the fixed image result", async () => {
    const { configs, handlers, server } = createFakeServer();
    const runSupplierAutofix = vi.fn().mockResolvedValue({
      image: { url: "https://cdn.test/fixed.png" },
      fixed: true,
      appliedFixes: ["smart_crop"],
      simpleFixes: 1,
      agentFixes: 0,
    });
    const context = {
      getApiClient: () => ({ runSupplierAutofix }),
    } as unknown as ToolContext;

    registerSupplierPortalTools(server, context);

    const result = await handlers.get("sirv_run_supplier_autofix")?.({
      orgId: "org-1",
      image_url: "https://cdn.test/input.png",
      mode: "auto",
      failed_rules: [
        {
          ruleId: "min-width",
          ruleType: "min_dimension",
          passed: false,
          message: "Image must be at least 1200 px wide.",
          details: { minWidth: 1200 },
        },
      ],
      max_iterations: 2,
      ai_model: "gemini-2-flash",
      enabled_fixes: {
        upscale: false,
        remove_background: true,
        smart_crop: true,
        image_to_image: false,
      },
      upscale_model: "esrgan",
    });

    expect(configs.get("sirv_run_supplier_autofix")).toMatchObject({
      annotations: {
        destructiveHint: false,
        idempotentHint: false,
        readOnlyHint: false,
      },
      title: "Run Supplier Autofix",
    });
    expect(runSupplierAutofix).toHaveBeenCalledWith({
      aiModel: "gemini-2-flash",
      enabledFixes: {
        imageToImage: false,
        removeBackground: true,
        smartCrop: true,
        upscale: false,
      },
      failedRules: [
        {
          ruleId: "min-width",
          ruleType: "min_dimension",
          passed: false,
          message: "Image must be at least 1200 px wide.",
          details: { minWidth: 1200 },
        },
      ],
      imageUrl: "https://cdn.test/input.png",
      maxIterations: 2,
      mode: "auto",
      upscaleModel: "esrgan",
    }, "org-1");
    expect(result).toMatchObject({
      content: [
        {
          text: [
            "Supplier autofix completed.",
            "Fixed: yes",
            "Result: https://cdn.test/fixed.png",
            "Applied fixes: smart_crop",
          ].join("\n"),
          type: "text",
        },
      ],
      structuredContent: {
        image: { url: "https://cdn.test/fixed.png" },
        fixed: true,
        appliedFixes: ["smart_crop"],
      },
    });
  });
});
