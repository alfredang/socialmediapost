// Remote MCP server: auth, handshake, tools, upload links, tenancy and the
// checks that must stop a post before anything is published. No posting.
// Run: node tests/mcp.test.mjs [baseUrl]

import { req, check, section, done, setup, teardown, assert, BASE } from "./_harness.mjs";

console.log("\nLahLah Post — MCP server");
const ctx = await setup("mcp");
const other = await setup("mcp-other");

let id = 0;
async function rpc(method, params, key = ctx.apiKey) {
  const res = await fetch(`${BASE}/api/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(key ? { authorization: `Bearer ${key}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
  });
  return { status: res.status, headers: res.headers, data: await res.json().catch(() => null) };
}
async function tool(name, args = {}, key) {
  const r = await rpc("tools/call", { name, arguments: args }, key);
  const result = r.data.result;
  const text = result?.content?.[0]?.text ?? "";
  return { error: result?.isError, text, json: result && !result.isError ? JSON.parse(text) : null, raw: r.data };
}
// Smallest bytes that sniff as MP4.
const mp4 = () => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(64)]);
const put = (url, body) => fetch(url.replace(/^https?:\/\/[^/]+/, BASE), { method: "PUT", body });

section("transport");
{
  const none = await rpc("initialize", {}, null);
  check("no key -> 401 with WWW-Authenticate", () => {
    assert.strictEqual(none.status, 401);
    assert.match(none.headers.get("www-authenticate") ?? "", /^Bearer/);
  });
  const bad = await rpc("ping", {}, "up_bogus");
  check("bogus key -> 401", () => assert.strictEqual(bad.status, 401));
  const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
  check("initialize echoes a supported version", () => assert.strictEqual(init.data.result.protocolVersion, "2025-06-18"));
  const odd = await rpc("initialize", { protocolVersion: "1999-01-01" });
  check("unknown version gets one we support", () => assert.match(odd.data.result.protocolVersion, /^202[45]-/));
  const get = await req("GET", "/api/mcp", { key: ctx.apiKey });
  check("GET -> 405", () => assert.strictEqual(get.status, 405));
  const note = await fetch(`${BASE}/api/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${ctx.apiKey}` },
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
  });
  check("notification -> 202 with no body", () => assert.strictEqual(note.status, 202));
  const unknown = await rpc("nope/nope");
  check("unknown method -> -32601", () => assert.strictEqual(unknown.data.error.code, -32601));
}

section("tools");
{
  const list = await rpc("tools/list");
  const names = list.data.result.tools.map((t) => t.name);
  check("lists the posting tools", () => {
    for (const n of ["list_accounts", "create_upload", "upload_video", "get_post_status"]) assert.ok(names.includes(n), n);
  });
  const missing = await tool("no_such_tool");
  check("unknown tool -> protocol error", () => assert.strictEqual(missing.raw.error.code, -32602));
  const accounts = await tool("list_accounts");
  check("list_accounts shows the profile", () => assert.strictEqual(accounts.json.profiles[0].profile, "qaprofile"));
}

section("upload links");
let uploadId;
{
  const t = await tool("create_upload", { filename: "clip.mp4" });
  uploadId = t.json.upload_id;
  const early = await tool("upload_video", { platforms: ["youtube"], upload_id: uploadId, title: "x", draft: true });
  check("posting before the PUT is refused", () => assert.match(early.text, /Nothing has been uploaded/));
  const junk = await put(t.json.upload_url, "not a video at all, just text");
  check("non-media is refused", () => assert.strictEqual(junk.status, 400));
  const ok = await put(t.json.upload_url, mp4());
  check("PUT a video -> 200", () => assert.strictEqual(ok.status, 200));
  const again = await put(t.json.upload_url, mp4());
  check("a link can't overwrite its file", () => assert.strictEqual(again.status, 400));
  const forged = await put(t.json.upload_url.replace(/sig=.{4}/, "sig=AAAA"), mp4());
  check("forged signature -> 403", () => assert.strictEqual(forged.status, 403));
}

section("posting checks");
{
  const base = { platforms: ["youtube"], upload_id: uploadId, title: "Hello" };
  const notConnected = await tool("upload_video", base);
  check("unconnected channel is refused, not half-posted", () => assert.match(notConnected.text, /YouTube isn't connected/));
  const past = await tool("upload_video", { ...base, scheduled_date: "2020-01-01T00:00:00Z" });
  check("past date refused", () => assert.match(past.text, /in the future/));
  const naive = await tool("upload_video", { ...base, scheduled_date: "2035-01-01T09:00:00" });
  check("date without an offset refused", () => assert.match(naive.text, /UTC offset/));
  const privacy = await tool("upload_video", { ...base, draft: true, youtube_privacy: "secret" });
  check("unknown privacy refused", () => assert.match(privacy.text, /isn't a valid visibility/));
  const internal = await tool("upload_video", { platforms: ["youtube"], video_url: "http://127.0.0.1/x.mp4", title: "x", draft: true });
  check("private address refused", () => assert.match(internal.text, /private or reserved/));
  const stolen = await tool("upload_video", { ...base, draft: true }, other.apiKey);
  check("another account can't use the upload_id", () => assert.match(stolen.text, /isn't a valid upload_id/));
}

section("drafts");
{
  const args = { platforms: ["youtube", "instagram", "tiktok"], upload_id: uploadId, title: "My title", caption: "My caption", draft: true, idempotency_key: "k1" };
  const draft = await tool("upload_video", args);
  check("draft saved", () => assert.strictEqual(draft.json?.status, "draft"));
  const twice = await tool("upload_video", args);
  check("idempotency_key returns the same post", () => assert.strictEqual(twice.json.request_id, draft.json.request_id));
  const status = await tool("get_post_status", { request_id: draft.json.request_id });
  check("status lists every channel", () => assert.deepStrictEqual(Object.keys(status.json.results).sort(), ["instagram", "tiktok", "youtube"]));
  const peek = await tool("get_post_status", { request_id: draft.json.request_id }, other.apiKey);
  check("another account can't read it", () => assert.ok(peek.error));
  const cancel = await tool("cancel_scheduled_post", { request_id: draft.json.request_id });
  check("cancel only touches scheduled posts", () => assert.ok(cancel.error));
}

section("dashboard streaming upload");
{
  const send = (cookie, body) =>
    fetch(`${BASE}/api/internal/media/stream?name=clip.mp4`, { method: "POST", body, headers: cookie ? { cookie } : {} });
  const anon = await send(null, mp4());
  check("no session -> 401", () => assert.strictEqual(anon.status, 401));
  const ok = await send(ctx.cookie, mp4());
  const d = await ok.json();
  check("returns a stored video", () => assert.strictEqual(d.media?.mime, "video/mp4"));

  const form = new FormData();
  for (const [k, v] of Object.entries({
    profileId: ctx.profileId, type: "video", title: "T", description: "Cap", mode: "draft",
    platforms: '["tiktok"]', stagedMedia: JSON.stringify([d.media]), options: '{"tiktok":{"privacy":"SELF_ONLY"}}',
  })) form.set(k, v);
  const post = await req("POST", "/api/internal/posts", { form, cookie: ctx.cookie });
  check("posts with staged media", () => assert.strictEqual(post.data.success, true));
  const got = await req("GET", `/api/internal/posts?requestId=${post.data.requestId}`, { cookie: ctx.cookie });
  check("status readable by its owner", () => assert.strictEqual(got.data.post?.status, "draft"));
  const no = await req("GET", `/api/internal/posts?requestId=${post.data.requestId}`, { cookie: other.cookie });
  check("not by another account", () => assert.strictEqual(no.status, 404));

  // Nothing is connected on this throwaway profile, so publishing ends in a
  // clean per-network failure instead of a real post.
  const html = await (await fetch(`${BASE}/history`, { headers: { cookie: ctx.cookie } })).text();
  const postId = html.match(/postId\\?":\\?"([a-z0-9]+)/)?.[1];
  const publish = (cookie) => req("PATCH", "/api/internal/posts", { json: { postId, action: "publish-now" }, cookie });
  const foreign = await publish(other.cookie);
  check("another account can't publish the draft", () => assert.strictEqual(foreign.status, 404));
  const both = await Promise.all([publish(ctx.cookie), publish(ctx.cookie)]);
  check("a double click publishes a draft once", () => assert.deepStrictEqual(both.map((r) => r.status).sort(), [200, 409]));
}

await teardown(ctx);
await teardown(other);
process.exit(done("mcp.test.mjs"));
