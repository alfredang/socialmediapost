import { NextRequest } from "next/server";
import { appBaseUrl } from "@/lib/base-url";
import { ALL_SCOPES, CORS, mcpUrl, preflight } from "@/lib/oauth";

export const dynamic = "force-dynamic";

// RFC 9728. Clients look at /.well-known/oauth-protected-resource/api/mcp first
// and the bare path second.
export async function GET(req: NextRequest, { params }: { params: Promise<{ path?: string[] }> }) {
  const path = (await params).path?.join("/");
  if (path && path !== "api/mcp") return Response.json({ error: "not_found" }, { status: 404, headers: CORS });
  const base = appBaseUrl(req.nextUrl.origin);
  return Response.json(
    {
      resource: mcpUrl(base),
      resource_name: "LahLah Post",
      authorization_servers: [base],
      scopes_supported: ALL_SCOPES,
      bearer_methods_supported: ["header"],
      resource_documentation: `${base}/mcp`,
    },
    { headers: CORS }
  );
}
export const OPTIONS = preflight;
