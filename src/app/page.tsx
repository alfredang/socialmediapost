import Link from "next/link";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Footer } from "@/components/Footer";
import { McpConnect } from "@/components/McpConnect";
import { PlatformIcon } from "@/components/PlatformIcon";
import { CONNECTABLE_PLATFORM_SET, PLATFORMS } from "@/lib/platforms";
import { PLANS } from "@/lib/plans";
import { getSessionAccountId } from "@/lib/session";
import { ClipStage } from "./clip-stage";
import { CurlTabs } from "./landing-curl-tabs";

const NETWORKS = PLATFORMS.filter((p) => CONNECTABLE_PLATFORM_SET.has(p.id));

export const metadata = {
  title: "SocialPost: post one video to YouTube, Instagram and TikTok",
  description:
    "Add a video once and publish it to YouTube, Instagram, TikTok and more. Schedule it, post from Claude or Codex, or use one API call.",
};

const PER_CHANNEL = [
  {
    id: "youtube",
    name: "YouTube",
    does: "Gets its own title, up to 100 characters. Your caption becomes the description.",
    choose: "Public, unlisted or private",
  },
  {
    id: "instagram",
    name: "Instagram",
    does: "Goes out as a Reel. Hashtags move to the first comment, so the caption stays clean.",
    choose: "Your own first comment",
  },
  {
    id: "tiktok",
    name: "TikTok",
    does: "Uses your caption and hashtags as written, up to 2,200 characters.",
    choose: "Audience, comments, Duet, Stitch and promotion label",
  },
];

export default async function LandingPage() {
  const signedIn = Boolean(await getSessionAccountId());
  const start = signedIn ? "/video" : "/login";
  const baseUrl = process.env.PUBLIC_BASE_URL?.replace(/\/$/, "") || "https://socialmediapost.tertiaryinfotech.com";
  const link = "transition-colors hover:text-emerald-600 dark:hover:text-emerald-400";

  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-slate-950">
      <header className="sticky top-0 z-40 border-b border-emerald-950/10 bg-[#e4f5ec]/90 backdrop-blur dark:border-white/10 dark:bg-slate-950/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Logo href="/" />
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-700 dark:text-slate-300 md:flex" aria-label="Landing">
            <a href="#channels" className={link}>Channels</a>
            <a href="#agents" className={link}>Claude and Codex</a>
            <a href="#api" className={link}>API</a>
            <a href="#pricing" className={link}>Pricing</a>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {signedIn ? (
              <Link href="/video" className="btn-primary">Post a video</Link>
            ) : (
              <>
                <Link href="/login" className="hidden px-3 py-2 text-sm font-semibold text-slate-800 hover:text-emerald-600 dark:text-slate-200 sm:block">Sign in</Link>
                <Link href="/login" className="btn-primary">Start free</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="overflow-hidden bg-[#e4f5ec] dark:bg-slate-900">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 lg:grid-cols-[1fr_520px] lg:py-20">
            <div>
              <h1 className="max-w-xl text-balance text-5xl font-bold leading-[1.04] tracking-[-0.03em] text-slate-950 dark:text-white sm:text-6xl">
                Post one video to YouTube, Instagram and TikTok
              </h1>
              <p className="mt-6 max-w-md text-lg leading-relaxed text-slate-700 dark:text-slate-300">
                Drop the file in, write one caption and press publish. SocialPost fits it to each
                channel and gives you the links.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
                <Link href={start} className="btn-primary px-7 py-3.5 text-base">Post your first video</Link>
                <a href="#agents" className="font-semibold text-slate-900 underline decoration-emerald-500 decoration-2 underline-offset-4 hover:text-emerald-600 dark:text-white">
                  Post from Claude or Codex
                </a>
              </div>
              <p className="mt-5 text-sm text-slate-600 dark:text-slate-400">Free for {PLANS[0].uploadsPerMonth} posts a month. No card needed.</p>
            </div>
            <ClipStage />
          </div>
        </section>

        <section id="channels" className="scroll-mt-16 py-20">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="max-w-2xl text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
              You write it once. Each channel gets its own version.
            </h2>
            <div className="mt-10 border-t border-slate-200 dark:border-white/10">
              {PER_CHANNEL.map((c) => (
                <div key={c.id} className="grid gap-x-8 gap-y-2 border-b border-slate-200 py-6 dark:border-white/10 md:grid-cols-[200px_1fr_300px]">
                  <h3 className="flex items-center gap-3 text-xl font-bold text-slate-950 dark:text-white">
                    <PlatformIcon platform={c.id} size={26} /> {c.name}
                  </h3>
                  <p className="text-slate-700 dark:text-slate-300">{c.does}</p>
                  <p className="text-slate-600 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-white">You choose: </span>
                    {c.choose.charAt(0).toLowerCase() + c.choose.slice(1)}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-10 font-semibold text-slate-900 dark:text-white">Also connects to</p>
            <ul className="mt-4 flex flex-wrap gap-x-7 gap-y-4">
              {NETWORKS.filter((p) => !PER_CHANNEL.some((c) => c.id === p.id)).map((p) => (
                <li key={p.id} className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <PlatformIcon platform={p.id} size={18} /> {p.name}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="agents" className="scroll-mt-16 bg-slate-50 py-20 dark:bg-white/[0.03]">
          <div className="mx-auto grid max-w-6xl items-start gap-12 px-4 lg:grid-cols-2">
            <div>
              <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">Ask Claude or Codex to post it</h2>
              <p className="mt-4 max-w-md text-lg text-slate-700 dark:text-slate-300">
                SocialPost has a built-in MCP server. Connect it once with your API key, then ask in
                plain words.
              </p>
              <div className="mt-8 max-w-md space-y-3">
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-emerald-500 px-4 py-2.5 font-medium text-slate-950">
                  Post launch.mp4 to YouTube, Instagram and TikTok tomorrow at 9am
                </p>
                <p className="w-fit max-w-[85%] rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-4 py-2.5 text-slate-800 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200">
                  Uploaded and scheduled on all three for 9:00 am. Want a different caption for TikTok?
                </p>
              </div>
            </div>
            <McpConnect baseUrl={baseUrl} />
          </div>
        </section>

        <section id="api" className="scroll-mt-16 py-20">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 lg:grid-cols-2">
            <div className="min-w-0 lg:order-2">
              <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">Or build it into your own tools</h2>
              <p className="mt-4 max-w-md text-lg text-slate-700 dark:text-slate-300">
                One request posts everywhere and returns a result for each network. There are Python
                and Node.js SDKs, an n8n node and a VS Code extension.
              </p>
              <Link href="/docs" className="btn-secondary mt-6">Read the API docs</Link>
            </div>
            <div className="min-w-0"><CurlTabs /></div>
          </div>
        </section>

        <section id="pricing" className="scroll-mt-16 border-t border-slate-200 py-20 dark:border-white/10">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">Start free, pay when you post more</h2>
            <dl className="mt-10 grid gap-y-8 sm:grid-cols-3">
              {PLANS.slice(0, 3).map((p, i) => (
                <div key={p.id} className={i ? "sm:border-l sm:border-slate-200 sm:pl-8 sm:dark:border-white/10" : ""}>
                  <dt className="font-semibold text-slate-900 dark:text-white">{p.name}</dt>
                  <dd className="mt-1 text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
                    ${p.monthly}<span className="text-base font-medium text-slate-600 dark:text-slate-400"> a month</span>
                  </dd>
                  <dd className="mt-3 text-slate-700 dark:text-slate-300">
                    {p.uploadsPerMonth} posts a month, {p.profiles} {p.profiles === 1 ? "profile" : "profiles"}
                    {p.team ? `, ${p.team} teammates` : ""}
                  </dd>
                </div>
              ))}
            </dl>
            <Link href={start} className="btn-primary mt-10 px-7 py-3.5 text-base">Post your first video</Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
