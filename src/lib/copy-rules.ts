// What makes a caption fit YouTube, TikTok and Instagram Reels: one list of
// rules, used to brief the AI, to check any copy, and to build the plain draft
// used when no AI key is set. Pure functions, no network.

import { extractHashtags, graphemeLength, truncateGraphemes } from "./platforms";

export const COPY_NETWORKS = ["youtube", "tiktok", "instagram"] as const;
export type CopyNetwork = (typeof COPY_NETWORKS)[number];

export const COPY_RULES: Record<CopyNetwork, string[]> = {
  youtube: [
    "Title: aim for 40 to 70 characters, never over 100. Put the words people search for first.",
    "Description: say what the viewer gets in the first two lines, because the rest is hidden behind \"more\".",
    "End the description with 3 specific hashtags. No < or > characters: YouTube rejects them.",
  ],
  tiktok: [
    "One short caption, ideally under 150 characters. The first words are the hook.",
    "Use the phrase people would search for, written naturally.",
    "End with 3 to 5 specific hashtags. Skip #fyp and #viral.",
  ],
  instagram: [
    "Make the first line work alone: about 125 characters show before \"more\".",
    "Then 1 to 3 short lines and one clear question or next step.",
    "End with 3 to 5 specific hashtags. Instagram allows 5 at most.",
  ],
};

export type NetworkCopy = { title?: string; caption: string };
export type CopySet = Partial<Record<CopyNetwork, NetworkCopy>>;
export type CopyIssue = { level: "fix" | "improve"; message: string };

const EMOJI = /\p{Extended_Pictographic}/gu;
const TITLE_SEEN = 70;
const REEL_FIRST_LINE = 125;

const firstLine = (s: string) => s.split("\n").find((l) => l.trim())?.trim() ?? "";
const countHashtags = (s: string) => extractHashtags(s).length;

/** Problems with one network's copy. "fix" would be cut or refused; "improve" is advice. */
export function checkCopy(network: CopyNetwork, copy: NetworkCopy): CopyIssue[] {
  const issues: CopyIssue[] = [];
  const fix = (message: string) => issues.push({ level: "fix", message });
  const improve = (message: string) => issues.push({ level: "improve", message });
  const caption = copy.caption.trim();
  const tags = countHashtags(caption);

  if (network === "youtube") {
    const title = copy.title?.trim() ?? "";
    const length = graphemeLength(title);
    if (!title) fix("YouTube needs a title.");
    else if (length > 100) fix(`The title is ${length} characters; YouTube allows 100.`);
    else if (length > TITLE_SEEN) improve(`The title is ${length} characters; many screens cut it at about ${TITLE_SEEN}.`);
    if (/[<>]/.test(title + caption)) fix("Remove < and >: YouTube rejects them.");
    const letters = title.replace(/[^\p{L}]/gu, "");
    if (letters.length > 10 && letters === letters.toUpperCase() && letters !== letters.toLowerCase()) {
      improve("The title is all capitals, which is harder to read.");
    }
    if (!caption) improve("Add a description so people and search know what the video covers.");
    if (graphemeLength(caption) > 5000) fix("The description is over YouTube's 5,000 characters.");
    if (tags > 60) fix("YouTube ignores every hashtag when there are more than 60.");
    else if (caption && tags === 0) improve("Add up to 3 specific hashtags.");
  } else {
    const name = network === "tiktok" ? "TikTok" : "Instagram";
    if (!caption) fix(`${name} needs a caption.`);
    if (graphemeLength(caption) > 2200) fix(`The caption is over ${name}'s 2,200 characters.`);
    if (network === "instagram") {
      if (tags > 5) fix(`${tags} hashtags; Instagram allows 5.`);
      if (graphemeLength(firstLine(caption)) > REEL_FIRST_LINE) {
        improve(`The first line is cut at about ${REEL_FIRST_LINE} characters. Shorten it.`);
      }
    } else if (tags > 5) {
      improve(`${tags} hashtags; 3 to 5 specific ones read better.`);
    }
    if (caption && tags === 0) improve("Add 3 to 5 specific hashtags.");
  }

  const emoji = `${copy.title ?? ""} ${caption}`.match(EMOJI)?.length ?? 0;
  if (emoji > 8) improve(`${emoji} emoji; a few are enough.`);
  return issues;
}

/** Keeps only the first `max` hashtags, wherever they are in the text. */
export function capHashtags(text: string, max: number): string {
  let seen = 0;
  return text
    .replace(/(^|\s)#[\p{L}\p{N}_]+/gu, (m) => (++seen > max ? "" : m))
    .replace(/[ \t]+$/gm, "")
    .trim();
}

/** Makes copy safe to post: within limits, and free of characters a network refuses. */
export function fitCopy(network: CopyNetwork, copy: NetworkCopy): NetworkCopy {
  if (network === "youtube") {
    const clean = (s: string) => s.replace(/[<>]/g, "").trim();
    return {
      title: truncateGraphemes(clean(copy.title ?? "").replace(/\s+/g, " "), 100),
      caption: truncateGraphemes(clean(copy.caption), 5000),
    };
  }
  return { caption: truncateGraphemes(capHashtags(copy.caption, 5), 2200) };
}

export interface CopyBrief {
  topic: string;
  details?: string;
  keywords?: string[];
  emoji?: boolean;
}

const STOP = new Set(
  "about after also and are because been before from have into just like more only over some than that the their them then there these they this those very what when where which while will with would your you how why for our out can".split(" ")
);

/** Hashtags from the user's own words; nothing generic is added. */
export function hashtagsFor(brief: CopyBrief, max: number): string[] {
  const phrases = (brief.keywords ?? []).map((k) => k.replace(/[^\p{L}\p{N}]/gu, ""));
  const words = `${brief.topic} ${brief.details ?? ""}`
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 3 && !STOP.has(w) && !/^\d+$/.test(w));
  return [...new Set([...phrases, ...words].filter(Boolean).map((w) => w.toLowerCase()))].slice(0, max).map((w) => `#${w}`);
}

/** A plain draft made only of what the user said. */
export function draftCopy(brief: CopyBrief): Required<CopySet> {
  const topic = brief.topic.trim();
  const details = brief.details?.trim() ?? "";
  const mark = brief.emoji === false ? "" : "🎬 ";
  const join = (...parts: string[]) => parts.filter(Boolean).join("\n\n");
  return {
    youtube: fitCopy("youtube", { title: topic, caption: join(details || topic, hashtagsFor(brief, 3).join(" ")) }),
    tiktok: fitCopy("tiktok", { caption: `${mark}${topic} ${hashtagsFor(brief, 4).join(" ")}`.trim() }),
    instagram: fitCopy("instagram", { caption: join(`${mark}${topic}`, details, hashtagsFor(brief, 5).join(" ")) }),
  };
}
