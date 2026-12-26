import Link from "next/link";
import { EmptyGuide } from "@/components/EmptyGuide";
import { requireSessionAccount } from "@/lib/session";
import { db } from "@/lib/db";
import { ConnectedApps } from "./connected-apps-client";

export const metadata = { title: "Connected Apps" };
export const dynamic = "force-dynamic";

export default async function ConnectedAppsPage() {
  const account = await requireSessionAccount();
  // An app whose tokens have all expired can no longer do anything.
  const apps = await db.connectedApp.findMany({
    where: { accountId: account.id, tokens: { some: { expiresAt: { gt: new Date() } } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>
      <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">Connected Apps</h1>
      <p className="mt-3 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
        AI apps you signed in to LahLah Post. Disconnecting one stops it straight away. Apps that use an API key are
        on the <Link href="/api-keys" className="text-brand-600 underline dark:text-brand-400">API Keys</Link> page.
      </p>

      <div className="mt-4">
        {apps.length === 0 ? (
          <EmptyGuide
            title="No connected apps yet"
            body="Let Claude, ChatGPT, n8n or Muse write your captions and post your videos."
            steps={["Copy the LahLah Post address into your AI app.", "Sign in and choose what it may do.", "Ask it to post a video, and name the networks."]}
            action={<><Link href="/mcp" className="btn-primary">Connect an AI app</Link><Link href="/docs" className="btn-secondary">Read the API docs</Link></>}
          />
        ) : (
          <ConnectedApps
            apps={apps.map((a) => ({
              id: a.id,
              name: a.name,
              canPost: (JSON.parse(a.scopes) as string[]).includes("posts:write"),
              connectedAt: a.createdAt.toISOString(),
              lastUsedAt: a.lastUsedAt?.toISOString() ?? null,
            }))}
          />
        )}
      </div>
    </div>
  );
}
