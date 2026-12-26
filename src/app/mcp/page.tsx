import type { Metadata } from "next";
import Link from "next/link";
import { ChatMascot } from "@/components/ChatMascot";
import { CodeBlock } from "@/components/CodeBlock";
import { Footer } from "@/components/Footer";
import { McpConnect } from "@/components/McpConnect";
import { PublicHeader } from "@/components/PublicHeader";
import { PROMPTS } from "@/lib/mcp-prompts";
import { listTools } from "@/lib/mcp-tools";
import { ALL_SCOPES } from "@/lib/oauth";

export const metadata: Metadata = {
  title: "Connect LahLah Post to Claude, ChatGPT, n8n and Muse",
  description:
    "Let your AI app write the title, captions and hashtags, then post your video to YouTube, TikTok and Instagram Reels.",
  alternates: { canonical: "/mcp" },
};

const H2 = "text-balance text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl";
const EXAMPLE: Record<string, string> = {
  post_video: "~/Movies/launch.mp4",
  post_from_lahlah_video: "my open project",
  research_topic: "sourdough for beginners",
  study_channel: "@channelname",
  learn_from_results: "comments",
  plan_week: "the five files in ~/Movies/clips",
};

export default function McpPage() {
  const baseUrl = (process.env.PUBLIC_BASE_URL || "https://socialmediapost.tertiaryinfotech.com").replace(/\/$/, "");
  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-slate-950">
      <PublicHeader />
      <main className="flex-1">
        <section className="hero-sky">
          <div className="mx-auto max-w-7xl px-4 py-8 lg:py-10">
            <h1 className="max-w-3xl text-balance text-4xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-5xl">
              Post your videos from the AI app you already use
            </h1>
            <p className="mt-3 max-w-2xl text-lg text-slate-700 dark:text-slate-300">
              Connect LahLah Post once. Then ask for a title, captions and hashtags, and have the video posted to
              YouTube, TikTok and Instagram Reels.
            </p>
          </div>
        </section>

        <section className="mx-auto grid max-w-7xl gap-8 px-4 py-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
          <div className="min-w-0">
            <h2 className={`${H2} mb-4`}>Connect it</h2>
            <McpConnect baseUrl={baseUrl} />
          </div>
          <div>
            <h2 className={H2}>You stay in charge</h2>
            <ul className="mt-4 divide-y divide-brand-200 border-y border-brand-200 text-slate-700 dark:divide-white/10 dark:border-white/10 dark:text-slate-300">
              <li className="py-3">You sign in with your own account. The AI app never sees your password or your social logins.</li>
              <li className="py-3">Untick posting when you connect, and the app can look but never publish.</li>
              <li className="py-3">Disconnect any app under Connected Apps. It stops working straight away.</li>
            </ul>
          </div>
        </section>

        <section className="bg-brand-50 dark:bg-slate-900">
          <div className="mx-auto max-w-7xl px-4 py-8">
            <h2 className={H2}>Things to ask</h2>
            <div className="mt-4 grid gap-x-10 gap-y-6 md:grid-cols-2">
              {PROMPTS.map((p) => (
                <div key={p.name} className="min-w-0">
                  <h3 className="mb-2 font-semibold text-slate-900 dark:text-white">{p.title}</h3>
                  <CodeBlock title="Prompt" code={p.text(EXAMPLE[p.name])} wrap />
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-7xl gap-8 px-4 py-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
          <div>
            <h2 className={H2}>From LahLah Video to every channel</h2>
            <p className="mt-3 text-slate-700 dark:text-slate-300">
              LahLah Video has its own MCP server. Connect both to the same app, such as Claude Code or Codex, and it can
              export your edit and post it in one go.
            </p>
            <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-slate-700 dark:text-slate-300">
              <li>Open your project in LahLah Video.</li>
              <li>Ask your AI app to export it and post it with LahLah Post.</li>
              <li>Check the words it shows you, then say yes.</li>
            </ol>
          </div>
          <div>
            <h2 className={H2}>What it can do</h2>
            <dl className="mt-4 divide-y divide-brand-200 border-y border-brand-200 dark:divide-white/10 dark:border-white/10">
              {listTools(ALL_SCOPES).map((t) => (
                <div key={t.name} className="grid gap-x-6 py-2.5 sm:grid-cols-[210px_minmax(0,1fr)]">
                  <dt><code className="font-mono text-sm text-slate-900 dark:text-white">{t.name}</code></dt>
                  <dd className="text-slate-700 dark:text-slate-300">{t.title}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
              YouTube look-ups need a connected YouTube channel and show YouTube&apos;s own numbers.
            </p>
          </div>
        </section>

        <section className="bg-brand-950 text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-8">
            <p className="text-2xl font-bold">Connect a channel first, then your AI app.</p>
            <Link href="/login" className="btn-primary px-6 py-3">Start free</Link>
          </div>
        </section>
      </main>
      <Footer />
      <ChatMascot />
    </div>
  );
}
