// The tools behind /api/mcp. Transport and auth live in the route; everything
// here runs already scoped to one account.
//
// Publishing runs after the response (see `background`): a video can take
// minutes to reach three networks, longer than MCP clients wait for a tool call.
// Agents get a request_id and poll get_post_status.

import { db } from "./db";
import { checkUploadQuota } from "./apikey";
import { createPost, publishPost } from "./publish";
import { REAL_PUBLISHERS } from "./publishers";
import { PLATFORM_MAP, PostType, CONNECTABLE_PLATFORM_SET } from "./platforms";
import { importRemoteMedia, MediaError, storedFileFor } from "./media-stream";
import { BlockedUrlError } from "./safe-fetch";
import { createUploadTicket, keyFromUploadId } from "./upload-ticket";
import { sanitizeOptionsMap, TIKTOK_PRIVACY, YOUTUBE_PRIVACY } from "./publish-options";
import { composeCopy, describePost } from "./video-post";
import type { StoredFile } from "./upload";

/** A problem the calling agent can fix; its message is shown to the agent. */
export class ToolError extends Error {}

export interface ToolContext {
  accountId: string;
  baseUrl: string;
  background: (task: () => Promise<unknown>) => void;
}

type Args = Record<string, unknown>;

interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: object;
  annotations: object;
  run: (args: Args, ctx: ToolContext) => Promise<unknown>;
}

// ── argument helpers ─────────────────────────────────────────────────────────

function str(args: Args, name: string): string {
  const v = args[name];
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") throw new ToolError(`"${name}" must be a string`);
  return v.trim();
}

function list(args: Args, name: string): string[] {
  const v = args[name];
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) {
    throw new ToolError(`"${name}" must be an array of strings`);
  }
  return [...new Set((v as string[]).map((s) => s.trim()).filter(Boolean))];
}

async function resolveProfile(accountId: string, name: string) {
  const profiles = await db.profile.findMany({
    where: { accountId },
    include: { socialAccounts: true },
    orderBy: { createdAt: "asc" },
  });
  if (profiles.length === 0) throw new ToolError("This account has no profile yet. Create one on the Users page.");
  if (!name && profiles.length === 1) return profiles[0];
  const match = profiles.find((p) => p.name === name);
  if (match) return match;
  const names = profiles.map((p) => p.name).join(", ");
  throw new ToolError(name ? `No profile called "${name}". Profiles: ${names}` : `Say which profile to post from. Profiles: ${names}`);
}

function parseSchedule(raw: string): Date | null {
  if (!raw) return null;
  // Without an offset the time would silently be read in the server's zone.
  if (!/T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/i.test(raw)) {
    throw new ToolError('"scheduled_date" needs a date, time and UTC offset, e.g. 2027-01-15T09:00:00+08:00');
  }
  const at = new Date(raw);
  if (isNaN(at.getTime())) throw new ToolError('"scheduled_date" is not a valid date');
  if (at.getTime() <= Date.now()) throw new ToolError('"scheduled_date" must be in the future');
  return at;
}

async function loadMedia(accountId: string, args: Args, kind: "video" | "image"): Promise<StoredFile[]> {
  const urls = kind === "video" ? [str(args, "video_url")].filter(Boolean) : list(args, "photo_urls");
  const ids = kind === "video" ? [str(args, "upload_id")].filter(Boolean) : list(args, "upload_ids");
  if (kind === "video" && urls.length + ids.length !== 1) {
    throw new ToolError('Give exactly one of "video_url" or "upload_id"');
  }
  if (urls.length + ids.length === 0) throw new ToolError('Give "photo_urls" or "upload_ids"');
  if (urls.length + ids.length > 35) throw new ToolError("At most 35 photos per post");

  const files: StoredFile[] = [];
  for (const id of ids) {
    const key = keyFromUploadId(accountId, id);
    if (!key) throw new ToolError(`"${id}" isn't a valid upload_id. Get one from create_upload.`);
    const file = await storedFileFor(key);
    if (!file) throw new ToolError("Nothing has been uploaded for that upload_id yet. PUT the file to upload_url first.");
    files.push(file);
  }
  for (const url of urls) files.push(await importRemoteMedia(url));
  for (const f of files) {
    if (!f.mime.startsWith(`${kind}/`)) throw new ToolError(`"${f.name}" is not ${kind === "video" ? "a video" : "an image"} file`);
  }
  return files;
}

async function submit(type: PostType, args: Args, ctx: ToolContext, loadFiles: () => Promise<StoredFile[]>) {
  const platforms = list(args, "platforms");
  if (platforms.length === 0) throw new ToolError('Give at least one platform in "platforms"');
  const profile = await resolveProfile(ctx.accountId, str(args, "profile"));
  const draft = args.draft === true;
  const scheduledAt = parseSchedule(str(args, "scheduled_date"));
  if (draft && scheduledAt) throw new ToolError('Use either "draft" or "scheduled_date", not both');

  const title = str(args, "title");
  const caption = str(args, "caption");
  if (!title && !caption) throw new ToolError('Give a "title", a "caption", or both');

  // Check everything before downloading media or publishing anywhere, so a typo
  // never results in a post that went to only some of the networks.
  for (const p of platforms) {
    const def = PLATFORM_MAP[p];
    if (!def) throw new ToolError(`Unknown platform "${p}"`);
    if (!def.supports.includes(type)) throw new ToolError(`${def.name} doesn't take ${type} posts`);
    if (!REAL_PUBLISHERS[p]) throw new ToolError(`${def.name} publishing isn't available yet`);
    const account = profile.socialAccounts.find((a) => a.platform === p);
    if (!draft && (!account || account.status !== "connected")) {
      const why = account ? "needs to be reconnected" : "isn't connected";
      throw new ToolError(`${def.name} ${why} on profile "${profile.name}". Fix it at ${ctx.baseUrl}/users`);
    }
  }

  const copy = composeCopy(platforms, title, caption);
  const perPlatform = args.platform_captions;
  if (perPlatform && typeof perPlatform === "object") {
    for (const [p, text] of Object.entries(perPlatform)) {
      if (!platforms.includes(p) || typeof text !== "string") continue;
      copy.overrides[`${p}_description`] = text;
      if (PLATFORM_MAP[p]?.titleRole !== "titled") copy.overrides[`${p}_title`] = "";
    }
  }

  let options;
  try {
    options = sanitizeOptionsMap(platforms, {
      youtube: { privacy: str(args, "youtube_privacy") },
      tiktok: { privacy: str(args, "tiktok_privacy") },
    });
  } catch (err) {
    throw new ToolError((err as Error).message);
  }

  const idem = str(args, "idempotency_key");
  // Scoped to the account: the column is unique across the whole instance.
  const idempotencyKey = idem ? `mcp:${ctx.accountId}:${idem}` : null;
  if (idempotencyKey) {
    const seen = await db.post.findUnique({ where: { idempotencyKey }, include: { targets: true } });
    if (seen) return { ...describePost(seen), note: "This idempotency_key was already used; nothing new was posted." };
  }

  const quota = await checkUploadQuota(ctx.accountId);
  if (quota) throw new ToolError((await quota.json()).error);

  const media = await loadFiles();
  const { post, deduped } = await createPost({
    profileId: profile.id,
    type,
    title: copy.title,
    description: copy.description,
    overrides: copy.overrides,
    firstComment: str(args, "first_comment"),
    platforms,
    media,
    options,
    scheduledAt,
    draft,
    source: "api",
    idempotencyKey,
  });
  if (!draft && !scheduledAt && !deduped) {
    ctx.background(() => publishPost(post.id));
  }
  const view = describePost(post);
  return {
    ...view,
    next: draft
      ? `Saved as a draft. Review it at ${ctx.baseUrl}/history`
      : scheduledAt
        ? "Scheduled. Use cancel_scheduled_post to stop it."
        : "Publishing now. Call get_post_status with this request_id every 10 to 15 seconds until status is published, partial or failed.",
  };
}

// ── schemas ──────────────────────────────────────────────────────────────────

const videoPlatforms = [...CONNECTABLE_PLATFORM_SET].filter((p) => PLATFORM_MAP[p].supports.includes("video"));
const photoPlatforms = [...CONNECTABLE_PLATFORM_SET].filter((p) => PLATFORM_MAP[p].supports.includes("photos"));
const textPlatforms = [...CONNECTABLE_PLATFORM_SET].filter((p) => PLATFORM_MAP[p].supports.includes("text"));

const platformsProp = (allowed: string[]) => ({
  type: "array",
  items: { type: "string", enum: allowed },
  minItems: 1,
  description: "Networks to post to. Call list_accounts to see which are connected.",
});

const common = {
  title: { type: "string", description: "Used as the video title on YouTube (100 characters) and the headline on blogs." },
  caption: { type: "string", description: "Post text, including hashtags. Becomes the description on YouTube." },
  platform_captions: {
    type: "object",
    additionalProperties: { type: "string" },
    description: 'Different caption for a specific network, e.g. {"instagram": "..."}. Others use caption.',
  },
  profile: { type: "string", description: "Profile name. Only needed when the account has more than one." },
  scheduled_date: { type: "string", description: "Publish later. ISO 8601 with an offset, e.g. 2027-01-15T09:00:00+08:00." },
  draft: { type: "boolean", description: "Save without publishing so a person can review it first." },
  first_comment: { type: "string", description: "Comment to add under the post where the network supports it." },
  idempotency_key: { type: "string", description: "Any unique string. Reusing it returns the first post instead of posting twice." },
};

const tiktokPrivacy = {
  type: "string",
  enum: [...TIKTOK_PRIVACY],
  description: "Who can watch on TikTok. Defaults to everyone when TikTok allows it, otherwise SELF_ONLY.",
};

const POSTS = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };
const READS = { readOnlyHint: true, openWorldHint: false };

export const TOOLS: Tool[] = [
  {
    name: "list_accounts",
    title: "List connected accounts",
    description: "Lists the profiles in this SocialPost account and the social accounts connected to each. Call this before posting.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: READS,
    run: async (_args, ctx) => {
      const profiles = await db.profile.findMany({
        where: { accountId: ctx.accountId },
        include: { socialAccounts: true },
        orderBy: { createdAt: "asc" },
      });
      return {
        profiles: profiles.map((p) => ({
          profile: p.name,
          accounts: p.socialAccounts.map((a) => ({ platform: a.platform, handle: a.handle, status: a.status })),
        })),
        connect_more_at: `${ctx.baseUrl}/users`,
      };
    },
  },
  {
    name: "create_upload",
    title: "Get an upload link for a local file",
    description:
      "For a video or image on the user's computer. Returns upload_url and upload_id: PUT the raw file to upload_url (the curl command is included), then pass upload_id to upload_video or post_photos. Up to 1 GB. The link works once, for one hour. If the file already has a public URL, skip this and use video_url.",
    inputSchema: {
      type: "object",
      properties: { filename: { type: "string", description: "Name with extension, e.g. launch.mp4" } },
      required: ["filename"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    run: async (args, ctx) => {
      const filename = str(args, "filename");
      if (!filename) throw new ToolError('Give a "filename"');
      const t = createUploadTicket(ctx.accountId, filename);
      const url = `${ctx.baseUrl}${t.path}`;
      return {
        upload_id: t.uploadId,
        upload_url: url,
        expires_at: t.expiresAt.toISOString(),
        curl: `curl --fail-with-body -T "/path/to/file" '${url}'`,
      };
    },
  },
  {
    name: "upload_video",
    title: "Post a video",
    description:
      "Posts one video to YouTube, Instagram, TikTok and other connected networks, now or at a scheduled time. This publishes publicly unless privacy, draft or scheduled_date says otherwise, so confirm the caption and networks with the user first. Returns a request_id straight away; use get_post_status for the links.",
    inputSchema: {
      type: "object",
      properties: {
        platforms: platformsProp(videoPlatforms),
        video_url: { type: "string", description: "Public https link to the video file itself, not a web page." },
        upload_id: { type: "string", description: "From create_upload, for a local file." },
        ...common,
        youtube_privacy: { type: "string", enum: [...YOUTUBE_PRIVACY], description: "Defaults to public." },
        tiktok_privacy: tiktokPrivacy,
      },
      required: ["platforms"],
      additionalProperties: false,
    },
    annotations: POSTS,
    run: (args, ctx) => submit("video", args, ctx, () => loadMedia(ctx.accountId, args, "video")),
  },
  {
    name: "post_photos",
    title: "Post photos",
    description: "Posts one or more photos (a carousel where supported). Same publishing behaviour as upload_video.",
    inputSchema: {
      type: "object",
      properties: {
        platforms: platformsProp(photoPlatforms),
        photo_urls: { type: "array", items: { type: "string" }, description: "Public https links to image files." },
        upload_ids: { type: "array", items: { type: "string" }, description: "From create_upload, for local files." },
        ...common,
        tiktok_privacy: tiktokPrivacy,
      },
      required: ["platforms"],
      additionalProperties: false,
    },
    annotations: POSTS,
    run: (args, ctx) => submit("photos", args, ctx, () => loadMedia(ctx.accountId, args, "image")),
  },
  {
    name: "post_text",
    title: "Post text",
    description: "Posts text only. YouTube, Instagram and TikTok need a video or photo, so they aren't available here.",
    inputSchema: {
      type: "object",
      properties: { platforms: platformsProp(textPlatforms), ...common },
      required: ["platforms"],
      additionalProperties: false,
    },
    annotations: POSTS,
    run: (args, ctx) => submit("text", args, ctx, async () => []),
  },
  {
    name: "get_post_status",
    title: "Check a post",
    description: "Status of a post on each network, with the live link or the reason it failed.",
    inputSchema: {
      type: "object",
      properties: { request_id: { type: "string" } },
      required: ["request_id"],
      additionalProperties: false,
    },
    annotations: READS,
    run: async (args, ctx) => {
      const post = await db.post.findFirst({
        where: { requestId: str(args, "request_id"), profile: { accountId: ctx.accountId } },
        include: { targets: true },
      });
      if (!post) throw new ToolError("No post with that request_id");
      return describePost(post);
    },
  },
  {
    name: "list_posts",
    title: "List recent posts",
    description: "Most recent posts first. Filter by status to see what is scheduled or failed.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["draft", "scheduled", "publishing", "published", "partial", "failed"] },
        limit: { type: "integer", minimum: 1, maximum: 50, description: "Default 10." },
      },
      additionalProperties: false,
    },
    annotations: READS,
    run: async (args, ctx) => {
      const status = str(args, "status");
      const posts = await db.post.findMany({
        where: { profile: { accountId: ctx.accountId }, ...(status ? { status } : {}) },
        include: { targets: true },
        orderBy: { createdAt: "desc" },
        take: Math.min(50, Math.max(1, Math.trunc(Number(args.limit)) || 10)),
      });
      return { posts: posts.map(describePost) };
    },
  },
  {
    name: "cancel_scheduled_post",
    title: "Cancel a scheduled post",
    description: "Deletes a post that is still scheduled. Posts already published can't be removed here.",
    inputSchema: {
      type: "object",
      properties: { request_id: { type: "string" } },
      required: ["request_id"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    run: async (args, ctx) => {
      // One conditional delete, so it can't race the scheduler picking it up.
      const { count } = await db.post.deleteMany({
        where: { requestId: str(args, "request_id"), status: "scheduled", profile: { accountId: ctx.accountId } },
      });
      if (count === 0) throw new ToolError("No scheduled post with that request_id. It may already have been published.");
      return { cancelled: true };
    },
  },
];

const BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

export const listTools = () =>
  TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations }));

/** Runs a tool. Null when there is no such tool. */
export async function callTool(name: string, args: Args, ctx: ToolContext) {
  const tool = BY_NAME.get(name);
  if (!tool) return null;
  try {
    const result = await tool.run(args, ctx);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], isError: false };
  } catch (err) {
    const known = err instanceof ToolError || err instanceof MediaError || err instanceof BlockedUrlError;
    if (!known) console.error(`[mcp] ${name} failed:`, err);
    const text = known ? (err as Error).message : "Something went wrong on the server. Try again.";
    return { content: [{ type: "text", text }], isError: true };
  }
}
