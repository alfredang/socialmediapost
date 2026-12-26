// OAuth 2.1 for /api/mcp, so Claude, ChatGPT, n8n and other MCP clients can
// connect by signing in instead of pasting an API key.
//
// This server is both the authorization server and the protected resource.
// Clients register themselves (RFC 7591), PKCE S256 is mandatory, and tokens
// work on /api/mcp only: the REST API looks keys up in ApiKey and never here.

import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { db } from "./db";

export const SCOPES = {
  "posts:read": "See your connected accounts, posts and results",
  "posts:write": "Publish, schedule and cancel posts on your connected accounts",
} as const;
export type Scope = keyof typeof SCOPES;
export const ALL_SCOPES = Object.keys(SCOPES) as Scope[];

export const ACCESS_PREFIX = "lla_";
const REFRESH_PREFIX = "llr_";
const CODE_TTL = 5 * 60_000;
const ACCESS_TTL = 60 * 60_000;
const REFRESH_TTL = 90 * 24 * 60 * 60_000;
// Two workers of one client may refresh at the same moment. A repeat inside this
// window is that race; after it, a spent token is treated as stolen.
const REFRESH_GRACE = 60_000;

export const mcpUrl = (base: string) => `${base}/api/mcp`;
export const resourceMetadataUrl = (base: string) => `${base}/.well-known/oauth-protected-resource/api/mcp`;

/** Metadata, registration, token and MCP calls carry no cookies, so any origin may make them. */
export const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, accept, mcp-protocol-version, mcp-session-id",
  "access-control-expose-headers": "www-authenticate",
  "access-control-max-age": "86400",
};
export const preflight = () => new Response(null, { status: 204, headers: CORS });

export const jsonNoStore = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...CORS, "cache-control": "no-store", ...headers } });

/** An error in the shape RFC 6749 section 5.2 defines. */
export class OAuthError extends Error {
  constructor(readonly code: string, message: string, readonly status = 400) {
    super(message);
  }
}
export const oauthErrorResponse = (err: OAuthError) =>
  jsonNoStore({ error: err.code, error_description: err.message }, err.status);

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const secret = (prefix: string) => prefix + randomBytes(32).toString("base64url");
const parseList = (s: string): string[] => {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};

/** The scopes we know among those asked for; asking for none means all. */
export function parseScopes(raw: string | null | undefined): Scope[] {
  const wanted = (raw ?? "").split(/\s+/).filter(Boolean);
  const known = ALL_SCOPES.filter((s) => wanted.includes(s));
  return known.length ? known : ALL_SCOPES;
}

// ── clients ──────────────────────────────────────────────────────────────────

const BLOCKED_SCHEMES = new Set(["javascript:", "data:", "vbscript:", "file:", "blob:", "about:", "ftp:", "ws:", "wss:"]);
const isLoopback = (u: URL) => u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);

/** https anywhere, http on this computer only, or a desktop app's own scheme (cursor://…). */
export function redirectUriAllowed(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (raw.length > 2000 || u.hash || u.username || u.password) return false;
  if (u.protocol === "https:" || isLoopback(u)) return true;
  return u.protocol !== "http:" && !BLOCKED_SCHEMES.has(u.protocol);
}

/** Exact match, except that a loopback app may pick a new port each run (RFC 8252 section 7.3). */
export function redirectUriMatches(registered: string[], given: string): boolean {
  if (registered.includes(given)) return true;
  try {
    const g = new URL(given);
    if (!isLoopback(g)) return false;
    return registered.some((r) => {
      const u = new URL(r);
      return isLoopback(u) && u.hostname === g.hostname && u.pathname === g.pathname && u.search === g.search;
    });
  } catch {
    return false;
  }
}

/** Where the user goes after allowing, in words they can check. */
export function describeRedirect(uri: string): string {
  const u = new URL(uri);
  if (u.protocol === "https:") return u.host;
  if (isLoopback(u)) return "an app on this computer";
  return `the ${u.protocol.replace(":", "")} app on this computer`;
}

const UNUSED_CLIENT_TTL = 90 * 24 * 60 * 60_000;

export async function registerClient(body: Record<string, unknown>) {
  const uris = body.redirect_uris;
  if (!Array.isArray(uris) || uris.length === 0 || uris.length > 10 || uris.some((u) => typeof u !== "string" || !redirectUriAllowed(u))) {
    throw new OAuthError("invalid_redirect_uri", "redirect_uris must list 1 to 10 https, loopback or app-scheme URLs");
  }
  const method = typeof body.token_endpoint_auth_method === "string" ? body.token_endpoint_auth_method : "client_secret_basic";
  if (!["none", "client_secret_basic", "client_secret_post"].includes(method)) {
    throw new OAuthError("invalid_client_metadata", `Unsupported token_endpoint_auth_method: ${method}`);
  }
  // Control and bidi characters could disguise the name on the consent page.
  const name =
    (typeof body.client_name === "string" ? body.client_name : "")
      .replace(/[\p{Cc}\p{Cf}]/gu, "")
      .trim()
      .slice(0, 80) || "Unnamed app";

  await db.oAuthClient.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - UNUSED_CLIENT_TTL) }, apps: { none: {} } },
  });
  const clientSecret = method === "none" ? null : secret("lls_");
  const client = await db.oAuthClient.create({
    data: { name, redirectUris: JSON.stringify(uris), secretHash: clientSecret ? sha256(clientSecret) : null },
  });
  return {
    client_id: client.id,
    client_id_issued_at: Math.floor(client.createdAt.getTime() / 1000),
    ...(clientSecret ? { client_secret: clientSecret, client_secret_expires_at: 0 } : {}),
    client_name: name,
    redirect_uris: uris,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: method,
    scope: ALL_SCOPES.join(" "),
  };
}

// ── authorization request ────────────────────────────────────────────────────

export const AUTHORIZE_PARAMS = [
  "response_type", "client_id", "redirect_uri", "scope", "state", "code_challenge", "code_challenge_method", "resource",
] as const;

export type AuthorizeRequest = {
  client: { id: string; name: string };
  redirectUri: string;
  scopes: Scope[];
  state: string;
  codeChallenge: string;
};

export type AuthorizeCheck =
  | { ok: true; request: AuthorizeRequest }
  // The client or redirect is wrong: tell the user, never redirect.
  | { ok: false; message: string }
  // Anything else goes back to the client.
  | { ok: false; redirect: string };

/** Adds the response to the client's redirect URI. `iss` goes on every one (RFC 9207). */
export function authorizeRedirect(base: string, redirectUri: string, state: string, params: Record<string, string>) {
  const u = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  if (state) u.searchParams.set("state", state);
  u.searchParams.set("iss", base);
  return u.toString();
}

export async function checkAuthorizeRequest(base: string, p: Record<string, string>): Promise<AuthorizeCheck> {
  const client = p.client_id ? await db.oAuthClient.findUnique({ where: { id: p.client_id } }) : null;
  if (!client) {
    return { ok: false, message: "This app isn't registered here any more. Remove the connector in the app and add it again." };
  }
  if (!p.redirect_uri || !redirectUriMatches(parseList(client.redirectUris), p.redirect_uri)) {
    return { ok: false, message: "The app asked to send you to an address it didn't register, so the request was stopped." };
  }
  const state = p.state ?? "";
  const bad = (error: string, error_description: string) =>
    ({ ok: false, redirect: authorizeRedirect(base, p.redirect_uri, state, { error, error_description }) }) as const;

  if (p.response_type !== "code") return bad("unsupported_response_type", "Only response_type=code is supported");
  if (p.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge ?? "")) {
    return bad("invalid_request", "PKCE with code_challenge_method=S256 is required");
  }
  if (p.resource && !resourceIsOurs(base, p.resource)) return bad("invalid_target", `The only resource here is ${mcpUrl(base)}`);
  return {
    ok: true,
    request: {
      client: { id: client.id, name: client.name },
      redirectUri: p.redirect_uri,
      scopes: parseScopes(p.scope),
      state,
      codeChallenge: p.code_challenge,
    },
  };
}

// Clients send the server URL or just its origin, with or without a slash. Both
// name this server, and its tokens are only ever valid on /api/mcp.
function resourceIsOurs(base: string, resource: string) {
  const r = resource.replace(/\/+$/, "");
  return r === mcpUrl(base) || r === base;
}

export async function issueCode(accountId: string, req: AuthorizeRequest, scopes: Scope[]): Promise<string> {
  const code = secret("llc_");
  await db.oAuthCode.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - REFRESH_TTL) } } });
  await db.oAuthCode.create({
    data: {
      hash: sha256(code),
      clientId: req.client.id,
      accountId,
      redirectUri: req.redirectUri,
      codeChallenge: req.codeChallenge,
      scopes: JSON.stringify(scopes),
      expiresAt: new Date(Date.now() + CODE_TTL),
    },
  });
  return code;
}

// ── token endpoint ───────────────────────────────────────────────────────────

async function authenticateClient(form: URLSearchParams, authorization: string | null) {
  let id = form.get("client_id") ?? "";
  let given = form.get("client_secret") ?? "";
  const basic = authorization?.match(/^Basic\s+(.+)$/i);
  if (basic) {
    const [u, ...rest] = Buffer.from(basic[1], "base64").toString("utf8").split(":");
    try {
      id = decodeURIComponent(u);
      given = decodeURIComponent(rest.join(":"));
    } catch {
      throw new OAuthError("invalid_client", "Malformed client credentials", 401);
    }
  }
  const client = id ? await db.oAuthClient.findUnique({ where: { id } }) : null;
  if (!client) throw new OAuthError("invalid_client", "Unknown client", 401);
  if (client.secretHash && !timingSafeEqual(Buffer.from(client.secretHash), Buffer.from(sha256(given)))) {
    throw new OAuthError("invalid_client", "Wrong client secret", 401);
  }
  return client;
}

async function issueTokens(appId: string, scopes: string[]) {
  const access = secret(ACCESS_PREFIX);
  const refresh = secret(REFRESH_PREFIX);
  const scopesJson = JSON.stringify(scopes);
  await db.oAuthToken.deleteMany({ where: { appId, expiresAt: { lt: new Date() } } });
  await db.oAuthToken.createMany({
    data: [
      { hash: sha256(access), kind: "access", appId, scopes: scopesJson, expiresAt: new Date(Date.now() + ACCESS_TTL) },
      { hash: sha256(refresh), kind: "refresh", appId, scopes: scopesJson, expiresAt: new Date(Date.now() + REFRESH_TTL) },
    ],
  });
  return {
    access_token: access,
    token_type: "Bearer",
    expires_in: ACCESS_TTL / 1000,
    refresh_token: refresh,
    scope: scopes.join(" "),
  };
}

const revokeApp = (id: string) => db.connectedApp.deleteMany({ where: { id } });

export async function exchange(base: string, form: URLSearchParams, authorization: string | null) {
  const client = await authenticateClient(form, authorization);
  const resource = form.get("resource");
  if (resource && !resourceIsOurs(base, resource)) throw new OAuthError("invalid_target", `The only resource here is ${mcpUrl(base)}`);

  switch (form.get("grant_type")) {
    case "authorization_code": {
      const hash = sha256(form.get("code") ?? "");
      const code = await db.oAuthCode.findUnique({ where: { hash } });
      if (!code || code.clientId !== client.id) throw new OAuthError("invalid_grant", "Unknown code");
      if (code.usedAt) {
        // Someone is replaying it, so what the first use produced can't be trusted.
        if (code.appId) await revokeApp(code.appId);
        throw new OAuthError("invalid_grant", "This code was already used");
      }
      if (code.expiresAt < new Date()) throw new OAuthError("invalid_grant", "This code has expired");
      if (code.redirectUri !== form.get("redirect_uri")) throw new OAuthError("invalid_grant", "redirect_uri doesn't match");
      const challenge = createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url");
      if (challenge !== code.codeChallenge) throw new OAuthError("invalid_grant", "code_verifier doesn't match");

      return db.$transaction(async (tx) => {
        const claimed = await tx.oAuthCode.updateMany({ where: { hash, usedAt: null }, data: { usedAt: new Date() } });
        if (claimed.count === 0) throw new OAuthError("invalid_grant", "This code was already used");
        // The owner may have been deleted between allowing and exchanging.
        if (!(await tx.account.findUnique({ where: { id: code.accountId }, select: { id: true } }))) {
          throw new OAuthError("invalid_grant", "The account no longer exists");
        }
        const app = await tx.connectedApp.create({
          data: { accountId: code.accountId, clientId: client.id, name: client.name, scopes: code.scopes },
        });
        await tx.oAuthCode.update({ where: { hash }, data: { appId: app.id } });
        return app;
      }).then((app) => issueTokens(app.id, parseList(app.scopes)));
    }
    case "refresh_token": {
      const hash = sha256(form.get("refresh_token") ?? "");
      const token = await db.oAuthToken.findUnique({ where: { hash }, include: { app: true } });
      if (!token || token.kind !== "refresh" || token.app.clientId !== client.id || token.expiresAt < new Date()) {
        throw new OAuthError("invalid_grant", "Unknown or expired refresh token");
      }
      if (token.usedAt && Date.now() - token.usedAt.getTime() > REFRESH_GRACE) {
        await revokeApp(token.appId);
        throw new OAuthError("invalid_grant", "This refresh token was already used, so access was revoked. Sign in again.");
      }
      await db.oAuthToken.updateMany({ where: { hash, usedAt: null }, data: { usedAt: new Date() } });
      // A client may narrow its scopes on refresh, never widen them.
      const held = parseList(token.scopes);
      const asked = form.get("scope")?.split(/\s+/).filter((s) => held.includes(s)) ?? [];
      return issueTokens(token.appId, asked.length ? asked : held);
    }
    default:
      throw new OAuthError("unsupported_grant_type", "Use authorization_code or refresh_token");
  }
}

/** RFC 7009. Revoking either token disconnects the app; unknown tokens are not an error. */
export async function revokeToken(form: URLSearchParams, authorization: string | null) {
  const client = await authenticateClient(form, authorization);
  const token = await db.oAuthToken.findUnique({ where: { hash: sha256(form.get("token") ?? "") }, include: { app: true } });
  if (token && token.app.clientId === client.id) await revokeApp(token.appId);
}

// ── resource side ────────────────────────────────────────────────────────────

export async function verifyAccessToken(raw: string): Promise<{ accountId: string; appId: string; scopes: string[] } | null> {
  const token = await db.oAuthToken.findUnique({ where: { hash: sha256(raw) }, include: { app: true } });
  if (!token || token.kind !== "access" || token.expiresAt < new Date()) return null;
  await db.connectedApp.updateMany({ where: { id: token.appId }, data: { lastUsedAt: new Date() } });
  return { accountId: token.app.accountId, appId: token.appId, scopes: parseList(token.scopes) };
}
