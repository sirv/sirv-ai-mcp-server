import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

// Studio rows name the people who own, upload, review or change them, and
// photo EXIF can hold where a picture was taken. No tool request needs either,
// so neither leaves this server. Matches userId, ownerId, submittedBy,
// updatedByUserId, assignedReviewerId, shopEmail, gps and their snake_case forms.
// The workspace names its own metadata fields and the user asks to read them,
// so those maps pass unchanged: `photographedBy` there is a field, not a person.
// Studio asset rows keep them in `customMetadata`; a tool that returns such a map
// under another key marks it with keepUserFields.
const PERSONAL_KEY =
  /^((user|owner|actor)(Id|_id)|email|gps)$|(UserId|_user_id|ReviewerId|_reviewer_id|Email|_email|By|_by)$/;
const userFieldMaps = new WeakSet<object>();

export function keepUserFields<T extends object>(map: T): T {
  userFieldMaps.add(map);
  return map;
}

export function stripPersonalData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripPersonalData);
  if (!value || typeof value !== "object" || userFieldMaps.has(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !PERSONAL_KEY.test(key))
      .map(([key, child]) => [key, key === "customMetadata" ? child : stripPersonalData(child)]),
  );
}

type Handler = (...args: unknown[]) => unknown;

export function installPersonalDataRedaction(server: McpServer): void {
  const mutable = server as unknown as { registerTool: (name: string, config: unknown, handler: Handler) => unknown };
  const registerTool = mutable.registerTool.bind(server);
  mutable.registerTool = (name, config, handler) =>
    registerTool(name, config, async (...args: unknown[]) => stripPersonalData(await handler(...args)));
}
