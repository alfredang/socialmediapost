import { after, NextRequest, NextResponse } from "next/server";
import { authenticateApiKey, logApiRequest } from "@/lib/apikey";
import { appBaseUrl } from "@/lib/base-url";
import { callTool, listTools, ToolContext } from "@/lib/mcp-tools";
import { getPrompt, listPrompts } from "@/lib/mcp-prompts";
import { ACCESS_PREFIX, ALL_SCOPES, CORS, preflight, resourceMetadataUrl, verifyAccessToken } from "@/lib/oauth";

// Remote MCP server (Streamable HTTP, stateless): one POST per JSON-RPC message,
// answered with plain JSON. No sessions and no server-initiated messages, so GET
// and DELETE are 405, as the spec asks of servers without a stream.
//
// Clients sign in with OAuth (lib/oauth.ts) or send an API key as the bearer
// token. The 401 points at the OAuth metadata, which is how they find sign-in.

export const dynamic = "force-dynamic";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const INSTRUCTIONS =
  // ChatGPT reads the first 512 characters most closely, so the posting rules come first.
  "Posts videos, photos and text to the user's own YouTube, Instagram, TikTok and other accounts. " +
  "Start with list_accounts. Local file: create_upload, PUT it with curl, then upload_video. " +
  "Posts are public by default: show the user the words and networks and get a yes first, or save a draft. " +
  "Publishing takes minutes; poll get_post_status and give the links. " +
  "write_post_copy writes the title, captions, hashtags and emoji for each network. " +
  "youtube_search, youtube_popular, youtube_channel_videos and get_post_results show what is working. " +
  "With LahLah Video: export the project there as an MP4, then create_upload, PUT the exported file, write_post_copy, and upload_video. Use a 9:16 export for TikTok and Reels.";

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
        capabilities: { tools: {}, prompts: {} },
        serverInfo: { name: "lahlahpost", title: "LahLah Post", version: "1.1.0" },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: listTools(ctx.scopes) });
    case "prompts/list":
      return ok({ prompts: listPrompts() });
    case "prompts/get": {
      const prompt = getPrompt(String(params.name ?? ""), (params.arguments ?? {}) as Record<string, unknown>);
      return prompt ? ok(prompt) : fail(msg.id, -32602, `Unknown prompt: ${params.name}`);
    }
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

async function authenticate(req: NextRequest, base: string): Promise<{ accountId: string; scopes: readonly string[] } | NextResponse> {
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  let refused: NextResponse;
  if (token?.startsWith(ACCESS_PREFIX)) {
    const app = await verifyAccessToken(token);
    if (app) return app;
    refused = NextResponse.json({ success: false, error: "This sign-in has expired or was disconnected" }, { status: 401 });
  } else {
    const key = await authenticateApiKey(req);
    if (!(key instanceof NextResponse)) return { accountId: key.accountId, scopes: ALL_SCOPES };
    refused = key;
  }
  refused.headers.set(
    "www-authenticate",
    `Bearer realm="LahLah Post", resource_metadata="${resourceMetadataUrl(base)}", scope="${ALL_SCOPES.join(" ")}"` +
      (token ? ', error="invalid_token"' : "")
  );
  return refused;
}

export async function POST(req: NextRequest) {
  const res = await answer(req);
  for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
  return res;
}

async function answer(req: NextRequest): Promise<NextResponse> {
  const base = appBaseUrl(req.nextUrl.origin);
  const auth = await authenticate(req, base);
  if (auth instanceof NextResponse) return auth;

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
    baseUrl: base,
    scopes: auth.scopes,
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
    { success: false, error: "This is an MCP endpoint. Add it to your AI app; see /mcp." },
    { status: 405, headers: { ...CORS, allow: "POST" } }
  );
export const GET = notAllowed;
export const OPTIONS = preflight;
export const DELETE = notAllowed;
