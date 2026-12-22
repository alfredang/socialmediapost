// Per-platform publish options an author picks when posting: who can see it, and
// TikTok's interaction and disclosure settings. Stored as JSON on PostTarget so
// they survive scheduling. No server imports — the composer uses the types and
// labels too.

export interface PublishOptions {
  privacy?: string;
  // TikTok only. Undefined means "never asked" and leaves TikTok's default.
  allowComment?: boolean;
  allowDuet?: boolean;
  allowStitch?: boolean;
  brandOrganic?: boolean; // promotes the author's own business
  brandContent?: boolean; // paid partnership
}

export const YOUTUBE_PRIVACY = ["public", "unlisted", "private"] as const;

export const TIKTOK_PRIVACY = [
  "PUBLIC_TO_EVERYONE",
  "MUTUAL_FOLLOW_FRIENDS",
  "FOLLOWER_OF_CREATOR",
  "SELF_ONLY",
] as const;

export const PRIVACY_LABELS: Record<string, string> = {
  public: "Public",
  unlisted: "Unlisted",
  private: "Private",
  PUBLIC_TO_EVERYONE: "Everyone",
  MUTUAL_FOLLOW_FRIENDS: "Friends",
  FOLLOWER_OF_CREATOR: "Followers",
  SELF_ONLY: "Only me",
};

const FLAGS = ["allowComment", "allowDuet", "allowStitch", "brandOrganic", "brandContent"] as const;

// Reduces untrusted input to known fields. Throws on an unknown privacy level:
// silently dropping it would publish to a wider audience than was asked for.
export function sanitizeOptions(platform: string, raw: unknown): PublishOptions | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  const out: PublishOptions = {};
  const levels: readonly string[] =
    platform === "youtube" ? YOUTUBE_PRIVACY : platform === "tiktok" ? TIKTOK_PRIVACY : [];
  if (rec.privacy !== undefined && rec.privacy !== "") {
    if (!levels.includes(String(rec.privacy))) {
      throw new Error(`"${rec.privacy}" isn't a valid visibility for ${platform}`);
    }
    out.privacy = String(rec.privacy);
  }
  if (platform === "tiktok") {
    for (const f of FLAGS) if (typeof rec[f] === "boolean") out[f] = rec[f];
    if (out.brandContent && out.privacy === "SELF_ONLY") {
      throw new Error("TikTok paid-partnership videos can't be set to Only me");
    }
  }
  return Object.keys(out).length ? out : null;
}

export function sanitizeOptionsMap(platforms: string[], raw: unknown): Record<string, PublishOptions> {
  const out: Record<string, PublishOptions> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const p of platforms) {
    const o = sanitizeOptions(p, (raw as Record<string, unknown>)[p]);
    if (o) out[p] = o;
  }
  return out;
}

export function parseOptions(platform: string, json: string | null): PublishOptions {
  // Written by sanitizeOptions; re-checked so a bad row fails its own target.
  return json ? sanitizeOptions(platform, JSON.parse(json)) ?? {} : {};
}
