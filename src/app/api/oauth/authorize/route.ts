import { NextRequest, NextResponse } from "next/server";
import { appBaseUrl } from "@/lib/base-url";
import { requireSession } from "@/lib/internal-auth";
import { AUTHORIZE_PARAMS, authorizeRedirect, checkAuthorizeRequest, issueCode } from "@/lib/oauth";

// The consent form posts here. Everything is checked again: the form's hidden
// fields are as untrusted as the original query string.
export async function POST(req: NextRequest) {
  const base = appBaseUrl(req.nextUrl.origin);
  // The session cookie is SameSite=Lax, which already stops cross-site posts.
  // This also stops a sibling subdomain, which counts as same-site.
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(base).origin && origin !== req.nextUrl.origin) {
    return NextResponse.json({ success: false, error: "Cross-site request refused" }, { status: 403 });
  }
  const account = await requireSession();
  if (account instanceof NextResponse) return account;

  const form = await req.formData();
  const params: Record<string, string> = {};
  for (const name of AUTHORIZE_PARAMS) {
    const v = form.get(name);
    if (typeof v === "string") params[name] = v;
  }
  const check = await checkAuthorizeRequest(base, params);
  if (!check.ok) {
    if ("redirect" in check) return NextResponse.redirect(check.redirect, 303);
    return NextResponse.json({ success: false, error: check.message }, { status: 400 });
  }
  const { request } = check;
  if (form.get("decision") !== "allow") {
    const denied = { error: "access_denied", error_description: "The user said no" };
    return NextResponse.redirect(authorizeRedirect(base, request.redirectUri, request.state, denied), 303);
  }
  // Reading is always included; posting only if it was asked for and left ticked.
  const scopes = request.scopes.filter((s) => s !== "posts:write" || form.get("allow_posting") === "on");
  const code = await issueCode(account, request, scopes.length ? scopes : ["posts:read"]);
  return NextResponse.redirect(authorizeRedirect(base, request.redirectUri, request.state, { code }), 303);
}
