import Link from "next/link";
import { SUPPORT_EMAIL, WHATSAPP_LABEL, whatsappLink } from "@/lib/contact";

const LINK = "text-slate-600 transition-colors hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-400";

const COLUMNS = [
  {
    title: "Post",
    links: [
      { href: "/video", label: "Post a video" },
      { href: "/#channels", label: "Channels" },
      { href: "/#pricing", label: "Pricing" },
    ],
  },
  {
    title: "Connect",
    links: [
      { href: "/#agents", label: "Claude and Codex" },
      { href: "/#api", label: "API" },
      { href: "https://github.com/alfredang/socialmediapost/tree/main/sdks", label: "SDKs on GitHub" },
    ],
  },
];

function Credit() {
  return (
    <span className="powered-by">
      Powered by{" "}
      <a href="https://www.tertiaryinfotech.com/" target="_blank" rel="noopener" className="underline transition-colors hover:text-brand-600 dark:hover:text-brand-400">
        Tertiary Infotech Academy Pte Ltd
      </a>
    </span>
  );
}

/** Footer for public pages. */
export function Footer() {
  return (
    <footer className="mt-auto border-t border-brand-200/70 bg-white text-sm dark:border-white/10 dark:bg-slate-950">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-5 px-4 py-6 lg:grid-cols-[minmax(0,1.6fr)_1fr_1fr_1.4fr]">
        <div className="col-span-2 lg:col-span-1">
          <p className="text-lg font-extrabold text-slate-900 dark:text-white">
            Social<span className="text-brand-600 dark:text-brand-400">Post</span>
          </p>
          <p className="mt-1 max-w-xs text-slate-600 dark:text-slate-400">
            One video, posted to every channel you choose. From the browser, Claude, Codex or the API.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <p className="font-semibold text-slate-900 dark:text-white">{col.title}</p>
            <ul className="mt-2 space-y-1.5">
              {col.links.map((l) => (
                <li key={l.label}>
                  {l.href.startsWith("http") ? (
                    <a href={l.href} target="_blank" rel="noopener noreferrer" className={LINK}>{l.label}</a>
                  ) : (
                    <Link href={l.href} className={LINK}>{l.label}</Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className="col-span-2 lg:col-span-1">
          <p className="font-semibold text-slate-900 dark:text-white">Contact</p>
          <ul className="mt-2 space-y-1.5">
            <li>
              <a href={whatsappLink("Hi, I have a question about SocialPost.")} target="_blank" rel="noopener noreferrer" className={LINK}>
                WhatsApp {WHATSAPP_LABEL}
              </a>
            </li>
            <li><a href={`mailto:${SUPPORT_EMAIL}`} className={LINK}>{SUPPORT_EMAIL}</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-100 dark:border-white/5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-1 px-4 pb-3 pt-3 pr-28 text-xs text-slate-600 dark:text-slate-400">
          <span>© {new Date().getFullYear()} SocialPost</span>
          <span className="flex gap-5">
            <Link href="/terms" className={LINK}>Terms of Service</Link>
            <Link href="/privacy" className={LINK}>Privacy Policy</Link>
          </span>
          <Credit />
        </div>
      </div>
    </footer>
  );
}

/** One line for the dashboard, where the sidebar already carries the links. */
export function AppFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white text-xs text-slate-600 dark:border-white/10 dark:bg-slate-950 dark:text-slate-400">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 sm:px-6">
        <span>© {new Date().getFullYear()} SocialPost</span>
        <span className="flex gap-5">
          <Link href="/support" className={LINK}>Support</Link>
          <Link href="/terms" className={LINK}>Terms</Link>
          <Link href="/privacy" className={LINK}>Privacy</Link>
        </span>
        <Credit />
      </div>
    </footer>
  );
}
