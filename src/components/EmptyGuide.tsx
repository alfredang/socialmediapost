import { Mascot } from "@/components/Mascot";

/** First-run screen for a page with no data yet: what it is for, and what to do in order. */
export function EmptyGuide({ title, body, steps, action }: { title: string; body: string; steps: string[]; action: React.ReactNode }) {
  return (
    <section className="card grid md:min-h-[calc(100vh-200px)] items-center gap-4 p-5 md:grid-cols-[minmax(0,1fr)_260px] lg:px-12">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{title}</h2>
        <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-300">{body}</p>
        <ol className="mt-5 divide-y divide-slate-200 border-y border-slate-200 dark:divide-white/10 dark:border-white/10">
          {steps.map((s, i) => (
            <li key={s} className="flex gap-4 py-3 text-slate-800 dark:text-slate-200">
              <span className="w-4 shrink-0 font-bold text-brand-600 dark:text-brand-400">{i + 1}</span> {s}
            </li>
          ))}
        </ol>
        <div className="mt-5 flex flex-wrap gap-3">{action}</div>
      </div>
      <div className="posty mx-auto hidden md:block"><Mascot className="h-64 w-auto" /></div>
    </section>
  );
}
