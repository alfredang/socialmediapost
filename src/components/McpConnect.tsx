"use client";

import { useState } from "react";
import { CodeBlock } from "./CodeBlock";

const CLIENTS = ["Claude Code", "Codex", "Claude Desktop"] as const;

function setup(client: (typeof CLIENTS)[number], url: string, key: string): { title: string; code: string }[] {
  switch (client) {
    case "Claude Code":
      return [
        {
          title: "Run in your terminal",
          code: `claude mcp add --transport http --scope user \\\n  socialpost ${url} \\\n  --header "Authorization: Bearer ${key}"`,
        },
      ];
    case "Codex":
      return [
        { title: "Add to your shell profile (~/.zshrc)", code: `export SOCIALPOST_API_KEY="${key}"` },
        {
          title: "Add to ~/.codex/config.toml",
          code: `[mcp_servers.socialpost]\nurl = "${url}"\nbearer_token_env_var = "SOCIALPOST_API_KEY"\ntool_timeout_sec = 300`,
        },
      ];
    case "Claude Desktop":
      return [
        {
          title: "Settings > Developer > Edit Config (needs Node.js)",
          code: JSON.stringify(
            {
              mcpServers: {
                socialpost: {
                  command: "npx",
                  args: ["-y", "mcp-remote", url, "--header", "Authorization:${SOCIALPOST_AUTH}"],
                  env: { SOCIALPOST_AUTH: `Bearer ${key}` },
                },
              },
            },
            null,
            2
          ),
        },
      ];
  }
}

/** Copy-paste setup for the remote MCP server, per client. */
export function McpConnect({ baseUrl, apiKey }: { baseUrl: string; apiKey?: string }) {
  const [client, setClient] = useState<(typeof CLIENTS)[number]>("Claude Code");
  const steps = setup(client, `${baseUrl}/api/mcp`, apiKey ?? "YOUR_API_KEY");
  return (
    <div className="min-w-0">
      <div role="tablist" aria-label="MCP client" className="flex gap-5 border-b border-slate-200 dark:border-white/10">
        {CLIENTS.map((c) => (
          <button
            key={c}
            role="tab"
            aria-selected={client === c}
            onClick={() => setClient(c)}
            className={`-mb-px cursor-pointer border-b-2 pb-2 text-sm font-semibold transition-colors ${
              client === c
                ? "border-emerald-500 text-slate-900 dark:text-white"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            {c}
          </button>
        ))}
      </div>
      <div key={client} className="anim-reveal mt-4 space-y-3">
        {steps.map((s) => (
          <CodeBlock key={s.title} title={s.title} code={s.code} />
        ))}
      </div>
    </div>
  );
}
