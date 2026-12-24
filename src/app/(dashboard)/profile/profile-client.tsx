"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Select } from "@/components/Select";
import { redirectToStripe } from "@/lib/stripe-redirect";

function Panel({ title, desc, children }: { title: string; desc?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card flex min-w-0 flex-col p-5">
      <h2 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h2>
      {desc && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{desc}</p>}
      <div className="mt-4 flex flex-1 flex-col justify-end">{children}</div>
    </section>
  );
}

const DANGER = "cursor-pointer rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950";

export function ProfileClient({
  email,
  plan,
  calendarWeekStart,
  webhookUrl,
  hasBillingAccount,
  subscriptionStatus,
  usage,
}: {
  email: string;
  plan: { id: string; name: string };
  calendarWeekStart: string;
  webhookUrl: string;
  hasBillingAccount: boolean;
  subscriptionStatus: string | null;
  usage: { uploadsUsed: number; uploadsQuota: number; ffmpegUsed: number; ffmpegQuota: number };
}) {
  const router = useRouter();
  const [week, setWeek] = useState(calendarWeekStart);
  const [webhook, setWebhook] = useState(webhookUrl);
  const [webhookSaved, setWebhookSaved] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);

  async function openPortal() {
    setPortalError(null);
    setPortalBusy(true);
    try {
      const res = await fetch("/api/internal/billing/portal", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setPortalError(data.error || `Could not open the billing portal (HTTP ${res.status}).`);
        setPortalBusy(false);
        return;
      }
      redirectToStripe(data.url);
    } catch (e) {
      setPortalError(e instanceof Error ? e.message : "Could not reach the billing service.");
      setPortalBusy(false);
    }
  }

  async function patch(data: object) {
    await fetch("/api/internal/account", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data),
    });
  }

  async function changeEmail() {
    const next = window.prompt("New email address", email);
    if (!next || next === email) return;
    await patch({ email: next });
    router.refresh();
  }

  async function deleteAccount() {
    if (!window.confirm("Delete your entire account? This removes all profiles, posts and analytics.")) return;
    if (!window.confirm("Are you absolutely sure? This cannot be undone.")) return;
    await fetch("/api/internal/account", { method: "DELETE" });
    window.location.href = "/";
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const meters = [
    { label: "Posts", used: usage.uploadsUsed, quota: usage.uploadsQuota, unit: "" },
    { label: "Video processing", used: usage.ffmpegUsed, quota: usage.ffmpegQuota, unit: " min" },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">My Profile</h1>
          <p className="mt-1 truncate text-slate-600 dark:text-slate-400">{email}</p>
        </div>
        <button onClick={logout} className="btn-secondary">Sign out</button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          title={`${plan.name} plan`}
          desc={
            <>
              Usage resets on the 1st of each month.
              {subscriptionStatus === "past_due" && <span className="ml-1 font-semibold text-red-700 dark:text-red-400">Payment past due.</span>}
            </>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {meters.map((m) => {
              const pct = m.quota > 0 ? Math.min(100, (m.used / m.quota) * 100) : 0;
              return (
                <div key={m.label}>
                  <div className="flex items-center justify-between gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <span>{m.label}</span>
                    <span>
                      {m.used.toLocaleString("en-US", { maximumFractionDigits: 1 })} / {m.quota.toLocaleString("en-US")}
                      {m.unit}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div className={`h-full rounded-full transition-all ${m.used >= m.quota ? "bg-red-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/pricing" className="btn-primary">Change plan</Link>
            <Link href="/users" className="btn-secondary">Manage profiles</Link>
          </div>
        </Panel>

        <Panel title="Billing" desc="Stripe takes the payments, so card details never reach our servers.">
          <div className="flex flex-wrap gap-2">
            <Link href="/profile/invoices" className="btn-secondary">View invoices</Link>
            {hasBillingAccount && (
              <button onClick={openPortal} disabled={portalBusy} className="btn-secondary">
                {portalBusy ? "Opening…" : "Update card or cancel"}
              </button>
            )}
          </div>
          {portalError && <p role="alert" className="mt-3 text-sm font-medium text-red-700 dark:text-red-400">{portalError}</p>}
        </Panel>

        <Panel title="Sign-in email" desc="Sign-in codes go to this address.">
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate font-medium text-slate-800 dark:text-slate-200">{email}</span>
            <button onClick={changeEmail} className="btn-secondary shrink-0">Change email</button>
          </div>
        </Panel>

        <Panel title="Calendar" desc="The day your calendar week starts on.">
          <Select
            className="w-full sm:w-48"
            ariaLabel="Week start day"
            value={week}
            onChange={async (v) => {
              setWeek(v);
              await patch({ calendarWeekStart: v });
            }}
            options={[
              { value: "monday", label: "Monday" },
              { value: "sunday", label: "Sunday" },
            ]}
          />
        </Panel>

        <Panel title="Webhook" desc="We send the result for each network to this address when a post finishes.">
          <div className="flex gap-2">
            <input className="input min-w-0" aria-label="Webhook address" placeholder="https://your-app.com/webhook" value={webhook} onChange={(e) => setWebhook(e.target.value)} />
            <button
              onClick={async () => {
                await patch({ webhookUrl: webhook });
                setWebhookSaved(true);
                setTimeout(() => setWebhookSaved(false), 2000);
              }}
              className="btn-primary shrink-0"
            >
              {webhookSaved ? "Saved" : "Save"}
            </button>
          </div>
        </Panel>

        <Panel title="Delete account" desc="Removes your profiles, posts and analytics for good. This cannot be undone.">
          <div><button onClick={deleteAccount} className={DANGER}>Delete my account</button></div>
        </Panel>
      </div>
    </div>
  );
}
