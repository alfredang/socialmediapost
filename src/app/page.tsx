import Link from "next/link";
import { ChatMascot } from "@/components/ChatMascot";
import { PublicHeader } from "@/components/PublicHeader";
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
  title: "LahLah Post: post one video to YouTube, Instagram and TikTok",
  description:
    "Add a video once and publish it to YouTube, Instagram, TikTok and more. Schedule it, post from Claude, ChatGPT or n8n, or use one API call.",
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

const SDKS = [
  { name: "Python", dir: "python", does: "SocialPostClient for scripts and back ends" },
  { name: "Node.js", dir: "node", does: "No dependencies, Node 18 or later" },
  { name: "n8n", dir: "n8n", does: "A node, plus ready-made workflows" },
  { name: "VS Code", dir: "vscode", does: "Post a selection or file from the editor" },
];

const H2 = "text-balance text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl";

export default async function LandingPage() {
  const signedIn = Boolean(await getSessionAccountId());
  const start = signedIn ? "/video" : "/login";
  const baseUrl = process.env.PUBLIC_BASE_URL?.replace(/\/$/, "") || "https://socialmediapost.tertiaryinfotech.com";

  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader />

      <main className="flex-1">
        <section className="hero-sky overflow-hidden">
          <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_520px] lg:py-8">
            <div>
              <h1 className="max-w-2xl text-balance text-5xl font-bold leading-[1.04] tracking-[-0.03em] text-slate-950 dark:text-white sm:text-6xl xl:text-7xl">
                Post one video to YouTube, Instagram and TikTok
              </h1>
              <p className="mt-4 max-w-lg text-lg leading-relaxed text-slate-700 dark:text-slate-300">
                Drop the file in and press publish. LahLah Post can write the title, captions and
                hashtags for each channel, and it gives you the links.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Link href={start} className="btn-primary px-7 py-3.5 text-base">Post your first video</Link>
                <Link href="/mcp" className="font-semibold text-slate-900 underline decoration-brand-500 decoration-2 underline-offset-4 hover:text-brand-600 dark:text-white">
                  Post from Claude or ChatGPT
                </Link>
              </div>
              <p className="mt-4 text-sm text-slate-700 dark:text-slate-300">Free for {PLANS[0].uploadsPerMonth} posts a month. No card needed.</p>
            </div>
            <ClipStage />
          </div>
        </section>

        <section id="channels" className="scroll-mt-16 bg-white py-6 dark:bg-slate-950 lg:py-8">
          <div className="rise mx-auto grid max-w-7xl gap-6 px-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
            <div className="flex flex-col justify-between gap-5">
              <h2 className={H2}>You write it once. Each channel gets its own version.</h2>
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">Also connects to</p>
                <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
                  {NETWORKS.filter((p) => !PER_CHANNEL.some((c) => c.id === p.id)).map((p) => (
                    <li key={p.id} className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                      <PlatformIcon platform={p.id} size={18} /> {p.name}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="divide-y divide-brand-200 border-y border-brand-200 dark:divide-white/10 dark:border-white/10">
              {PER_CHANNEL.map((c) => (
                <div key={c.id} className="group grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[150px_minmax(0,1fr)]">
                  <h3 className="flex items-center gap-3 text-xl font-bold text-slate-950 dark:text-white">
                    <span className="transition duration-200 group-hover:-rotate-6 group-hover:scale-110"><PlatformIcon platform={c.id} size={26} /></span> {c.name}
                  </h3>
                  <p className="text-slate-700 dark:text-slate-300">
                    {c.does}
                    <span className="mt-1 block">
                      <span className="font-semibold text-slate-900 dark:text-white">You choose: </span>
                      {c.choose.charAt(0).toLowerCase() + c.choose.slice(1)}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="agents" className="scroll-mt-16 bg-brand-50 py-6 dark:bg-slate-900 lg:py-8">
          <div className="rise mx-auto grid max-w-7xl gap-6 px-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-10">
            <div className="min-w-0">
              <h2 className={H2}>Ask your AI app to post it</h2>
              <p className="mb-4 mt-3 max-w-xl text-lg text-slate-700 dark:text-slate-300">
                Connect Claude, ChatGPT, n8n, Muse or any app that supports MCP. Sign in once, then ask in
                plain words. <Link href="/mcp" className="font-semibold text-brand-700 underline underline-offset-4 dark:text-brand-300">See what you can ask</Link>
              </p>
              <McpConnect baseUrl={baseUrl} />
            </div>
            <div className="flex flex-col justify-center gap-3 rounded-2xl bg-brand-950 p-5 text-[15px]" aria-label="Example conversation">
              <p className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-sm bg-brand-600 px-4 py-2.5 font-medium text-white">
                Post launch.mp4 to YouTube, Instagram and TikTok tomorrow at 9am
              </p>
              <div className="w-fit max-w-[88%] rounded-2xl rounded-bl-sm bg-white px-4 py-3 text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                <p>Uploaded. It goes out tomorrow at 9:00 am:</p>
                <ul className="mt-2 space-y-1.5">
                  {PER_CHANNEL.map((c) => (
                    <li key={c.id} className="flex items-center gap-2 font-medium"><PlatformIcon platform={c.id} size={18} /> {c.name}, scheduled</li>
                  ))}
                </ul>
              </div>
              <p className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-sm bg-brand-600 px-4 py-2.5 font-medium text-white">Make the TikTok caption shorter</p>
            </div>
          </div>
        </section>

        <section id="api" className="scroll-mt-16 bg-white py-6 dark:bg-slate-950 lg:py-8">
          <div className="rise mx-auto grid max-w-7xl gap-6 px-4 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] lg:gap-10">
            <div className="min-w-0 lg:order-2">
              <h2 className={H2}>Or build it into your own tools</h2>
              <p className="mt-3 text-lg text-slate-700 dark:text-slate-300">
                One request posts everywhere and returns a result for each network.
              </p>
              <ul className="mt-3 divide-y divide-brand-200 border-y border-brand-200 dark:divide-white/10 dark:border-white/10">
                {SDKS.map((s) => (
                  <li key={s.dir}>
                    <a href={`https://github.com/alfredang/socialmediapost/tree/main/sdks/${s.dir}`} target="_blank" rel="noopener noreferrer" className="group grid grid-cols-[90px_minmax(0,1fr)] gap-x-4 py-2.5 transition hover:translate-x-1">
                      <span className="font-bold text-slate-950 group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-400">{s.name}</span>
                      <span className="text-slate-700 dark:text-slate-300">{s.does}</span>
                    </a>
                  </li>
                ))}
              </ul>
              <Link href="/docs" className="btn-secondary mt-4">{signedIn ? "Read the API docs" : "Sign in to read the API docs"}</Link>
            </div>
            <div className="min-w-0"><CurlTabs /></div>
          </div>
        </section>

        <section id="pricing" className="scroll-mt-16 bg-brand-50 py-6 dark:bg-slate-900 lg:py-8">
          <div className="rise mx-auto max-w-7xl px-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className={H2}>Start free, pay when you post more</h2>
              <Link href={start} className="btn-primary px-7 py-3.5 text-base">Post your first video</Link>
            </div>
            <dl className="mt-5 grid gap-px overflow-hidden rounded-2xl border border-brand-200 bg-brand-200 dark:border-white/10 dark:bg-white/10 sm:grid-cols-2 lg:grid-cols-5">
              {PLANS.map((p) => (
                <div key={p.id} className="bg-white p-5 transition-colors last:sm:col-span-2 last:lg:col-span-1 hover:bg-brand-100 dark:bg-slate-950 dark:hover:bg-brand-950">
                  <dt className="font-semibold text-slate-900 dark:text-white">{p.name}</dt>
                  <dd className="mt-1 text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
                    ${p.monthly}<span className="text-base font-medium text-slate-600 dark:text-slate-400"> a month</span>
                  </dd>
                  <dd className="mt-2 text-slate-700 dark:text-slate-300">
                    {p.uploadsPerMonth.toLocaleString("en-US")} posts a month, {p.profiles} {p.profiles === 1 ? "profile" : "profiles"}
                    {p.team ? `, ${p.team} teammates` : ""}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <Footer />
      <ChatMascot />
    </div>
  );
}
