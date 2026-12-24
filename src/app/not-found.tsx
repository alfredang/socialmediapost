import Link from "next/link";
import { ChatMascot } from "@/components/ChatMascot";
import { Footer } from "@/components/Footer";
import { Mascot } from "@/components/Mascot";
import { PublicHeader } from "@/components/PublicHeader";

export const metadata = { title: "Page not found", robots: { index: false, follow: true } };

const WAYS = [
  { href: "/video", title: "Post a video", body: "To YouTube, Instagram, TikTok and more" },
  { href: "/#agents", title: "Connect Claude or Codex", body: "Copy one command and ask it to post" },
  { href: "/#pricing", title: "See the plans", body: "Free to start, no card needed" },
];

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader />
      <main className="hero-sky flex flex-1 items-center">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-8 px-4 py-8 md:grid-cols-[260px_minmax(0,1fr)]">
          <div className="posty mx-auto"><Mascot className="h-52 w-auto md:h-72" /></div>
          <div>
            <h1 className="text-4xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-5xl">This page flew off</h1>
            <p className="mt-3 text-lg text-slate-700 dark:text-slate-300">The address is wrong or the page has moved. Try one of these.</p>
            <ul className="mt-5 divide-y divide-brand-200 border-y border-brand-200 dark:divide-white/10 dark:border-white/10">
              {WAYS.map((w) => (
                <li key={w.href}>
                  <Link href={w.href} className="group flex flex-wrap items-baseline justify-between gap-x-6 py-3 transition hover:translate-x-1">
                    <span className="text-lg font-bold text-slate-950 group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-400">{w.title}</span>
                    <span className="text-slate-700 dark:text-slate-300">{w.body}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </main>
      <Footer />
      <ChatMascot />
    </div>
  );
}
