import Link from "next/link";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getSessionAccountId } from "@/lib/session";

const LINKS = [
  { href: "/#channels", label: "Channels" },
  { href: "/#agents", label: "Claude and Codex" },
  { href: "/#api", label: "API" },
  { href: "/#pricing", label: "Pricing" },
];

/** The one header for every page outside the dashboard. */
export async function PublicHeader({ signIn = true }: { signIn?: boolean }) {
  const signedIn = Boolean(await getSessionAccountId());
  return (
    <header className="sticky top-0 z-40 border-b border-brand-200/70 bg-white/90 backdrop-blur dark:border-white/10 dark:bg-slate-950/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
        <Logo href="/" />
        <nav className="hidden items-center gap-7 text-sm font-medium text-slate-700 dark:text-slate-300 md:flex" aria-label="Main">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="transition-colors hover:text-brand-600 dark:hover:text-brand-400">{l.label}</a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {signedIn ? (
            <Link href="/video" className="btn-primary">Post a video</Link>
          ) : signIn ? (
            <>
              <Link href="/login" className="hidden px-3 py-2 text-sm font-semibold text-slate-800 hover:text-brand-600 dark:text-slate-200 sm:block">Sign in</Link>
              <Link href="/login" className="btn-primary">Start free</Link>
            </>
          ) : null}
        </div>
      </div>
    </header>
  );
}
