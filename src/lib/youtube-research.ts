// Read-only YouTube lookups for the MCP tools, through the account's own
// connected channel.
//
// YouTube's API policies bar apps from turning API data into new metrics, so
// this returns YouTube's own numbers and never a score or an estimate. The
// daily allowance is shared by everyone on this server (searches are the scarce
// part), hence the cache and the per-account cap.
// https://developers.google.com/youtube/terms/developer-policies

import { db } from "./db";
import { takeDaily } from "./daily-cap";
import { ensureFreshToken } from "./token-refresh";
import { ToolError } from "./tool-error";

const API = "https://www.googleapis.com/youtube/v3";
const CACHE_TTL = 6 * 60 * 60_000;
const SEARCHES_PER_DAY = 15;

export interface VideoRow {
  title: string;
  channel: string;
  url: string;
  published_at: string;
  duration: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
}

const cache = new Map<string, { at: number; value: unknown }>();
async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.value as T;
  const value = await load();
  if (cache.size >= 300) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), value });
  return value;
}

export async function youtubeToken(accountId: string, profile?: string): Promise<{ token: string; channelId: string | null }> {
  const accounts = await db.socialAccount.findMany({
    where: { platform: "youtube", profile: { accountId, ...(profile ? { name: profile } : {}) } },
    orderBy: { createdAt: "asc" },
  });
  const account = accounts.find((a) => a.status === "connected" && a.accessToken);
  if (!account) throw new ToolError("Connect a YouTube channel on the Users page first; YouTube lookups go through it.");
  const fresh = await ensureFreshToken(account);
  if (fresh.status !== "connected" || !fresh.accessToken) throw new ToolError("The YouTube channel needs to be reconnected on the Users page.");
  return { token: fresh.accessToken, channelId: fresh.externalUserId };
}

type Json = Record<string, unknown> & { items?: Record<string, never>[] };

async function get(token: string, path: string, params: Record<string, string>): Promise<Json> {
  const res = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20_000),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  const reason = data.error?.errors?.[0]?.reason;
  if (reason === "quotaExceeded" || reason === "rateLimitExceeded") {
    throw new ToolError("This server has used up YouTube's allowance for today. It resets at midnight Pacific time.");
  }
  if (res.status === 401) throw new ToolError("The YouTube channel needs to be reconnected on the Users page.");
  throw new ToolError(`YouTube said: ${String(data.error?.message ?? res.status).replace(/<[^>]+>/g, "")}`);
}

const count = (v: unknown) => (v === undefined ? null : Number(v));

/** PT1H2M3S → 1:02:03 */
export function readableDuration(iso: string): string {
  const m = iso?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return "";
  const [d, h, min, s] = m.slice(1).map((x) => Number(x ?? 0));
  const hours = d * 24 + h;
  const two = (n: number) => String(n).padStart(2, "0");
  return hours ? `${hours}:${two(min)}:${two(s)}` : `${min}:${two(s)}`;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped API JSON */
const row = (v: any): VideoRow => ({
  title: v.snippet?.title ?? "",
  channel: v.snippet?.channelTitle ?? "",
  url: `https://www.youtube.com/watch?v=${v.id}`,
  published_at: v.snippet?.publishedAt ?? "",
  duration: readableDuration(v.contentDetails?.duration ?? ""),
  views: count(v.statistics?.viewCount),
  likes: count(v.statistics?.likeCount),
  comments: count(v.statistics?.commentCount),
});

export async function videosById(token: string, ids: string[]): Promise<Map<string, VideoRow>> {
  const out = new Map<string, VideoRow>();
  for (let i = 0; i < ids.length; i += 50) {
    const data = await get(token, "videos", { part: "snippet,statistics,contentDetails", id: ids.slice(i, i + 50).join(","), maxResults: "50" });
    for (const v of (data.items ?? []) as any[]) out.set(v.id, row(v));
  }
  return out;
}

export interface SearchOptions {
  query: string;
  order: "relevance" | "viewCount" | "date";
  withinDays?: number;
  length?: "short" | "medium" | "long";
  region?: string;
  limit: number;
}

export async function searchVideos(accountId: string, profile: string, o: SearchOptions): Promise<VideoRow[]> {
  const { token } = await youtubeToken(accountId, profile);
  return cached(`search:${JSON.stringify(o)}`, async () => {
    if (!takeDaily("youtube-search", accountId, SEARCHES_PER_DAY)) {
      throw new ToolError(`You've used today's ${SEARCHES_PER_DAY} YouTube searches. youtube_channel_videos still works.`);
    }
    // To the hour, so the same question asked twice is the same request.
    const since = o.withinDays && new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000 - o.withinDays * 86_400_000).toISOString();
    const found = await get(token, "search", {
      part: "id",
      type: "video",
      q: o.query,
      order: o.order,
      maxResults: String(o.limit),
      ...(since ? { publishedAfter: since } : {}),
      ...(o.length ? { videoDuration: o.length } : {}),
      ...(o.region ? { regionCode: o.region } : {}),
    });
    const ids = ((found.items ?? []) as any[]).map((i) => i.id?.videoId).filter(Boolean);
    const videos = await videosById(token, ids);
    return ids.map((id) => videos.get(id)).filter((v): v is VideoRow => Boolean(v));
  });
}

export async function popularVideos(accountId: string, profile: string, region: string, limit: number): Promise<VideoRow[]> {
  const { token } = await youtubeToken(accountId, profile);
  return cached(`popular:${region}:${limit}`, async () => {
    const data = await get(token, "videos", {
      part: "snippet,statistics,contentDetails", chart: "mostPopular", regionCode: region, maxResults: String(limit),
    });
    return ((data.items ?? []) as any[]).map(row);
  });
}

export interface ChannelVideos {
  channel: string;
  url: string;
  subscribers: number | null;
  total_views: number | null;
  video_count: number | null;
  latest_videos: VideoRow[];
}

/** `channel` is a handle, channel ID or channel URL; empty means the user's own. */
export async function channelVideos(accountId: string, profile: string, channel: string, limit: number): Promise<ChannelVideos> {
  const { token, channelId } = await youtubeToken(accountId, profile);
  const name = channel.replace(/^https?:\/\/(www\.|m\.)?youtube\.com\//i, "").replace(/^channel\//, "").split(/[/?#]/)[0];
  const isId = /^UC[\w-]{22}$/.test(name);
  if (channel && !isId && !name.replace(/^@/, "")) throw new ToolError('Give a channel handle such as "@handle", or leave it out for your own channel');
  const which: Record<string, string> = !channel ? (channelId ? { id: channelId } : { mine: "true" }) : isId ? { id: name } : { forHandle: name };
  // "mine" depends on who is asking, so it must never be shared through the cache.
  const key = which.mine ? `channel:mine:${accountId}:${profile}:${limit}` : `channel:${JSON.stringify(which)}:${limit}`;
  return cached(key, async () => {
    const data = await get(token, "channels", { part: "snippet,statistics,contentDetails", ...which });
    const c = data.items?.[0] as any;
    if (!c) throw new ToolError("YouTube has no channel with that handle.");
    const uploads = c.contentDetails?.relatedPlaylists?.uploads;
    let ids: string[] = [];
    if (uploads && Number(c.statistics?.videoCount) > 0) {
      const list = await get(token, "playlistItems", { part: "contentDetails", playlistId: uploads, maxResults: String(limit) });
      ids = ((list.items ?? []) as any[]).map((i) => i.contentDetails?.videoId).filter(Boolean);
    }
    const videos = await videosById(token, ids);
    return {
      channel: c.snippet?.title ?? "",
      url: `https://www.youtube.com/channel/${c.id}`,
      subscribers: c.statistics?.hiddenSubscriberCount ? null : count(c.statistics?.subscriberCount),
      total_views: count(c.statistics?.viewCount),
      video_count: count(c.statistics?.videoCount),
      latest_videos: ids.map((id) => videos.get(id)).filter((v): v is VideoRow => Boolean(v)),
    };
  });
}
