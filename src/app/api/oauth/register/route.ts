import { NextRequest } from "next/server";
import { jsonNoStore, OAuthError, oauthErrorResponse, preflight, registerClient } from "@/lib/oauth";

// Registration is open by design, so cap how fast the table can grow. Global
// rather than per address: behind the proxy the address header is spoofable.
const WINDOW = 60_000;
const MAX_PER_WINDOW = 60;
let recent: number[] = [];

export async function POST(req: NextRequest) {
  const now = Date.now();
  recent = recent.filter((t) => now - t < WINDOW);
  if (recent.length >= MAX_PER_WINDOW) {
    return oauthErrorResponse(new OAuthError("temporarily_unavailable", "Too many registrations. Try again in a minute.", 429));
  }
  recent.push(now);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return oauthErrorResponse(new OAuthError("invalid_client_metadata", "Send a JSON object"));
  }
  try {
    return jsonNoStore(await registerClient(body), 201);
  } catch (err) {
    if (err instanceof OAuthError) return oauthErrorResponse(err);
    throw err;
  }
}
export const OPTIONS = preflight;
