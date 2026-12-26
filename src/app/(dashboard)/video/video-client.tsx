"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PlatformIcon } from "@/components/PlatformIcon";
import { SchedulePicker } from "@/components/SchedulePicker";
import { CONNECTABLE_PLATFORM_SET, graphemeLength, PLATFORM_MAP, platformsForType } from "@/lib/platforms";
import { PRIVACY_LABELS, YOUTUBE_PRIVACY } from "@/lib/publish-options";
import { composeCopy, PostStatus } from "@/lib/video-post";
import type { StoredFile } from "@/lib/upload";
import { EMPTY_TIKTOK, tiktokProblem, TikTokSettings, TikTokState } from "./tiktok-settings";

interface Profile {
  id: string;
  name: string;
  accounts: { platform: string; handle: string; status: string }[];
}

const MAIN = ["youtube", "instagram", "tiktok"];
const OTHERS = platformsForType("video").map((p) => p.id).filter((p) => CONNECTABLE_PLATFORM_SET.has(p) && !MAIN.includes(p));
const MAX_BYTES = 1024 * 1024 * 1024;

const WRITER = { open: false, topic: "", busy: false };

type Upload =
  | { state: "none" }
  | { state: "uploading"; percent: number }
  | { state: "done"; media: StoredFile }
  | { state: "error"; message: string };

const isTitled = (p: string) => PLATFORM_MAP[p].titleRole === "titled";

function clock(seconds: number) {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`;
}

const readyIn = (p?: Profile) => new Set(p?.accounts.filter((a) => a.status === "connected").map((a) => a.platform));

export function VideoClient({ profiles }: { profiles: Profile[] }) {
  // Open on a profile that can actually post.
  const [profileId, setProfileId] = useState(() => (profiles.find((p) => readyIn(p).size > 0) ?? profiles[0])?.id ?? "");
  const profile = profiles.find((p) => p.id === profileId);
  const ready = readyIn(profile);
  const [selected, setSelected] = useState<string[]>(() => MAIN.filter((p) => ready.has(p)));

  const [src, setSrc] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [meta, setMeta] = useState<{ seconds: number; width: number; height: number } | null>(null);
  const [upload, setUpload] = useState<Upload>({ state: "none" });
  const [dragging, setDragging] = useState(false);
  const xhr = useRef<XMLHttpRequest | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const [caption, setCaption] = useState("");
  const [title, setTitle] = useState("");
  // Captions written for one network each; they win over the shared caption.
  const [own, setOwn] = useState<Record<string, string>>({});
  const [titleIdeas, setTitleIdeas] = useState<string[]>([]);
  const [writer, setWriter] = useState<{ open: boolean; topic: string; busy: boolean; note?: string; error?: string }>(WRITER);
  const [ytPrivacy, setYtPrivacy] = useState<string>("public");
  const [tiktok, setTiktok] = useState<TikTokState>(EMPTY_TIKTOK);
  const [when, setWhen] = useState<"now" | "schedule" | "draft">("now");
  const [scheduledAt, setScheduledAt] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [post, setPost] = useState<PostStatus | null>(null);

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  useEffect(() => () => xhr.current?.abort(), []);

  // Follow a publishing post until every network has answered.
  const following = post?.status === "publishing" ? post.request_id : null;
  useEffect(() => {
    if (!following) return;
    const t = setInterval(async () => {
      const d = await fetch(`/api/internal/posts?requestId=${following}`).then((r) => r.json()).catch(() => null);
      if (d?.success) setPost(d.post);
    }, 2500);
    return () => clearInterval(t);
  }, [following]);

  function takeFile(file: File | undefined) {
    if (!file) return;
    xhr.current?.abort();
    setMeta(null);
    setError(null);
    if (!file.type.startsWith("video/") && !/\.(mp4|mov|webm|m4v)$/i.test(file.name)) {
      setSrc(null);
      setUpload({ state: "error", message: `"${file.name}" isn't a video. Use MP4, MOV or WebM.` });
      return;
    }
    if (file.size > MAX_BYTES) {
      setSrc(null);
      setUpload({ state: "error", message: "That video is over 1 GB. Export a smaller version and try again." });
      return;
    }
    setSrc(URL.createObjectURL(file));
    setFileName(file.name);
    setUpload({ state: "uploading", percent: 0 });

    // XHR, because fetch can't report upload progress.
    const x = new XMLHttpRequest();
    xhr.current = x;
    x.open("POST", `/api/internal/media/stream?name=${encodeURIComponent(file.name)}`);
    x.upload.onprogress = (e) => {
      if (e.lengthComputable) setUpload({ state: "uploading", percent: Math.floor((e.loaded / e.total) * 100) });
    };
    x.onload = () => {
      let d: { success?: boolean; media?: StoredFile; error?: string } = {};
      try { d = JSON.parse(x.responseText); } catch { /* a proxy error page */ }
      setUpload(
        d.success && d.media
          ? { state: "done", media: d.media }
          : { state: "error", message: d.error ?? `The upload failed (${x.status}). Choose the file again.` }
      );
    };
    x.onerror = () => setUpload({ state: "error", message: "The connection dropped. Choose the file again to retry." });
    x.send(file);
  }

  function clearFile() {
    xhr.current?.abort();
    setSrc(null);
    setMeta(null);
    setUpload({ state: "none" });
    if (input.current) input.current.value = "";
  }

  function changeProfile(id: string) {
    const next = readyIn(profiles.find((p) => p.id === id));
    setProfileId(id);
    setSelected(MAIN.filter((p) => next.has(p)));
    setTiktok(EMPTY_TIKTOK);
  }

  async function write() {
    const networks = selected.filter((p) => MAIN.includes(p));
    setWriter((w) => ({ ...w, busy: true, note: undefined, error: undefined }));
    const d = await fetch("/api/internal/copy", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ topic: writer.topic, networks }),
    }).then((r) => r.json()).catch(() => null);
    if (!d?.success) {
      setWriter((w) => ({ ...w, busy: false, error: d?.error ?? "Couldn't write it. Try again." }));
      return;
    }
    const copy = d.copy as Record<string, { title?: string; caption: string }>;
    setOwn(Object.fromEntries(Object.entries(copy).map(([p, c]) => [p, c.caption])));
    if (copy.youtube?.title) setTitle(copy.youtube.title);
    setTitleIdeas(d.title_options ?? []);
    // Channels without their own version still need words.
    if (!caption.trim()) setCaption((copy.instagram ?? copy.tiktok ?? copy.youtube)?.caption ?? "");
    setWriter((w) => ({ ...w, open: false, busy: false, note: d.note }));
  }

  const toggle = (p: string) => setSelected((s) => (s.includes(p) ? s.filter((x) => x !== p) : [...s, p]));

  const wantsTitle = selected.some(isTitled);
  const limit = (p: string) =>
    p === "tiktok" && tiktok.creator?.maxSeconds ? tiktok.creator.maxSeconds : PLATFORM_MAP[p].videoMaxSeconds;
  const tooLong = meta ? selected.filter((p) => meta.seconds > limit(p)) : [];
  const separate = selected.filter((p) => p in own);
  const sharing = selected.filter((p) => !(p in own));
  const wordless = separate.filter((p) => !isTitled(p) && !own[p].trim());
  // The network with the least room decides the counter.
  const tightest = sharing.reduce<string | null>((best, p) => {
    const room = (x: string) => (isTitled(x) || PLATFORM_MAP[x].titleRole === "caption" ? PLATFORM_MAP[x].bodyMax : PLATFORM_MAP[x].titleMax);
    return !best || room(p) < room(best) ? p : best;
  }, null);
  const room = tightest
    ? PLATFORM_MAP[tightest].titleRole === "merge" ? PLATFORM_MAP[tightest].titleMax : PLATFORM_MAP[tightest].bodyMax
    : 0;
  const used = graphemeLength(caption);

  // The first thing standing in the way, said next to the button.
  const blocker = !profile
    ? "Create a profile first"
    : upload.state === "none" || upload.state === "error"
      ? "Add a video"
      : selected.length === 0
        ? "Choose at least one channel"
        : wantsTitle && !title.trim() && !caption.trim() && !own.youtube?.trim()
          ? "Add a title for YouTube"
          : wordless.length
            ? `Write a caption for ${wordless.map((p) => PLATFORM_MAP[p].name).join(" and ")}`
          : sharing.length > 0 && !caption.trim() && !title.trim()
            ? "Write a caption"
            : tooLong.length
              ? `This video is too long for ${tooLong.map((p) => PLATFORM_MAP[p].name).join(" and ")}`
              : selected.includes("tiktok") && tiktokProblem(tiktok)
                ? tiktokProblem(tiktok)
                : when === "schedule" && !scheduledAt
                  ? "Pick a date and time"
                  : upload.state === "uploading"
                    ? `Uploading your video, ${upload.percent}%`
                    : null;

  async function submit() {
    if (blocker || upload.state !== "done") return;
    setSubmitting(true);
    setError(null);
    const copy = composeCopy(
      selected,
      title.trim(),
      caption.trim() || separate.map((p) => own[p].trim()).find(Boolean) || "",
      Object.fromEntries(separate.map((p) => [p, own[p].trim()]))
    );
    const form = new FormData();
    form.set("profileId", profileId);
    form.set("type", "video");
    form.set("title", copy.title);
    form.set("description", copy.description);
    form.set("overrides", JSON.stringify(copy.overrides));
    form.set("platforms", JSON.stringify(selected));
    form.set("stagedMedia", JSON.stringify([upload.media]));
    form.set("options", JSON.stringify({ youtube: { privacy: ytPrivacy }, tiktok: tiktok.options }));
    form.set("mode", when);
    form.set("background", "true");
    if (when === "schedule") form.set("scheduledAt", new Date(scheduledAt).toISOString());
    try {
      const d = await fetch("/api/internal/posts", { method: "POST", body: form }).then((r) => r.json());
      if (!d.success) throw new Error(d.error);
      setPost({
        request_id: d.requestId,
        status: d.status,
        title: copy.title,
        scheduled_date: d.scheduledAt ?? null,
        created_at: new Date().toISOString(),
        results: Object.fromEntries(selected.map((p) => [p, { status: d.status }])),
      });
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn't send the post. Try again.");
    }
    setSubmitting(false);
  }

  function another() {
    clearFile();
    setPost(null);
    setCaption("");
    setTitle("");
    setOwn({});
    setTitleIdeas([]);
    setWriter(WRITER);
    setWhen("now");
    setScheduledAt("");
    // Audience and disclosure must be chosen afresh for every TikTok video.
    setTiktok((s) => ({ ...EMPTY_TIKTOK, creator: s.creator }));
  }

  if (post) return <Result post={post} src={src} onAnother={another} />;

  const n = selected.length;
  const action =
    when === "draft" ? "Save draft" : when === "schedule" ? "Schedule video" : `Publish to ${n || "your"} channel${n === 1 ? "" : "s"}`;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Post a video</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-400">Add it once. It goes to every channel you choose.</p>
        </div>
        {profiles.length > 1 && (
          <div>
            <label className="label" htmlFor="profile">Profile</label>
            <select id="profile" className="input cursor-pointer" value={profileId} onChange={(e) => changeProfile(e.target.value)}>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        )}
      </div>

      {!profile ? (
        <div className="card mt-4 p-8">
          <p className="text-slate-700 dark:text-slate-300">A profile holds your social accounts. Create one to start posting.</p>
          <Link href="/users" className="btn-primary mt-4">Create a profile</Link>
        </div>
      ) : (
        <div className="mt-4 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-8">
            {/* Video */}
            <section aria-label="Video">
              <input
                ref={input}
                id="video-file"
                type="file"
                accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v"
                className="peer sr-only"
                onChange={(e) => takeFile(e.target.files?.[0])}
              />
              <label
                htmlFor="video-file"
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); takeFile(e.dataTransfer.files[0]); }}
                className={`relative flex cursor-pointer items-center gap-5 overflow-hidden rounded-2xl border-2 p-5 transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500 ${
                  dragging
                    ? "border-brand-500 bg-brand-50 dark:bg-brand-500/10"
                    : src
                      ? "border-slate-200 bg-white dark:border-white/10 dark:bg-white/5"
                      : "min-h-44 justify-center border-dashed border-slate-300 bg-white hover:border-brand-500 dark:border-white/20 dark:bg-white/5"
                }`}
              >
                <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition-transform duration-200 ${dragging ? "-translate-y-1 scale-110" : ""}`}>
                  {upload.state === "done" ? (
                    <svg className="anim-pop" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5L20 7" /></svg>
                  ) : (
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 16V4m0 0L7 9m5-5 5 5M4 20h16" /></svg>
                  )}
                </span>
                <span className="min-w-0">
                  <span className={`block text-lg font-semibold text-slate-900 dark:text-white ${src ? "truncate" : ""}`}>
                    {src ? fileName : dragging ? "Drop it here" : "Drop your video here, or choose a file"}
                  </span>
                  <span className="block text-sm text-slate-600 dark:text-slate-400" aria-live="polite">
                    {upload.state === "uploading"
                      ? `Uploading, ${upload.percent}%`
                      : upload.state === "done"
                        ? `Uploaded${meta ? `, ${clock(meta.seconds)} long` : ""}. Choose another file to replace it.`
                        : "MP4, MOV or WebM, up to 1 GB. Vertical 9:16 suits all three main channels."}
                  </span>
                </span>
                {upload.state === "uploading" && (
                  <span className="absolute inset-x-0 bottom-0 h-1.5 bg-slate-100 dark:bg-white/10">
                    <span className="block h-full bg-brand-500 transition-[width] duration-200" style={{ width: `${upload.percent}%` }} />
                  </span>
                )}
              </label>
              {upload.state === "error" && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">{upload.message}</p>}
            </section>

            {/* Channels */}
            <section aria-labelledby="channels">
              <h2 id="channels" className="text-lg font-semibold text-slate-900 dark:text-white">Where should it go?</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {MAIN.map((p) => {
                  const account = profile.accounts.find((a) => a.platform === p);
                  if (account?.status !== "connected") {
                    return (
                      <a
                        key={p}
                        href={`/api/auth/${p}?profileId=${profile.id}`}
                        className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-300 px-4 py-4 transition-colors hover:border-brand-500 hover:bg-white dark:border-white/20 dark:hover:bg-white/5"
                      >
                        <PlatformIcon platform={p} size={26} className="opacity-60" />
                        <span>
                          <span className="block font-semibold text-slate-900 dark:text-white">{PLATFORM_MAP[p].name}</span>
                          <span className="block text-sm font-medium text-brand-600 dark:text-brand-400">{account ? "Reconnect" : "Connect"}</span>
                        </span>
                      </a>
                    );
                  }
                  const on = selected.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(p)}
                      className={`relative flex cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-4 text-left transition duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
                        on
                          ? "border-brand-500 bg-white dark:bg-brand-500/10"
                          : "border-slate-200 bg-white/60 hover:border-slate-300 dark:border-white/10 dark:bg-white/5"
                      }`}
                    >
                      <PlatformIcon platform={p} size={26} />
                      <span className="min-w-0 pr-5">
                        <span className="block font-semibold text-slate-900 dark:text-white">{PLATFORM_MAP[p].name}</span>
                        <span className="block truncate text-sm text-slate-600 dark:text-slate-400">{account.handle}</span>
                      </span>
                      {on && (
                        <span className="anim-pop absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-white">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5L20 7" /></svg>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {OTHERS.filter((p) => ready.has(p)).map((p) => {
                  const on = selected.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(p)}
                      className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                        on
                          ? "border-brand-500 bg-brand-50 text-brand-900 dark:bg-brand-500/15 dark:text-brand-200"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
                      }`}
                    >
                      <PlatformIcon platform={p} size={15} /> {PLATFORM_MAP[p].name}
                    </button>
                  );
                })}
                <Link href="/users" className="px-1 text-sm font-medium text-brand-600 hover:underline dark:text-brand-400">Connect more channels</Link>
              </div>
              {tooLong.map((p) => (
                <p key={p} role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">
                  {PLATFORM_MAP[p].name} takes videos up to {clock(limit(p))}. Yours is {clock(meta!.seconds)}. Trim it or turn {PLATFORM_MAP[p].name} off.
                </p>
              ))}
            </section>

            {/* Words */}
            <section aria-labelledby="words" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="words" className="text-lg font-semibold text-slate-900 dark:text-white">What should it say?</h2>
                {!writer.open && selected.some((p) => MAIN.includes(p)) && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setWriter((w) => ({ ...w, open: true, topic: w.topic || [title, caption].filter(Boolean).join("\n") }))}
                  >
                    Write it for me
                  </button>
                )}
              </div>
              {writer.open && (
                <div className="anim-reveal rounded-2xl border border-brand-200 bg-brand-50 p-4 dark:border-white/10 dark:bg-white/5">
                  <label className="label" htmlFor="topic">What is the video about?</label>
                  <textarea
                    id="topic"
                    rows={3}
                    autoFocus
                    className="input text-base"
                    placeholder="A 40-second tip on keeping sourdough starter alive while you travel"
                    value={writer.topic}
                    onChange={(e) => setWriter((w) => ({ ...w, topic: e.target.value }))}
                  />
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    You get a title, captions, hashtags and emoji for each network. Read them before you post.
                  </p>
                  {writer.error && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">{writer.error}</p>}
                  <div className="mt-3 flex gap-2">
                    <button type="button" className="btn-primary" disabled={writer.busy || !writer.topic.trim()} onClick={write}>
                      {writer.busy ? "Writing…" : separate.length ? "Write and replace" : "Write"}
                    </button>
                    <button type="button" className="btn-secondary" disabled={writer.busy} onClick={() => setWriter((w) => ({ ...w, open: false, error: undefined }))}>Cancel</button>
                  </div>
                </div>
              )}
              {writer.note && <p role="status" className="text-sm text-slate-700 dark:text-slate-300">{writer.note}</p>}
              {separate.map((p) => {
                const max = PLATFORM_MAP[p].bodyMax;
                const length = graphemeLength(own[p]);
                return (
                  <div key={p}>
                    <div className="flex items-baseline justify-between">
                      <label className="label flex items-center gap-2" htmlFor={`own-${p}`}>
                        <PlatformIcon platform={p} size={15} /> {PLATFORM_MAP[p].name} {isTitled(p) ? "description" : "caption"}
                      </label>
                      <span className={`text-xs tabular-nums ${length > max ? "font-semibold text-red-700 dark:text-red-400" : "text-slate-600 dark:text-slate-400"}`}>
                        {length} of {max.toLocaleString()}
                      </span>
                    </div>
                    <textarea id={`own-${p}`} rows={5} className="input text-base" value={own[p]} onChange={(e) => setOwn((o) => ({ ...o, [p]: e.target.value }))} />
                  </div>
                );
              })}
              {separate.length > 0 && (
                <button type="button" className="cursor-pointer text-sm font-medium text-brand-600 hover:underline dark:text-brand-400" onClick={() => { setOwn({}); setTitleIdeas([]); }}>
                  Use one caption for every channel
                </button>
              )}
              {(sharing.length > 0 || selected.length === 0) && <div>
                <div className="flex items-baseline justify-between">
                  <label className="label" htmlFor="caption">{separate.length ? "Caption for your other channels" : "Caption and hashtags"}</label>
                  {tightest && (
                    <span className={`text-xs tabular-nums ${used > room ? "font-semibold text-red-700 dark:text-red-400" : "text-slate-600 dark:text-slate-400"}`}>
                      {used} of {room.toLocaleString()} for {PLATFORM_MAP[tightest].name}
                    </span>
                  )}
                </div>
                <textarea
                  id="caption"
                  rows={5}
                  className="input text-base"
                  placeholder="Tell people what they'll get from watching. #hashtags welcome"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                />
                {used > room && tightest && (
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{PLATFORM_MAP[tightest].name} will show a shortened version.</p>
                )}
              </div>}
              {wantsTitle && (
                <div className="anim-reveal grid gap-4 sm:grid-cols-[1fr_180px]">
                  <div>
                    <div className="flex items-baseline justify-between">
                      <label className="label" htmlFor="title">YouTube title</label>
                      <span className="text-xs tabular-nums text-slate-600 dark:text-slate-400">{graphemeLength(title)} of 100</span>
                    </div>
                    <input
                      id="title"
                      className="input"
                      maxLength={100}
                      placeholder="Leave empty to use the first line of your caption"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                    {titleIdeas.filter((t) => t !== title).length > 0 && (
                      <ul className="mt-2 space-y-1" aria-label="Other titles">
                        {titleIdeas.filter((t) => t !== title).map((t) => (
                          <li key={t}>
                            <button type="button" className="cursor-pointer text-left text-sm text-brand-600 hover:underline dark:text-brand-400" onClick={() => setTitle(t)}>{t}</button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {selected.includes("youtube") && (
                    <div>
                      <label className="label" htmlFor="yt-privacy">YouTube visibility</label>
                      <select id="yt-privacy" className="input cursor-pointer" value={ytPrivacy} onChange={(e) => setYtPrivacy(e.target.value)}>
                        {YOUTUBE_PRIVACY.map((p) => <option key={p} value={p}>{PRIVACY_LABELS[p]}</option>)}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </section>

            {selected.includes("tiktok") && (
              <section aria-labelledby="tiktok-settings" className="anim-reveal">
                <h2 id="tiktok-settings" className="mb-3 text-lg font-semibold text-slate-900 dark:text-white">TikTok settings</h2>
                <TikTokSettings key={profileId} profileId={profileId} value={tiktok} onChange={setTiktok} />
              </section>
            )}

            {/* When */}
            <section aria-labelledby="when">
              <h2 id="when" className="text-lg font-semibold text-slate-900 dark:text-white">When?</h2>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <div role="radiogroup" aria-labelledby="when" className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-white/5">
                  {([["now", "Now"], ["schedule", "Schedule"], ["draft", "Save as draft"]] as const).map(([v, label]) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={when === v}
                      onClick={() => setWhen(v)}
                      className={`cursor-pointer rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                        when === v ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950" : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {when === "schedule" && <div className="anim-reveal"><SchedulePicker value={scheduledAt} onChange={setScheduledAt} /></div>}
              </div>
            </section>

            {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
            <div className="flex flex-wrap items-center gap-4 border-t border-slate-200 pt-6 dark:border-white/10">
              <button type="button" className="btn-primary px-7 py-3 text-base" disabled={Boolean(blocker) || submitting} onClick={submit}>
                {submitting ? "Sending…" : action}
              </button>
              {blocker && <span className="text-sm text-slate-600 dark:text-slate-400">{blocker}</span>}
            </div>
          </div>

          <Preview
            src={src}
            platforms={selected.filter((p) => MAIN.includes(p))}
            title={title || (own.youtube ?? caption).split("\n")[0]}
            caption={caption}
            own={own}
            handles={Object.fromEntries(profile.accounts.map((a) => [a.platform, a.handle]))}
            onMeta={setMeta}
          />
        </div>
      )}
    </div>
  );
}

// ── Preview: the clip cropped the way each channel shows it ──────────────────

function Preview({
  src, platforms, title, caption: shared, own, handles, onMeta,
}: {
  src: string | null;
  platforms: string[];
  title: string;
  caption: string;
  own: Record<string, string>;
  handles: Record<string, string>;
  onMeta: (m: { seconds: number; width: number; height: number }) => void;
}) {
  const [pick, setPick] = useState("tiktok");
  const tab = platforms.includes(pick) ? pick : platforms[0] ?? "tiktok";
  const wide = tab === "youtube";
  const caption = own[tab] ?? shared;
  return (
    <aside className="lg:sticky lg:top-8" aria-label="Preview">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Preview</h2>
        <div className="flex gap-1">
          {platforms.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={tab === p}
              aria-label={`Preview on ${PLATFORM_MAP[p].name}`}
              onClick={() => setPick(p)}
              className={`cursor-pointer rounded-lg p-1.5 transition-colors ${tab === p ? "bg-white shadow-sm dark:bg-white/15" : "opacity-50 hover:opacity-100"}`}
            >
              <PlatformIcon platform={p} size={18} />
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 overflow-hidden rounded-3xl border border-slate-200 bg-white p-2 shadow-[0_24px_48px_-24px_rgba(20,50,120,0.35)] dark:border-white/10 dark:bg-slate-900">
        <div className={`relative overflow-hidden rounded-2xl bg-slate-900 transition-[aspect-ratio] duration-300 ${wide ? "aspect-video" : "aspect-[9/16]"}`}>
          {src ? (
            <video
              key={src}
              src={src}
              controls={wide}
              muted
              loop
              playsInline
              autoPlay
              className={`h-full w-full ${wide ? "object-contain" : "object-cover"}`}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (Number.isFinite(v.duration)) onMeta({ seconds: v.duration, width: v.videoWidth, height: v.videoHeight });
              }}
            />
          ) : (
            <p className="flex h-full items-center justify-center px-8 text-center text-sm text-slate-300">Your video plays here once you add it</p>
          )}
          {!wide && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-4 pt-12 text-white">
              <p className="text-sm font-semibold">{handles[tab] ?? "your account"}</p>
              <p className="mt-0.5 line-clamp-3 whitespace-pre-line text-[13px] leading-snug">{caption || "Your caption"}</p>
            </div>
          )}
        </div>
        {wide && (
          <div className="p-3">
            <p className="line-clamp-2 font-semibold leading-snug text-slate-900 dark:text-white">{title || "Your YouTube title"}</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{handles.youtube ?? "Your channel"}</p>
            <p className="mt-2 line-clamp-3 whitespace-pre-line text-xs text-slate-600 dark:text-slate-300">{caption}</p>
          </div>
        )}
      </div>
    </aside>
  );
}

// ── After sending ────────────────────────────────────────────────────────────

function Result({ post, src, onAnother }: { post: PostStatus; src: string | null; onAnother: () => void }) {
  const entries = Object.entries(post.results);
  const live = entries.filter(([, r]) => r.status === "published").length;
  const heading =
    post.status === "scheduled" ? "Scheduled"
    : post.status === "draft" ? "Draft saved"
    : post.status === "publishing" ? "Publishing your video"
    : post.status === "published" ? "Your video is posted"
    : post.status === "partial" ? `Posted to ${live} of ${entries.length} channels`
    : "Your video wasn't posted";
  const detail =
    post.status === "scheduled" && post.scheduled_date
      ? `It goes out on ${new Date(post.scheduled_date).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" })}.`
    : post.status === "draft" ? "Press Publish next to it in History when you're ready."
    : post.status === "publishing" ? "Each network takes a minute or two to process it. You can leave this page; posting carries on."
    : post.status === "published" ? "Open each link to check how it looks."
    : "See the reason beside each channel. You can retry the ones that failed from History.";

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white" aria-live="polite">{heading}</h1>
      <p className="mt-1 text-slate-600 dark:text-slate-400">{detail}</p>
      <div className="card mt-4 flex gap-5 p-5">
        {src && <video src={src} muted loop autoPlay playsInline className="hidden h-52 w-[117px] shrink-0 rounded-xl bg-slate-900 object-cover sm:block" />}
        <ul className="min-w-0 flex-1 divide-y divide-slate-100 dark:divide-white/10">
          {entries.map(([p, r]) => (
            <li key={p} className="flex items-start gap-3 py-3.5">
              <PlatformIcon platform={p} size={24} className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-900 dark:text-white">{PLATFORM_MAP[p]?.name ?? p}</p>
                {r.status === "publishing" || r.status === "pending" ? (
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                    <span className="anim-sweep block h-full w-2/5 rounded-full bg-brand-500" />
                  </span>
                ) : r.error ? (
                  <p className="break-words text-sm text-red-700 dark:text-red-400">{r.error}</p>
                ) : r.url ? (
                  <a href={r.url} target="_blank" rel="noopener" className="text-sm font-medium text-brand-600 underline dark:text-brand-400">Open on {PLATFORM_MAP[p]?.name}</a>
                ) : null}
              </div>
              {(r.status === "published" || r.status === "failed") && (
                <span className={`anim-pop shrink-0 text-sm font-semibold ${
                  r.status === "published" ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400"
                }`}>
                  {r.status === "published" ? "Posted" : "Failed"}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="btn-primary" onClick={onAnother}>Post another video</button>
        <Link href={post.status === "scheduled" ? "/calendar" : "/history"} className="btn-secondary">
          {post.status === "scheduled" ? "See calendar" : "See history"}
        </Link>
      </div>
    </div>
  );
}
