import Link from "next/link";
import { EmptyGuide } from "@/components/EmptyGuide";
import { requireSessionAccount } from "@/lib/session";
import { db } from "@/lib/db";

export const metadata = { title: "Connected Apps" };
export const dynamic = "force-dynamic";

export default async function ConnectedAppsPage() {
  const account = await requireSessionAccount();
  const apps = await db.connectedApp.findMany({ where: { accountId: account.id } });

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">Connected Apps</h1>
        <Link href="/api-keys" className="text-sm text-slate-600 dark:text-slate-400 hover:text-brand-600">Back to API Keys</Link>
      </div>
      <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
        Apps that signed in to your account through OAuth. Claude Code, Codex and other MCP clients
        use an API key instead, so they are managed on the API Keys page.
      </p>

      <div className="mt-4">
        {apps.length === 0 ? (
          <EmptyGuide
            title="No connected apps yet"
            body="Want Claude or Codex to post for you? They connect with an API key, which takes one command."
            steps={["Create an API key.", "Copy the setup command for Claude or Codex and run it.", "Ask it to post a video, and name the networks."]}
            action={<><Link href="/api-keys#mcp" className="btn-primary">Connect Claude or Codex</Link><Link href="/docs" className="btn-secondary">Read the API docs</Link></>}
          />
        ) : (
          <ul className="card px-5 divide-y divide-slate-100 dark:divide-slate-800">
            {apps.map((a) => (
              <li key={a.id} className="flex items-center justify-between py-3">
                <span className="font-medium text-slate-900 dark:text-white">{a.name}</span>
                <span className="text-xs text-slate-400">{new Date(a.createdAt).toLocaleDateString()}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
