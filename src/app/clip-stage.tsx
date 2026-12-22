"use client";

// Landing hero: a working miniature of the product. One clip, dealt out to the
// networks that are switched on, each cropping it its own way. It plays once on
// load and again whenever the visitor presses Publish.

import { useEffect, useState } from "react";
import { PlatformIcon } from "@/components/PlatformIcon";

const CHANNELS = [
  { id: "youtube", name: "YouTube", from: { "--from-x": "60%", "--from-y": "70%", "--from-r": "-5deg" } },
  { id: "instagram", name: "Instagram", from: { "--from-x": "30%", "--from-y": "-45%", "--from-r": "4deg" } },
  { id: "tiktok", name: "TikTok", from: { "--from-x": "-60%", "--from-y": "-45%", "--from-r": "7deg" } },
] as const;

const WORDS = ["Build", "your", "first", "app"];

// The sample clip. "slice" crops it like object-fit: cover, so each frame shows
// what that network would really show.
function Clip({ still = false, wide = false }: { still?: boolean; wide?: boolean }) {
  return (
    <span className="absolute inset-0 block overflow-hidden bg-[#ffd23f]">
      <svg viewBox={wide ? "-95 116 370 208" : "0 0 180 320"} preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden>
        <circle cx="90" cy="150" r="96" fill="#ff8a5b" />
        <path d="M30 320c0-58 26-84 60-84s60 26 60 84Z" fill="#0b3b8c" />
        <path d="M78 214h24v30c0 8-24 8-24 0Z" fill="#9c5a3c" />
        <ellipse cx="90" cy="184" rx="32" ry="38" fill="#b86f4b" />
        <path d="M56 184c-6-46 16-58 36-58s40 14 32 58c-4-18-12-28-20-32-14 8-34 8-42 6-4 6-6 14-6 26Z" fill="#1d1a26" />
        <circle cx="78" cy="186" r="3" fill="#1d1a26" />
        <circle cx="102" cy="186" r="3" fill="#1d1a26" />
        <path d="M80 202c6 7 14 7 20 0" stroke="#1d1a26" strokeWidth="3" fill="none" strokeLinecap="round" />
        <rect x="40" y="262" width="100" height="58" rx="6" fill="#e8eef2" />
        <path d="M80 284l-10 9 10 9M100 284l10 9-10 9" stroke="#0b3b8c" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {!still && (
        <span className="absolute inset-x-0 bottom-[24%] flex justify-center px-1 text-[10px] sm:text-[11px] font-bold leading-5 text-slate-950">
          <span className="whitespace-nowrap rounded-md bg-white px-1.5">
            {WORDS.map((w, i) => (
              <span key={w} className="anim-word inline-block" style={{ animationDelay: `${i * 0.6}s` }}>{w}</span>
            ))}
          </span>
        </span>
      )}
    </span>
  );
}

function Posted({ delay }: { delay: number }) {
  return (
    <span
      className="anim-pop absolute -right-2 -top-2 z-10 flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-bold text-slate-950 shadow"
      style={{ animationDelay: `${delay}s` }}
    >
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5L20 7" /></svg>
      Posted
    </span>
  );
}

export function ClipStage() {
  const [on, setOn] = useState<Record<string, boolean>>({ youtube: true, instagram: true, tiktok: true });
  const [run, setRun] = useState(0); // 0 = waiting, then one per publish

  useEffect(() => {
    const t = setTimeout(() => setRun(1), 500);
    return () => clearTimeout(t);
  }, []);

  const active = CHANNELS.filter((c) => on[c.id]);
  const frame = (id: string) => {
    const order = active.findIndex((c) => c.id === id);
    return { show: run > 0 && order >= 0, delay: order * 0.16, posted: 0.75 + order * 0.3 };
  };
  const yt = frame("youtube");
  const ig = frame("instagram");
  const tt = frame("tiktok");
  const style = (i: number, delay: number) => ({ ...CHANNELS[i].from, animationDelay: `${delay}s` }) as React.CSSProperties;
  const slot = "rounded-2xl border-2 border-dashed border-emerald-900/15 dark:border-white/15";

  return (
    <div className="mx-auto w-full max-w-[520px]">
      <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] grid-rows-[auto_auto] gap-3 sm:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] sm:gap-4">
        {/* YouTube */}
        <div className={`${yt.show ? "" : slot} relative self-end`}>
          {yt.show ? (
            <figure key={run} className="anim-land relative rounded-2xl bg-white p-2 shadow-[0_18px_40px_-18px_rgba(4,60,45,0.45)] dark:bg-slate-800" style={style(0, yt.delay)}>
              <Posted delay={yt.posted} />
              <span className="relative block aspect-video overflow-hidden rounded-xl">
                <Clip wide />
                <span className="absolute inset-x-0 bottom-0 h-1 bg-black/25"><span className="anim-playhead block h-full bg-[#ff0000]" /></span>
              </span>
              <figcaption className="flex items-center gap-2 px-1 pb-1 pt-2">
                <PlatformIcon platform="youtube" size={20} />
                <span className="min-w-0 truncate text-[13px] font-semibold text-slate-900 dark:text-white">Build your first app in a day</span>
              </figcaption>
            </figure>
          ) : (
            <div className="aspect-[4/3]" />
          )}
        </div>

        {/* TikTok */}
        <div className={`${tt.show ? "" : slot} relative row-span-2`}>
          {tt.show ? (
            <figure key={run} className="anim-land relative h-full rounded-3xl bg-slate-950 p-1.5 shadow-[0_24px_48px_-18px_rgba(4,60,45,0.55)]" style={style(2, tt.delay)}>
              <Posted delay={tt.posted} />
              <span className="relative block h-full min-h-72 overflow-hidden rounded-[18px]">
                <Clip />
                <span className="absolute left-3 top-3 text-white drop-shadow"><PlatformIcon platform="tiktok" size={20} /></span>
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 pt-8 text-[11px] leading-tight text-white">
                  <strong className="block truncate">@tertiarycourses</strong><span className="hidden sm:inline">No experience needed </span>#coding
                </span>
              </span>
            </figure>
          ) : (
            <div className="h-full min-h-72" />
          )}
        </div>

        {/* Instagram */}
        <div className={`${ig.show ? "" : slot} relative ml-auto w-[78%]`}>
          {ig.show ? (
            <figure key={run} className="anim-land relative rounded-2xl bg-white p-2 shadow-[0_18px_40px_-18px_rgba(4,60,45,0.45)] dark:bg-slate-800" style={style(1, ig.delay)}>
              <Posted delay={ig.posted} />
              <figcaption className="flex items-center gap-2 px-1 pb-2">
                <PlatformIcon platform="instagram" size={18} />
                <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">tertiarycourses</span>
              </figcaption>
              <span className="relative block aspect-[4/5] overflow-hidden rounded-xl"><Clip /></span>
            </figure>
          ) : (
            <div className="aspect-[4/5]" />
          )}
        </div>
      </div>

      {/* Controls: the same choice the real composer asks for */}
      <div className="mt-6 flex items-center gap-3 rounded-2xl bg-white p-2.5 shadow-[0_18px_40px_-22px_rgba(4,60,45,0.5)] dark:bg-slate-800">
        <span className="relative hidden h-12 w-9 shrink-0 overflow-hidden rounded-lg sm:block"><Clip still /></span>
        <div className="flex flex-1 gap-1.5">
          {CHANNELS.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={on[c.id]}
              aria-label={c.name}
              onClick={() => setOn((s) => ({ ...s, [c.id]: !s[c.id] }))}
              className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border-2 transition duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${
                on[c.id] ? "border-emerald-500" : "border-slate-200 opacity-50 dark:border-white/15"
              }`}
            >
              <PlatformIcon platform={c.id} size={19} />
            </button>
          ))}
        </div>
        <button type="button" className="btn-primary h-10" disabled={active.length === 0} onClick={() => setRun((r) => r + 1)}>
          Try publishing
        </button>
      </div>
    </div>
  );
}
