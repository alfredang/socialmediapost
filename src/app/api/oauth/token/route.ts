import { NextRequest } from "next/server";
import { appBaseUrl } from "@/lib/base-url";
import { exchange, jsonNoStore, OAuthError, oauthErrorResponse, preflight } from "@/lib/oauth";

export async function POST(req: NextRequest) {
  try {
    const form = new URLSearchParams(await req.text());
    return jsonNoStore(await exchange(appBaseUrl(req.nextUrl.origin), form, req.headers.get("authorization")));
  } catch (err) {
    if (err instanceof OAuthError) return oauthErrorResponse(err);
    throw err;
  }
}
export const OPTIONS = preflight;
