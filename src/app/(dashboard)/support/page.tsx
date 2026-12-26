import Link from "next/link";
import { Mascot } from "@/components/Mascot";
import { SUPPORT_EMAIL, WHATSAPP_LABEL, whatsappLink } from "@/lib/contact";

export const metadata = { title: "Support" };

const FIXES = [
  { q: "A post failed", a: "Open History. The reason is under the post, with a Retry button.", href: "/history", label: "Open History" },
  { q: "An account says Reauth required", a: "The network ended the connection. Connect the account again.", href: "/users", label: "Reconnect an account" },
  { q: "Claude or Codex can't find LahLah Post", a: "Copy the setup command again. It needs your API key.", href: "/api-keys#mcp", label: "Get the command" },
  { q: "A video was rejected", a: "Each network limits length, size and shape. The docs list every limit.", href: "/docs", label: "See the limits" },
  { q: "You reached your monthly limit", a: "It resets on the 1st. A bigger plan lifts it straight away.", href: "/pricing", label: "Compare plans" },
];

export default function SupportPage() {
  return (
    <div>
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">How can we help?</h1>
      <div className="mt-4 grid gap-4 lg:min-h-[calc(100vh-150px)] lg:grid-cols-[340px_minmax(0,1fr)]">
        <section className="card flex flex-col p-5">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Talk to a person</h2>
          <p className="mt-2 text-slate-600 dark:text-slate-300">
            Send the post link or a screenshot of the error, and say which network it was for.
          </p>
          <div className="posty flex flex-1 items-center justify-center py-4"><Mascot className="h-64 w-auto" /></div>
          <a href={whatsappLink("Hi, I need help with LahLah Post.")} target="_blank" rel="noopener noreferrer" className="btn-primary w-full justify-center py-3">
            WhatsApp {WHATSAPP_LABEL}
          </a>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="btn-secondary mt-3 w-full justify-center py-3">{SUPPORT_EMAIL}</a>
        </section>
        <section className="card flex flex-col p-5">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Fix it yourself</h2>
          <ul className="mt-2 grid flex-1 auto-rows-fr divide-y divide-slate-200 dark:divide-white/10">
            {FIXES.map((f) => (
              <li key={f.q} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-4">
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 dark:text-white">{f.q}</h3>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{f.a}</p>
                </div>
                <Link href={f.href} className="font-semibold text-brand-600 underline underline-offset-4 dark:text-brand-400">{f.label}</Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
