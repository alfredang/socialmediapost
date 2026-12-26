// Turns "one caption, one YouTube title" into the per-platform fields createPost
// expects. Titled networks (YouTube, WordPress…) use the title; everywhere else
// the caption stands alone, so the title isn't repeated above it.

import { PLATFORM_MAP } from "./platforms";

export function composeCopy(
  platforms: string[],
  title: string,
  caption: string,
  perPlatform: Record<string, unknown> = {}
): { title: string; description: string; overrides: Record<string, string> } {
  const overrides: Record<string, string> = {};
  if (caption) {
    for (const p of platforms) {
      if (PLATFORM_MAP[p]?.titleRole !== "titled") overrides[`${p}_title`] = "";
    }
  }
  for (const [p, text] of Object.entries(perPlatform)) {
    if (!platforms.includes(p) || typeof text !== "string") continue;
    overrides[`${p}_description`] = text;
    if (PLATFORM_MAP[p]?.titleRole !== "titled") overrides[`${p}_title`] = "";
  }
  const firstLine = caption.split("\n").find((l) => l.trim())?.trim() ?? "";
  return { title: title || firstLine, description: caption, overrides };
}

export interface PostStatus {
  request_id: string;
  status: string;
  title: string;
  scheduled_date: string | null;
  created_at: string;
  results: Record<string, { status: string; url?: string; error?: string }>;
}

export function describePost(post: {
  requestId: string;
  status: string;
  title: string;
  description: string;
  scheduledAt: Date | null;
  createdAt: Date;
  targets: { platform: string; status: string; externalUrl: string | null; error: string | null }[];
}): PostStatus {
  return {
    request_id: post.requestId,
    status: post.status,
    title: post.title || post.description.slice(0, 80),
    scheduled_date: post.scheduledAt?.toISOString() ?? null,
    created_at: post.createdAt.toISOString(),
    results: Object.fromEntries(
      post.targets.map((t) => [
        t.platform,
        {
          // Targets stay "pending" while the post works through them in order.
          status: t.status === "pending" && post.status === "publishing" ? "publishing" : t.status,
          ...(t.externalUrl ? { url: t.externalUrl } : {}),
          ...(t.error ? { error: t.error } : {}),
        },
      ])
    ),
  };
}
