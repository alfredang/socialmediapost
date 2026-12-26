import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { appBaseUrl } from "@/lib/base-url";
import { AUTHORIZE_PARAMS, checkAuthorizeRequest, describeRedirect, SCOPES } from "@/lib/oauth";
import { getSessionAccount } from "@/lib/session";

export const metadata: Metadata = { title: "Connect an app", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

async function requestOrigin() {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}

export default async function AuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const params: Record<string, string> = {};
  for (const name of AUTHORIZE_PARAMS) {
    const v = query[name];
    if (typeof v === "string") params[name] = v;
  }
  const check = await checkAuthorizeRequest(appBaseUrl(await requestOrigin()), params);
  if (!check.ok && "redirect" in check) redirect(check.redirect);

  if (!check.ok) {
    return (
      <Shell>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">This connection can&apos;t continue</h1>
        <p className="mt-3 text-slate-700 dark:text-slate-300">{check.message}</p>
        <Link href="/mcp" className="btn-secondary mt-5">Read the setup guide</Link>
      </Shell>
    );
  }

  const next = `/oauth/authorize?${new URLSearchParams(params)}`;
  const account = await getSessionAccount();
  if (!account) redirect(`/login?next=${encodeURIComponent(next)}`);

  const { client, scopes, redirectUri } = check.request;
  return (
    <Shell>
      <h1 className="text-balance text-2xl font-bold text-slate-900 dark:text-white">
        Let {client.name} use your LahLah Post account?
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        Signed in as {account.email}.{" "}
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-brand-600 underline dark:text-brand-400">
          Use another account
        </Link>
      </p>

      <form action="/api/oauth/authorize" method="post" className="mt-5">
        {Object.entries(params).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-white/10 dark:border-white/10">
          <li className="flex items-start gap-3 p-4 text-slate-800 dark:text-slate-200">
            <input type="checkbox" checked disabled readOnly aria-label="Always included" className="mt-1 h-4 w-4 accent-brand-600" />
            {SCOPES["posts:read"]}
          </li>
          {scopes.includes("posts:write") && (
            <li className="p-4">
              <label className="flex cursor-pointer items-start gap-3 text-slate-800 dark:text-slate-200">
                <input type="checkbox" name="allow_posting" defaultChecked className="mt-1 h-4 w-4 accent-brand-600" />
                <span>
                  {SCOPES["posts:write"]}
                  <span className="mt-0.5 block text-sm text-slate-600 dark:text-slate-400">
                    Untick this if the app should only look, never post.
                  </span>
                </span>
              </label>
            </li>
          )}
        </ul>
        <p className="mt-4 text-sm text-slate-700 dark:text-slate-300">
          You&apos;ll go back to <strong>{describeRedirect(redirectUri)}</strong>. Apps choose their own names, so only
          allow this if you started it and recognise that address.
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row-reverse">
          <button name="decision" value="allow" className="btn-primary flex-1 justify-center py-3">Allow</button>
          <button name="decision" value="deny" className="btn-secondary flex-1 justify-center py-3">Cancel</button>
        </div>
      </form>
      <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
        You can disconnect it any time under Connected Apps.
      </p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="hero-sky flex flex-1 items-center justify-center px-4 py-8">
      <div className="w-full max-w-lg rounded-2xl border border-brand-200 bg-white p-6 shadow-[0_24px_60px_-30px_rgba(20,50,120,0.5)] dark:border-white/10 dark:bg-slate-900 sm:p-8">
        <div className="mb-5"><Logo /></div>
        {children}
      </div>
    </main>
  );
}
