import { after, NextRequest, NextResponse } from "next/server";
import { authenticateApiKey, logApiRequest } from "@/lib/apikey";
import { appBaseUrl } from "@/lib/base-url";
import { callTool, listTools, ToolContext } from "@/lib/mcp-tools";

// Remote MCP server (Streamable HTTP, stateless): one POST per JSON-RPC message,
// answered with plain JSON. No sessions and no server-initiated messages, so GET
// and DELETE are 405, as the spec asks of servers without a stream.
//
// claude mcp add --transport http socialpost <origin>/api/mcp \
//   --header "Authorization: Bearer <api key>"

export const dynamic = "force-dynamic";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const INSTRUCTIONS =
  "Posts videos, photos and text to the user's own YouTube, Instagram, TikTok and other social accounts. " +
  "Start with list_accounts. For a file on the user's computer call create_upload, PUT the file with curl, then upload_video. " +
  "Posts are public by default: confirm the caption and networks with the user before publishing, or save a draft. " +
  "Publishing takes a few minutes; poll get_post_status and give the user the links.";

type Message = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

const fail = (id: Message["id"], code: number, message: string) => ({
  jsonrpc: "2.0",
  id: id ?? null,
  error: { code, message },
});

async function handle(msg: Message, ctx: ToolContext) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") return fail(null, -32600, "Invalid request");
  // Notifications and responses carry nothing to answer.
  if (msg.id === undefined || typeof msg.method !== "string") return null;
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id: msg.id, result });
  const params = msg.params ?? {};

  switch (msg.method) {
    case "initialize": {
      const wanted = String(params.protocolVersion ?? "");
      return ok({
        protocolVersion: VERSIONS.includes(wanted) ? wanted : VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "socialpost", title: "SocialPost", version: "1.0.0" },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: listTools() });
    case "tools/call": {
      const args = params.arguments ?? {};
      if (typeof args !== "object" || Array.isArray(args)) return fail(msg.id, -32602, "arguments must be an object");
      const result = await callTool(String(params.name ?? ""), args as Record<string, unknown>, ctx);
      return result ? ok(result) : fail(msg.id, -32602, `Unknown tool: ${params.name}`);
    }
    default:
      return fail(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}

export async function POST(req: NextRequest) {
  const auth = await authenticateApiKey(req);
  if (auth instanceof NextResponse) {
    auth.headers.set("www-authenticate", 'Bearer realm="SocialPost"');
    return auth;
  }

  let body: Message | Message[];
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(fail(null, -32700, "Parse error"), { status: 400 });
  }
  const batch = Array.isArray(body);
  const messages = (batch ? body : [body]) as Message[];
  if (messages.length === 0 || messages.length > 20) {
    return NextResponse.json(fail(null, -32600, "Invalid request"), { status: 400 });
  }

  const ctx: ToolContext = {
    accountId: auth.accountId,
    baseUrl: appBaseUrl(req.nextUrl.origin),
    background: (task) =>
      after(() => task().catch((err) => console.error("[mcp] background publish failed:", err))),
  };

  const replies = [];
  for (const m of messages) {
    const reply = await handle(m, ctx);
    if (reply) replies.push(reply);
  }
  // Only tool calls count as API usage, not the handshake chatter around them.
  if (messages.some((m) => m?.method === "tools/call")) await logApiRequest(auth.accountId, req, 200);

  if (replies.length === 0) return new NextResponse(null, { status: 202 });
  return NextResponse.json(batch ? replies : replies[0]);
}

const notAllowed = () =>
  NextResponse.json(
    { success: false, error: "This is an MCP endpoint. Add it to Claude or Codex; see /docs#mcp." },
    { status: 405, headers: { allow: "POST" } }
  );
export const GET = notAllowed;
export const DELETE = notAllowed;
