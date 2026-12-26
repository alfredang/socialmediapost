// Where to go after signing in. Only the OAuth consent page is ever accepted, so
// the parameter can't be used to bounce someone to another site or page.

export const HOME = "/video";
export const NEXT_COOKIE = "sp_next";

export function safeNext(raw: unknown): string | null {
  return typeof raw === "string" && raw.startsWith("/oauth/authorize?") && raw.length < 4000 ? raw : null;
}

/** For sign-in methods that leave the site and come back (Google, the magic link). */
export const nextCookieOptions = { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 15 * 60 };
