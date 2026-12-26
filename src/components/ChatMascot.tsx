"use client";

import { useEffect, useRef, useState } from "react";
import { Mascot } from "@/components/Mascot";
import { whatsappLink } from "@/lib/contact";

const TOPICS = [
  { label: "Post my first video", text: "Hi, I'd like help posting my first video with LahLah Post." },
  { label: "Connect YouTube, Instagram or TikTok", text: "Hi, I'd like help connecting my channels to LahLah Post." },
  { label: "Post from Claude or Codex", text: "Hi, I'd like help connecting LahLah Post to Claude or Codex." },
  { label: "Choose a plan", text: "Hi, which LahLah Post plan suits me?" },
];

const NUDGES = [
  { say: "Your first 10 posts each month are free. Want a hand getting started?", text: TOPICS[0].text },
  { say: "I can help you connect YouTube, Instagram and TikTok.", text: TOPICS[1].text },
  { say: "Did you know Claude and Codex can post your videos for you?", text: TOPICS[2].text },
];

const MUTE = "sp-chat-muted";
const MAX_NUDGES = 6;

export function ChatMascot() {
  const [open, setOpen] = useState(false);
  const [nudge, setNudge] = useState<number | null>(null);
  const shown = useRef(0);

  // First hello after 5 seconds, then every 20. Quiet while the panel is open,
  // and for the rest of the visit once dismissed.
  useEffect(() => {
    if (open || sessionStorage.getItem(MUTE)) return;
    let hide: ReturnType<typeof setTimeout>;
    const show = () => {
      if (shown.current >= MAX_NUDGES || sessionStorage.getItem(MUTE)) return;
      setNudge(shown.current++ % NUDGES.length);
      hide = setTimeout(() => setNudge(null), 9000);
    };
    const first = setTimeout(show, 5000);
    const every = setInterval(show, 20000);
    return () => { clearTimeout(first); clearInterval(every); clearTimeout(hide); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  function mute() {
    sessionStorage.setItem(MUTE, "1");
    setNudge(null);
  }

  const box = "pointer-events-auto rounded-2xl border border-brand-200 bg-white shadow-[0_18px_40px_-16px_rgba(20,50,120,0.45)] dark:border-white/15 dark:bg-slate-900";

  return (
    <div className="pointer-events-none fixed bottom-3 right-3 z-40 flex flex-col items-end gap-2 sm:bottom-4 sm:right-4">
      {open ? (
        <div className={`${box} anim-reveal w-[min(300px,calc(100vw-24px))] p-4`} role="dialog" aria-label="Chat with us on WhatsApp">
          <div className="flex items-start justify-between gap-3">
            <p className="font-bold text-slate-900 dark:text-white">What can I help with?</p>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="-m-2 cursor-pointer p-2 text-slate-600 hover:text-brand-600 dark:text-slate-300">
              <Cross />
            </button>
          </div>
          <ul className="mt-2 divide-y divide-slate-200 dark:divide-white/10">
            {TOPICS.map((t) => (
              <li key={t.label}>
                <a href={whatsappLink(t.text)} target="_blank" rel="noopener noreferrer" className="block py-2.5 text-sm font-medium text-slate-800 transition hover:translate-x-1 hover:text-brand-600 dark:text-slate-200 dark:hover:text-brand-400">
                  {t.label}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">Each one opens WhatsApp with the message ready to send.</p>
        </div>
      ) : nudge !== null ? (
        <div className={`${box} anim-reveal flex w-[min(260px,calc(100vw-24px))] items-start`}>
          <a href={whatsappLink(NUDGES[nudge].text)} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 py-3 pl-4 text-sm font-medium text-slate-800 dark:text-slate-100">
            {NUDGES[nudge].say}
          </a>
          <button type="button" onClick={mute} aria-label="Dismiss messages" className="cursor-pointer p-3 text-slate-600 hover:text-brand-600 dark:text-slate-300">
            <Cross />
          </button>
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => { setNudge(null); setOpen((o) => !o); }}
        aria-expanded={open}
        aria-label="Chat with us on WhatsApp"
        className="posty pointer-events-auto relative cursor-pointer rounded-3xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
      >
        <Mascot className="h-[92px] w-auto sm:h-[112px]" />
        <span className="absolute -right-0.5 top-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#25d366] dark:border-slate-900">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
            <path d="M12 3c5.2 0 9 3.3 9 7.7s-3.8 7.7-9 7.7c-.9 0-1.8-.1-2.6-.3L5 20.500l.9-3.700C4.1 15.4 3 13.2 3 10.7 3 6.3 6.8 3 12 3Z" fill="#fff" />
            <circle cx="9" cy="9.5" r="1.3" fill="#128c4b" /><circle cx="15" cy="9.5" r="1.3" fill="#128c4b" />
            <path d="M8.5 12.500c2 2.2 5 2.2 7 0" stroke="#128c4b" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          </svg>
        </span>
      </button>
    </div>
  );
}

function Cross() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden><path d="M5 5l14 14M19 5 5 19" /></svg>;
}
