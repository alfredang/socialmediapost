"use client";

import { useState } from "react";

export function CodeBlock({ code, title, wrap }: { code: string; title?: string; wrap?: boolean }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-transparent">
        <div className="flex items-center gap-1.5">
          {title && <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{title}</span>}
        </div>
        <button
          onClick={copy}
          className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className={`p-4 text-[13px] leading-relaxed text-slate-800 dark:text-slate-200 ${wrap ? "whitespace-pre-wrap break-words" : "overflow-x-auto"}`}>
        <code>{code}</code>
      </pre>
    </div>
  );
}
