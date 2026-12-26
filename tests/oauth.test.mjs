// Signing in to the MCP server with OAuth: discovery, registration, consent,
// tokens, scopes, revocation and tenancy. Also the copy tools and prompts.
// Run: node tests/oauth.test.mjs [baseUrl]

import { createHash, randomBytes } from "node:crypto";
import { req, check, section, done, setup, teardown, assert, BASE } from "./_harness.mjs";

console.log("\nLahLah Post — connecting AI apps");
const ctx = await setup("oauth");
const other = await setup("oauth-other");
const REDIRECT = "https://client.example/callback";

const json = (path, body) => req("POST", path, { json: body });
const form = async (path, fields, headers = {}) => {
  const res = await fetch(`${BASE}${path}`, { method: "POST", headers, body: new URLSearchParams(fields), redirect: "manual" });
  return { status: res.status, location: res.headers.get("location"), data: await res.json().catch(() => null) };
};
const register = (over = {}) =>
  json("/api/oauth/register", { client_name: "QA Client", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none", ...over });
const pkce = () => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};
const consent = (clientId, challenge, { cookie = ctx.cookie, decision = "allow", posting = true, redirect = REDIRECT, headers = {} } = {}) =>
  form("/api/oauth/authorize", {
    client_id: clientId, redirect_uri: redirect, response_type: "code", state: "s1",
    code_challenge: challenge, code_challenge_method: "S256", decision,
    ...(posting ? { allow_posting: "on" } : {}),
  }, { cookie, ...headers });
const token = (fields) => form("/api/oauth/token", fields);
async function connect(clientId, opts) {
  const p = pkce();
  const back = new URL((await consent(clientId, p.challenge, opts)).location);
  const code = back.searchParams.get("code");
  const t = await token({ grant_type: "authorization_code", client_id: clientId, code, redirect_uri: REDIRECT, code_verifier: p.verifier });
  return { ...t.data, code, verifier: p.verifier };
}
async function rpc(bearer, method, params) {
  const res = await fetch(`${BASE}/api/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return { status: res.status, headers: res.headers, data: await res.json().catch(() => null) };
}
const tool = async (bearer, name, args = {}) => {
  const r = await rpc(bearer, "tools/call", { name, arguments: args });
  const text = r.data?.result?.content?.[0]?.text ?? "";
  return { error: r.data?.result?.isError, text, json: r.data?.result && !r.data.result.isError ? JSON.parse(text) : null, raw: r.data };
};

section("discovery");
{
  const none = await rpc(null, "initialize", {});
  const url = none.headers.get("www-authenticate")?.match(/resource_metadata="([^"]+)"/)?.[1];
  check("401 points to the resource metadata", () => assert.ok(url));
  const meta = await req("GET", new URL(url).pathname);
  check("resource metadata names /api/mcp", () => assert.match(meta.data.resource, /\/api\/mcp$/));
  const as = await req("GET", "/.well-known/oauth-authorization-server");
  check("server metadata offers S256 and registration", () => {
    assert.deepStrictEqual(as.data.code_challenge_methods_supported, ["S256"]);
    assert.match(as.data.registration_endpoint, /\/api\/oauth\/register$/);
    assert.strictEqual(as.data.issuer, meta.data.authorization_servers[0]);
  });
}

section("registration");
const client = (await register()).data;
{
  check("a client gets an id", () => assert.ok(client.client_id));
  for (const uri of ["http://evil.example/cb", "javascript:alert(1)", "https://a.example/cb#x", "not a url"]) {
    const r = await register({ redirect_uris: [uri] });
    check(`redirect refused: ${uri}`, () => assert.strictEqual(r.status, 400));
  }
}

section("consent");
{
  const p = pkce();
  const page = (q, cookie) => req("GET", `/oauth/authorize?${new URLSearchParams({
    client_id: client.client_id, redirect_uri: REDIRECT, response_type: "code", state: "s1", code_challenge: p.challenge, code_challenge_method: "S256", ...q,
  })}`, { cookie, redirect: "manual" });
  const anon = await page({});
  check("signed out -> login, and back again after", () => assert.match(anon.location ?? "", /\/login\?next=%2Foauth%2Fauthorize/));
  const shown = await page({}, ctx.cookie);
  check("shows the app and where it leads", () => assert.ok(shown.data.includes("QA Client") && shown.data.includes("client.example")));
  const wrong = await page({ redirect_uri: "https://evil.example/cb" }, ctx.cookie);
  check("unregistered redirect never leaves the site", () => assert.ok(!wrong.location && /didn.{1,8}t register/.test(wrong.data)));
  const plain = await page({ code_challenge_method: "plain" }, ctx.cookie);
  check("PKCE plain refused", () => assert.ok((plain.location ?? plain.data).includes("invalid_request")));
  const cross = await consent(client.client_id, p.challenge, { headers: { origin: "https://evil.example" } });
  check("cross-site consent refused", () => assert.strictEqual(cross.status, 403));
  const anonPost = await consent(client.client_id, p.challenge, { cookie: "" });
  check("consent needs a session", () => assert.strictEqual(anonPost.status, 401));
  const no = await consent(client.client_id, p.challenge, { decision: "deny" });
  check("Cancel -> access_denied with state", () => {
    const u = new URL(no.location);
    assert.strictEqual(u.searchParams.get("error"), "access_denied");
    assert.strictEqual(u.searchParams.get("state"), "s1");
  });
}

section("tokens");
{
  const p = pkce();
  const code = new URL((await consent(client.client_id, p.challenge)).location).searchParams.get("code");
  const base = { grant_type: "authorization_code", client_id: client.client_id, code, redirect_uri: REDIRECT };
  const badVerifier = await token({ ...base, code_verifier: "wrong" });
  check("wrong verifier refused", () => assert.strictEqual(badVerifier.data.error, "invalid_grant"));
  const badRedirect = await token({ ...base, code_verifier: p.verifier, redirect_uri: "https://client.example/other" });
  check("different redirect refused", () => assert.strictEqual(badRedirect.data.error, "invalid_grant"));
  const stranger = (await register()).data;
  const swapped = await token({ ...base, client_id: stranger.client_id, code_verifier: p.verifier });
  check("another client can't spend the code", () => assert.strictEqual(swapped.data.error, "invalid_grant"));
  const ok = await token({ ...base, code_verifier: p.verifier });
  check("code -> tokens", () => assert.ok(ok.data.access_token && ok.data.refresh_token));
  const works = await tool(ok.data.access_token, "list_accounts");
  check("token sees its own account", () => assert.strictEqual(works.json.profiles[0].profile, "qaprofile"));
  const replay = await token({ ...base, code_verifier: p.verifier });
  check("code replay refused", () => assert.strictEqual(replay.data.error, "invalid_grant"));
  const after = await rpc(ok.data.access_token, "ping");
  check("and the replay cut off the first tokens", () => assert.strictEqual(after.status, 401));
}
{
  const t = await connect(client.client_id);
  const rest = await fetch(`${BASE}/api/uploadposts/me`, { headers: { authorization: `Apikey ${t.access_token}` } });
  check("the token is no use on the REST API", () => assert.strictEqual(rest.status, 401));
  const refreshed = await token({ grant_type: "refresh_token", client_id: client.client_id, refresh_token: t.refresh_token });
  check("refresh rotates", () => assert.ok(refreshed.data.access_token && refreshed.data.refresh_token !== t.refresh_token));
  const asRefresh = await rpc(refreshed.data.refresh_token, "ping");
  check("a refresh token isn't an access token", () => assert.strictEqual(asRefresh.status, 401));
  await form("/api/oauth/revoke", { client_id: client.client_id, token: refreshed.data.refresh_token });
  const gone = await rpc(refreshed.data.access_token, "ping");
  check("revoke cuts access", () => assert.strictEqual(gone.status, 401));
}

section("view only");
{
  const t = await connect(client.client_id, { posting: false });
  check("scope is posts:read", () => assert.strictEqual(t.scope, "posts:read"));
  const names = (await rpc(t.access_token, "tools/list")).data.result.tools.map((x) => x.name);
  check("posting tools are not listed", () => assert.ok(names.includes("list_accounts") && !names.includes("upload_video")));
  const blocked = await tool(t.access_token, "upload_video", { platforms: ["youtube"], title: "x", draft: true });
  check("nor callable", () => assert.ok(blocked.error || blocked.raw.error));
  const widened = await token({ grant_type: "refresh_token", client_id: client.client_id, refresh_token: t.refresh_token, scope: "posts:read posts:write" });
  check("refresh can't widen the scope", () => assert.strictEqual(widened.data.scope, "posts:read"));
}

section("Connected Apps");
{
  const t = await connect(client.client_id);
  const html = (await req("GET", "/connected-apps", { cookie: ctx.cookie })).data;
  const id = html.match(/\\"id\\":\\"([a-z0-9]+)\\",\\"name\\":\\"QA Client/)?.[1];
  check("listed for its owner", () => assert.ok(id));
  const theirs = (await req("GET", "/connected-apps", { cookie: other.cookie })).data;
  check("not for anyone else", () => assert.ok(!theirs.includes("QA Client")));
  const foreign = await req("DELETE", `/api/internal/connected-apps?id=${id}`, { cookie: other.cookie });
  check("another account can't disconnect it", () => assert.strictEqual(foreign.status, 404));
  const mine = await req("DELETE", `/api/internal/connected-apps?id=${id}`, { cookie: ctx.cookie });
  check("Disconnect works", () => assert.strictEqual(mine.status, 200));
  const cut = await rpc(t.access_token, "ping");
  check("and is immediate", () => assert.strictEqual(cut.status, 401));
}

section("sign-in return path");
for (const next of ["https://evil.example", "//evil.example", "/\\evil.example"]) {
  const r = await req("GET", `/login?next=${encodeURIComponent(next)}`, { cookie: ctx.cookie, redirect: "manual" });
  check(`next=${next} stays here`, () => assert.ok(!(r.location ?? "").includes("evil")));
}

section("writing tools");
{
  const w = await tool(ctx.apiKey, "write_post_copy", { topic: "Sourdough starter tips for travellers", platforms: ["youtube", "tiktok", "instagram"] });
  check("copy for all three networks", () => {
    for (const n of ["youtube", "tiktok", "instagram"]) assert.ok(w.text.includes(n), w.text.slice(0, 200));
  });
  const c = await tool(ctx.apiKey, "check_post_copy", { platform: "instagram", caption: "Hi #a1 #b2 #c3 #d4 #e5 #f6" });
  check("six Instagram hashtags are flagged", () => assert.match(c.text, /allows 5/));
  const api = await req("POST", "/api/internal/copy", { json: { topic: "Bake bread" }, cookie: ctx.cookie });
  check("the composer route answers", () => assert.ok(api.data.success && api.data.copy.youtube.title));
  const anon = await req("POST", "/api/internal/copy", { json: { topic: "Bake bread" } });
  check("only when signed in", () => assert.strictEqual(anon.status, 401));
  const prompts = await rpc(ctx.apiKey, "prompts/list");
  check("prompts are listed", () => assert.ok(prompts.data.result.prompts.length >= 4));
  const got = await rpc(ctx.apiKey, "prompts/get", { name: prompts.data.result.prompts[0].name, arguments: {} });
  check("a prompt can be read, or says what it needs", () => assert.ok(got.data.result?.messages || got.data.error?.message));
}

section("phone apps");
{
  const profiles = await req("GET", "/api/internal/profiles", { cookie: ctx.cookie });
  check("profiles for the owner", () => assert.strictEqual(profiles.data.profiles[0].name, "qaprofile"));
  check("no tokens in the answer", () => assert.ok(!/accessToken|refreshToken/.test(JSON.stringify(profiles.data))));
  const anon = await req("GET", "/api/internal/profiles");
  check("not signed in -> 401", () => assert.strictEqual(anon.status, 401));
  const link = await req("POST", "/api/internal/share-link", { json: { username: "qaprofile" }, cookie: ctx.cookie });
  check("a connect token is issued", () => assert.ok(link.data.token));
  const start = await req("GET", `/api/auth/youtube?connect_token=${encodeURIComponent(link.data.token)}&app=1`, { redirect: "manual" });
  check("connecting goes to Google, or back to the app", () => assert.match(start.location ?? "", /^(https:\/\/accounts\.google\.com|lahlahpost:\/\/connected)/));
  const history = async () => (await req("GET", "/api/internal/posts", { cookie: ctx.cookie })).data.posts;
  const f = new FormData();
  for (const [k, v] of Object.entries({ profileId: ctx.profileId, type: "text", title: "T", description: "D", platforms: '["telegram"]', mode: "draft" })) f.set(k, v);
  const requestId = (await req("POST", "/api/internal/posts", { form: f, cookie: ctx.cookie })).data.requestId;
  const act = (action, cookie = ctx.cookie) => req("PATCH", "/api/internal/posts", { json: { requestId, action, background: true }, cookie });
  const early = await act("retry");
  check("a draft has nothing to retry", () => assert.strictEqual(early.status, 409));
  const foreign = await act("publish-now", other.cookie);
  check("another account can't publish it", () => assert.strictEqual(foreign.status, 404));
  await act("publish-now"); // nothing is connected, so it ends in a clean failure
  await new Promise((r) => setTimeout(r, 1500));
  const failed = (await history()).find((p) => p.request_id === requestId);
  check("publish by request id, then see the failure", () => assert.strictEqual(failed.status, "failed"));
  const again = await act("retry");
  check("a failure can be retried", () => assert.strictEqual(again.data.status, "publishing"));
  await new Promise((r) => setTimeout(r, 1500));
  const steal = await req("DELETE", `/api/internal/posts?requestId=${requestId}`, { cookie: other.cookie });
  check("another account can't delete it", () => assert.strictEqual(steal.status, 404));
  await req("DELETE", `/api/internal/posts?requestId=${requestId}`, { cookie: ctx.cookie });
  const left = await history();
  check("its owner can", () => assert.ok(!left.some((p) => p.request_id === requestId)));
}

await teardown(ctx);
await teardown(other);
process.exit(done("oauth.test.mjs"));
