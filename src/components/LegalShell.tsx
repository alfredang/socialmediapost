import { ChatMascot } from "@/components/ChatMascot";
import { PublicHeader } from "@/components/PublicHeader";
import { Footer } from "@/components/Footer";

// Shared frame for public legal pages (/terms, /privacy).
export function LegalShell({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-slate-950">
      <PublicHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <h1 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-white">{title}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Last updated: {updated}</p>
        <div className="mt-4 divide-y divide-brand-200 border-t border-brand-200 dark:divide-white/10 dark:border-white/10">{children}</div>
      </main>
      <Footer />
      <ChatMascot />
    </div>
  );
}

export function LegalSection({
  heading,
  children,
}: {
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-x-8 gap-y-2 py-4 md:grid-cols-[280px_minmax(0,1fr)]">
      <h2 className="text-xl font-bold text-slate-900 dark:text-white">{heading}</h2>
      <div className="space-y-2 text-[15px] leading-7 text-slate-700 dark:text-slate-300">
        {children}
      </div>
    </section>
  );
}
