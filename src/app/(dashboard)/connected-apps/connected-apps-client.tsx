"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface App {
  id: string;
  name: string;
  canPost: boolean;
  connectedAt: string;
  lastUsedAt: string | null;
}

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });

export function ConnectedApps({ apps }: { apps: App[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function disconnect(app: App) {
    if (!confirm(`Disconnect ${app.name}? It will have to sign in again to use your account.`)) return;
    setBusy(app.id);
    setError(null);
    const d = await fetch(`/api/internal/connected-apps?id=${app.id}`, { method: "DELETE" }).then((r) => r.json()).catch(() => null);
    setBusy(null);
    if (d?.success) router.refresh();
    else setError(d?.error ?? `Couldn't disconnect ${app.name}. Try again.`);
  }

  return (
    <>
      <ul className="card divide-y divide-slate-100 px-5 dark:divide-slate-800">
        {apps.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-900 dark:text-white">{a.name}</p>
              <p className="text-sm text-slate-600 dark:text-slate-400" suppressHydrationWarning>
                {a.canPost ? "Can view and post" : "Can view only"}. Connected {day(a.connectedAt)}
                {a.lastUsedAt ? `, last used ${day(a.lastUsedAt)}` : ", not used yet"}.
              </p>
            </div>
            <button type="button" className="btn-secondary" disabled={busy === a.id} onClick={() => disconnect(a)}>
              {busy === a.id ? "Disconnecting…" : "Disconnect"}
            </button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-400">{error}</p>}
    </>
  );
}
