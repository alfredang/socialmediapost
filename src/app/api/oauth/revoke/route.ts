import { NextRequest } from "next/server";
import { jsonNoStore, OAuthError, oauthErrorResponse, preflight, revokeToken } from "@/lib/oauth";

export async function POST(req: NextRequest) {
  try {
    await revokeToken(new URLSearchParams(await req.text()), req.headers.get("authorization"));
    return jsonNoStore({});
  } catch (err) {
    if (err instanceof OAuthError) return oauthErrorResponse(err);
    throw err;
  }
}
export const OPTIONS = preflight;
