import { z } from "zod";
import type {
  SupplierAutofixResponse,
  SupplierReviewAssistRequirement,
  SupplierReviewAssistRequirementsResponse,
  SupplierSftpStatusResponse,
} from "../types.js";
import { toolMeta } from "../openai/meta.js";
import type { ToolRegistrar } from "./types.js";
import { formatError } from "./types.js";

const orgId = z
  .string()
  .uuid()
  .optional()
  .describe("Workspace id from sirv_list_organizations. Default: the workspace you signed in to");

const SupplierPortalSettingsSchema = z.object({
  orgId,
}).strict();

const SupplierAutofixFailedRuleSchema = z.object({
  ruleId: z.string().describe("The rule's id"),
  ruleType: z.string().describe("The rule's type, such as min_dimension"),
  passed: z.boolean().describe("false for a failed rule"),
  message: z.string().describe("What failed, in words"),
  details: z.record(z.string(), z.unknown()).optional().describe("The rule's own details, such as minWidth"),
}).strict();

const SupplierAutofixSchema = z.object({
  orgId,
  image_url: z.string().url().describe("Public URL of the supplier image to fix"),
  mode: z
    .enum(["auto", "prompt"])
    .default("auto")
    .describe("auto: fix the rules in failed_rules. prompt: follow the instruction in prompt. Default: auto"),
  failed_rules: z.array(SupplierAutofixFailedRuleSchema).optional().describe(
    "For auto mode: the rules the image failed, as the review returned them",
  ),
  prompt: z.string().optional().describe("For prompt mode: what to fix, in words"),
  max_iterations: z.number().int().min(1).max(5).default(3).describe(
    "Most fix rounds to run, 1 to 5. Default: 3",
  ),
  ai_model: z
    .enum(["gemini-2-flash", "gemini-3-flash"])
    .default("gemini-2-flash")
    .describe("Model that plans the fixes. Default: gemini-2-flash"),
  enabled_fixes: z.object({
    upscale: z.boolean().default(true).describe("Allow upscaling. Default: true"),
    remove_background: z.boolean().default(true).describe("Allow background removal. Default: true"),
    smart_crop: z.boolean().default(true).describe("Allow smart cropping. Default: true"),
    image_to_image: z.boolean().default(true).describe("Allow AI image edits. Default: true"),
  }).optional().describe("The kinds of fix the tool may use. Default: all of them"),
  upscale_model: z
    .enum(["esrgan", "clarity", "topaz"])
    .default("esrgan")
    .describe("Upscaler for an upscale fix. Default: esrgan"),
}).strict();

function renderSupplierSftpStatus(result: SupplierSftpStatusResponse): string {
  if (!result.configured) {
    return "Supplier SFTP is not configured for this workspace.";
  }

  return [
    "Supplier SFTP is configured.",
    `Host: ${result.host}`,
    `Port: ${result.sftpPort}`,
    `Username: ${result.username}`,
    `Root path: ${result.rootPath}`,
  ].join("\n");
}

function renderAutofixState(requirement: SupplierReviewAssistRequirement): string {
  if (requirement.autofixEnabled === true) {
    return "enabled";
  }

  if (requirement.autofixEnabled === false) {
    return "disabled";
  }

  return "not specified";
}

function renderSupplierReviewAssistRequirements(
  result: SupplierReviewAssistRequirementsResponse,
): string {
  if (!result.hasRequirements || !result.requirement) {
    return "No Supplier review-assist requirements are configured for this workspace.";
  }

  const { requirement } = result;
  const lines = [
    `Supplier review-assist requirements: ${requirement.specName}`,
    `Scope: ${requirement.scope}`,
    `Autofix: ${renderAutofixState(requirement)}`,
    `Pass threshold: ${requirement.passThreshold}`,
  ];

  if (requirement.rules.length > 0) {
    lines.push("Rules:");
    for (const rule of requirement.rules) {
      lines.push(`- ${rule.label}: ${rule.description}`);
    }
  }

  return lines.join("\n");
}

function renderSupplierAutofix(result: SupplierAutofixResponse): string {
  const lines = [
    "Supplier autofix completed.",
    `Fixed: ${result.fixed ? "yes" : "no"}`,
    `Result: ${result.image.url}`,
  ];

  if (result.appliedFixes && result.appliedFixes.length > 0) {
    lines.push(`Applied fixes: ${result.appliedFixes.join(", ")}`);
  }

  if (result.error) {
    lines.push(`Error: ${result.error}`);
  }

  return lines.join("\n");
}

export const registerSupplierPortalTools: ToolRegistrar = (server, context) => {
  server.registerTool(
    "sirv_get_supplier_portal_settings",
    {
      title: "Get Supplier Portal Settings",
      description: `Read the workspace's Supplier Portal settings in one call:
- sftp: the supplier SFTP connection, with host, port, username and root path.
- requirements: the rules that supplier images must meet, the pass threshold, and whether autofix is on.

Use it to tell a supplier how to connect, or to read the rules before sirv_run_supplier_autofix. Do not use it to change a setting or reset the SFTP password: do that in Studio.

Input: only the optional orgId; without it, the tool reads the workspace you signed in to.

The SFTP part needs Supplier Portal Pro SFTP. Without it, that part says it is not available, and the requirements still return. Read-only.

Credits: free.`,
      inputSchema: SupplierPortalSettingsSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: toolMeta.supplierPortalSettings,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        // Only the SFTP part needs Supplier Portal Pro, so only that part is gated.
        const [authorization, requirements] = await Promise.all([
          client.authorizeTool("supplier.sftp.ingest"),
          client.getSupplierReviewAssistRequirements(params.orgId),
        ]);
        const status = authorization.allowed ? await client.getSupplierSftpStatus(params.orgId) : null;
        const sftp = status ?? { available: false, code: authorization.code, error: authorization.error };
        const sftpText = status
          ? renderSupplierSftpStatus(status)
          : `Supplier SFTP is not available: ${authorization.error ?? authorization.code ?? "not authorised"}`;

        return {
          content: [{ type: "text", text: `${sftpText}\n\n${renderSupplierReviewAssistRequirements(requirements)}` }],
          structuredContent: { sftp, requirements },
        };
      } catch (error) {
        return {
          content: [{ type: "text", text: `Error: ${formatError(error)}` }],
          isError: true,
        };
      }
    },
  );

  server.registerTool(
    "sirv_run_supplier_autofix",
    {
      title: "Run Supplier Autofix",
      description: `Fix one supplier image with AI so that it meets the workspace's submission rules.

Use auto mode with the rules the image failed in failed_rules, or prompt mode with an instruction in prompt. Read the rules first with sirv_get_supplier_portal_settings. For one plain edit, such as a background removal, use that tool instead.

It runs up to max_iterations rounds of fixes, such as upscale, background removal, smart crop and AI edits. The source image does not change. Returns the fixed image URL, whether it was fixed, and the fixes that ran.

Credits: spends workspace credits. The cost depends on the fixes that run.`,
      inputSchema: SupplierAutofixSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
      _meta: toolMeta.supplierAutofix,
    },
    async (params) => {
      try {
        const client = context.getApiClient();
        const result = await client.runSupplierAutofix({
          aiModel: params.ai_model,
          enabledFixes: params.enabled_fixes
            ? {
                imageToImage: params.enabled_fixes.image_to_image,
                removeBackground: params.enabled_fixes.remove_background,
                smartCrop: params.enabled_fixes.smart_crop,
                upscale: params.enabled_fixes.upscale,
              }
            : undefined,
          failedRules: params.failed_rules,
          imageUrl: params.image_url,
          maxIterations: params.max_iterations,
          mode: params.mode,
          prompt: params.prompt,
          upscaleModel: params.upscale_model,
        }, params.orgId);

        return {
          content: [{ type: "text", text: renderSupplierAutofix(result) }],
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
};
