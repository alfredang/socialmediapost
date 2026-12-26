import { NextRequest } from "next/server";
import { appBaseUrl } from "@/lib/base-url";
import { ALL_SCOPES, CORS, preflight } from "@/lib/oauth";

export const dynamic = "force-dynamic";

// RFC 8414.
export function GET(req: NextRequest) {
  const base = appBaseUrl(req.nextUrl.origin);
  const authMethods = ["none", "client_secret_basic", "client_secret_post"];
  return Response.json(
    {
      issuer: base,
      authorization_endpoint: `${base}/oauth/authorize`,
      token_endpoint: `${base}/api/oauth/token`,
      registration_endpoint: `${base}/api/oauth/register`,
      revocation_endpoint: `${base}/api/oauth/revoke`,
      scopes_supported: ALL_SCOPES,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: authMethods,
      revocation_endpoint_auth_methods_supported: authMethods,
      authorization_response_iss_parameter_supported: true,
      service_documentation: `${base}/mcp`,
    },
    { headers: CORS }
  );
}
export const OPTIONS = preflight;
