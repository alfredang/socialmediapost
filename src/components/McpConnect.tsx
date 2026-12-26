"use client";

import { useState } from "react";
import { CodeBlock } from "./CodeBlock";

type Step = { text: string; code?: { title: string; body: string } };
type Client = { name: string; steps: (url: string, key: string) => Step[]; note?: string };

const NAME = "lahlahpost";
const url = (u: string) => ({ title: "Server URL", body: u });

// Most clients sign in with a browser window. The API key is for tools that run
// without one.
const CLIENTS: Client[] = [
  {
    name: "Claude",
    steps: (u) => [
      { text: "In Claude, open Customize, then Connectors, and choose Add custom connector.", code: url(u) },
      { text: "Paste the server URL, press Add, then Connect, and sign in to LahLah Post." },
    ],
    note: "Works in Claude on the web, desktop and phone once it's added.",
  },
  {
    name: "ChatGPT",
    steps: (u) => [
      { text: "On chatgpt.com, open Plugins, press the plus button and choose Add custom MCP server.", code: url(u) },
      { text: "Paste the server URL, choose OAuth, and press Create as a plugin." },
      { text: "Install it, sign in, then type @ in a chat and pick LahLah Post." },
    ],
    note: "On a work plan, your admin may need to allow custom servers.",
  },
  {
    name: "n8n",
    steps: (u) => [
      { text: "Add an AI Agent, then attach the MCP Client Tool node to it.", code: { title: "Endpoint", body: u } },
      { text: "Set Server Transport to HTTP Streamable." },
      { text: "Set Authentication to MCP OAuth2 and sign in, or choose Bearer and paste an API key." },
    ],
  },
  {
    name: "Muse",
    steps: (u) => [
      {
        text: "Send this to Muse:",
        code: {
          title: "Message",
          body: `Create a Custom Connector for a remote MCP server, then connect to it:\nName: LahLah Post\nTransport: streamable HTTP\nURL: ${u}\nAuth: OAuth`,
        },
      },
      { text: "Follow Muse's prompts and sign in to LahLah Post." },
    ],
    note: "Meta doesn't review custom connectors, and its steps may change.",
  },
  {
    name: "Claude Code",
    steps: (u) => [
      { text: "Run this in your terminal.", code: { title: "Terminal", body: `claude mcp add --transport http --scope user ${NAME} ${u}` } },
      { text: "Start Claude Code, type /mcp, choose lahlahpost and sign in." },
    ],
  },
  {
    name: "Codex",
    steps: (u) => [
      { text: "Add the server, then sign in.", code: { title: "Terminal", body: `codex mcp add ${NAME} --url ${u}\ncodex mcp login ${NAME}` } },
    ],
  },
  {
    name: "Cursor",
    steps: (u) => [
      {
        text: "Add this to ~/.cursor/mcp.json, then sign in from Cursor's MCP settings.",
        code: { title: "~/.cursor/mcp.json", body: JSON.stringify({ mcpServers: { [NAME]: { url: u } } }, null, 2) },
      },
    ],
  },
  {
    name: "Other",
    steps: (u, key) => [
      { text: "Any app that supports remote MCP servers over HTTP can use this address and will offer sign-in.", code: url(u) },
      { text: "If it can't sign in, send an API key instead.", code: { title: "Header", body: `Authorization: Bearer ${key}` } },
    ],
  },
];

/** How to add the remote MCP server, per client. */
export function McpConnect({ baseUrl, apiKey }: { baseUrl: string; apiKey?: string }) {
  const [name, setName] = useState(CLIENTS[0].name);
  const client = CLIENTS.find((c) => c.name === name)!;
  return (
    <div className="min-w-0">
      <div role="tablist" aria-label="Your AI app" className="flex flex-wrap gap-x-5 gap-y-1 border-b border-slate-200 dark:border-white/10">
        {CLIENTS.map((c) => (
          <button
            key={c.name}
            role="tab"
            aria-selected={name === c.name}
            onClick={() => setName(c.name)}
            className={`-mb-px cursor-pointer border-b-2 pb-2 pt-1 text-sm font-semibold transition-colors ${
              name === c.name
                ? "border-brand-500 text-slate-900 dark:text-white"
                : "border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>
      <ol key={name} className="anim-reveal mt-4 space-y-4">
        {client.steps(`${baseUrl}/api/mcp`, apiKey ?? "YOUR_API_KEY").map((s, i) => (
          <li key={s.text} className="grid grid-cols-[1.5rem_minmax(0,1fr)] text-slate-700 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-white">{i + 1}.</span>
            <div className="min-w-0">
              <p>{s.text}</p>
              {s.code && <div className="mt-2"><CodeBlock title={s.code.title} code={s.code.body} /></div>}
            </div>
          </li>
        ))}
      </ol>
      {client.note && <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{client.note}</p>}
    </div>
  );
}
