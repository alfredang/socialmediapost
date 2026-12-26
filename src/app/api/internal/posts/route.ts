import { after, NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/internal-auth";
import { saveUploadedFile, sanitizeStoredMedia, StoredFile } from "@/lib/upload";
import { createPost, publishPost, retryFailedTargets, PlatformContent } from "@/lib/publish";
import { nextAvailableSlot } from "@/lib/queue";
import { PostType, PLATFORM_MAP } from "@/lib/platforms";
import { PublishOptions, sanitizeOptionsMap } from "@/lib/publish-options";
import { describePost } from "@/lib/video-post";

const POST_TYPES = new Set(["text", "photos", "video"]);

// GET ?requestId= — per-platform progress, polled by the Video page.
// Without it, the 30 most recent posts.
export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  if (!req.nextUrl.searchParams.has("requestId")) {
    const posts = await db.post.findMany({
      where: { profile: { accountId: auth } },
      include: { targets: true },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return NextResponse.json({ success: true, posts: posts.map(describePost) });
  }
  const post = await db.post.findFirst({
    where: { requestId: req.nextUrl.searchParams.get("requestId") ?? "", profile: { accountId: auth } },
    include: { targets: true },
  });
  if (!post) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
  return NextResponse.json({ success: true, post: describePost(post) });
}

// POST — create a post from the dashboard Upload and Video pages (multipart)
export async function POST(req: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const form = await req.formData();
  const profileId = String(form.get("profileId") ?? "");
  const profile = await db.profile.findFirst({ where: { id: profileId, accountId: auth } });
  if (!profile) return NextResponse.json({ success: false, error: "Profile not found" }, { status: 404 });

  const type = String(form.get("type") ?? "text") as PostType;
  const platforms = JSON.parse(String(form.get("platforms") ?? "[]")) as string[];
  if (platforms.length === 0) {
    return NextResponse.json({ success: false, error: "Select at least one platform" }, { status: 400 });
  }
  const overrides = JSON.parse(String(form.get("overrides") ?? "{}"));
  const mode = String(form.get("mode") ?? "now"); // now|schedule|queue|draft

  const media: StoredFile[] = [];
  for (const item of form.getAll("media")) {
    if (item instanceof File && item.size > 0) media.push(await saveUploadedFile(item));
  }
  // Files already streamed to /api/internal/media/stream, and per-platform
  // visibility settings.
  let options: Record<string, PublishOptions> = {};
  try {
    media.push(...sanitizeStoredMedia(JSON.parse(String(form.get("stagedMedia") ?? "[]"))));
    options = sanitizeOptionsMap(platforms, JSON.parse(String(form.get("options") ?? "{}")));
  } catch (err) {
    const error = err instanceof SyntaxError || !(err instanceof Error) ? "Invalid post settings" : err.message;
    return NextResponse.json({ success: false, error }, { status: 400 });
  }
  // Media URLs mode
  const mediaUrls = JSON.parse(String(form.get("mediaUrls") ?? "[]")) as string[];
  for (const url of mediaUrls) {
    media.push({ path: "", name: url, size: 0, mime: "url" });
  }
  // Per-platform content overrides: { platform: { type, media: StoredFile[] } }.
  // Media here is already-staged StoredFile refs (via /api/internal/media) or URL
  // stubs — sanitized the same way as the base media.
  const perPlatform: Record<string, PlatformContent> = {};
  let rawPerPlatform: Record<string, { type?: string; media?: unknown }> = {};
  try {
    rawPerPlatform = JSON.parse(String(form.get("perPlatform") ?? "{}"));
  } catch {
    return NextResponse.json({ success: false, error: "Invalid perPlatform payload" }, { status: 400 });
  }
  for (const [platform, pc] of Object.entries(rawPerPlatform)) {
    if (!platforms.includes(platform)) continue;
    const t = (POST_TYPES.has(String(pc.type)) ? String(pc.type) : type) as PostType;
    const m = sanitizeStoredMedia(pc.media);
    const def = PLATFORM_MAP[platform];
    if (!def?.supports.includes(t)) {
      return NextResponse.json(
        { success: false, error: `${def?.name ?? platform} can't publish ${t} posts` },
        { status: 400 }
      );
    }
    if (t !== "text" && m.length === 0) {
      return NextResponse.json(
        { success: false, error: `${def.name} is a ${t} post but has no media` },
        { status: 400 }
      );
    }
    perPlatform[platform] = { type: t, media: m };
  }

  // Validate base content for any platform WITHOUT an override.
  for (const platform of platforms) {
    if (perPlatform[platform]) continue;
    const def = PLATFORM_MAP[platform];
    if (def && !def.supports.includes(type)) {
      return NextResponse.json(
        { success: false, error: `${def.name} can't publish ${type} posts — give it its own content` },
        { status: 400 }
      );
    }
    if (type !== "text" && media.length === 0) {
      return NextResponse.json(
        { success: false, error: `A ${type} post needs at least one media file` },
        { status: 400 }
      );
    }
  }

  let scheduledAt: Date | null = null;
  if (mode === "schedule") {
    scheduledAt = new Date(String(form.get("scheduledAt")));
    if (isNaN(scheduledAt.getTime())) {
      return NextResponse.json({ success: false, error: "Invalid schedule date" }, { status: 400 });
    }
    if (scheduledAt.getTime() <= Date.now()) {
      return NextResponse.json(
        { success: false, error: "Scheduled time must be in the future" },
        { status: 400 }
      );
    }
  } else if (mode === "queue") {
    scheduledAt = await nextAvailableSlot(profile.id);
  }

  const { post } = await createPost({
    profileId: profile.id,
    type,
    title: String(form.get("title") ?? ""),
    description: String(form.get("description") ?? ""),
    firstComment: String(form.get("firstComment") ?? ""),
    overrides,
    platforms,
    media,
    perPlatform,
    options,
    scheduledAt,
    source: "manual",
    draft: mode === "draft",
  });

  // background=true returns at once and leaves the caller to poll GET, instead
  // of holding a request open for minutes while every network processes a video.
  if (mode === "now" && form.get("background") === "true") {
    after(() => publishPost(post.id).catch((err) => console.error("[posts] background publish failed:", err)));
    return NextResponse.json({ success: true, requestId: post.requestId, status: "publishing" });
  }
  if (mode === "now") {
    const result = await publishPost(post.id);
    return NextResponse.json({ success: true, requestId: post.requestId, ...result });
  }
  return NextResponse.json({
    success: true,
    requestId: post.requestId,
    status: post.status,
    scheduledAt: scheduledAt?.toISOString() ?? null,
  });
}

// The dashboard names a post by id; the phone apps only know its request id.
const ownPost = (accountId: string, id: unknown, requestId: unknown) =>
  db.post.findFirst({
    where: {
      profile: { accountId },
      ...(typeof requestId === "string" && requestId ? { requestId } : { id: typeof id === "string" ? id : "" }),
    },
  });

// PATCH — { postId | requestId, action: "retry" | "publish-now", background? }
export async function PATCH(req: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const body = await req.json().catch(() => ({}));
  const post = await ownPost(auth, body.postId, body.requestId);
  if (!post) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });

  if (body.action === "retry" && body.background === true) {
    // Claimed first, so two taps can't send it twice.
    const claimed = await db.post.updateMany({
      where: { id: post.id, status: { in: ["failed", "partial"] } },
      data: { status: "publishing" },
    });
    if (claimed.count === 0) {
      return NextResponse.json({ success: false, error: "There is nothing to retry on this post" }, { status: 409 });
    }
    after(() => retryFailedTargets(post.id).catch((err) => console.error("[posts] retry failed:", err)));
    return NextResponse.json({ success: true, requestId: post.requestId, status: "publishing" });
  }
  if (body.action === "retry") {
    const result = await retryFailedTargets(post.id);
    return NextResponse.json({ success: true, ...result });
  }
  if (body.action === "publish-now") {
    // Claim it first, so a double click or the scheduler can't post it twice.
    const claimed = await db.post.updateMany({
      where: { id: post.id, status: { in: ["draft", "scheduled"] } },
      data: { status: "publishing" },
    });
    if (claimed.count === 0) {
      return NextResponse.json({ success: false, error: "This post is already publishing or published" }, { status: 409 });
    }
    after(() => publishPost(post.id).catch((err) => console.error("[posts] draft publish failed:", err)));
    return NextResponse.json({ success: true, requestId: post.requestId, status: "publishing" });
  }
  return NextResponse.json({ success: false, error: "Unknown action" }, { status: 400 });
}

// DELETE ?id= or ?requestId= — delete a post
export async function DELETE(req: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const q = req.nextUrl.searchParams;
  const post = await ownPost(auth, q.get("id"), q.get("requestId"));
  if (!post) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
  await db.post.delete({ where: { id: post.id } });
  return NextResponse.json({ success: true });
}
