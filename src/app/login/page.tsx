"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Mascot } from "@/components/Mascot";
import { HOME, safeNext } from "@/lib/login-next";

const URL_ERRORS: Record<string, string> = {
  "expired-link": "That magic link has expired or was already used. Request a new code.",
  "missing-token": "That magic link is incomplete. Request a new code.",
  "google-denied": "Google sign-in was cancelled.",
  "google-failed": "Google sign-in failed. Please try again.",
  "google-not-configured":
    "Google sign-in isn't configured on this server — use an email code or password instead.",
};

function LoginForm() {
  const params = useSearchParams();
  // Set when an app sent the user here to connect; sign-in then returns to it.
  const next = safeNext(params.get("next"));
  const [accepted, setAccepted] = useState(true);
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(() => {
    const e = params.get("error");
    return e ? URL_ERRORS[e] ?? "Sign-in failed. Please try again." : null;
  });
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [method, setMethod] = useState<"code" | "password">("code");
  const [pwMode, setPwMode] = useState<"signin" | "signup">("signin");
  const [password, setPassword] = useState("");

  // Tick down the resend cooldown
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function sendLink() {
    if (!accepted) return setError("Please accept the Terms of Service and Privacy Policy first.");
    setBusy(true);
    setError(null);
    const res = await fetch("/api/auth/request-otp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, next }),
    });
    const data = await res.json().catch(() => ({ success: false, error: "Something went wrong. Please try again." }));
    setBusy(false);
    if (!data.success) return setError(data.error);
    setMessage(data.message ?? null);
    setCode("");
    setResendIn(30);
    setStep("code");
  }

  async function verify() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/auth/verify-otp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, code }),
    });
    const data = await res.json();
    setBusy(false);
    if (!data.success) return setError(data.error);
    window.location.href = next ?? HOME;
  }

  async function passwordAuth() {
    if (!accepted) return setError("Please accept the Terms of Service and Privacy Policy first.");
    setBusy(true);
    setError(null);
    const res = await fetch(pwMode === "signin" ? "/api/auth/login" : "/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => ({ success: false, error: "Something went wrong. Please try again." }));
    setBusy(false);
    if (!data.success) return setError(data.error);
    window.location.href = next ?? HOME;
  }

  return (
    <main className="hero-sky flex flex-1 items-center px-4 py-6">
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-[0_24px_60px_-30px_rgba(20,50,120,0.5)] dark:border-white/10 dark:bg-slate-900 lg:grid-cols-2">
        <div className="flex items-center gap-5 bg-brand-950 p-5 text-white sm:p-7 lg:flex-col lg:items-start lg:justify-between">
          <div>
            <h1 className="text-balance text-2xl font-bold tracking-tight sm:text-4xl">Your next video is a few clicks away</h1>
            <ul className="mt-4 hidden space-y-2.5 text-brand-100 sm:block">
              <li>Post one file to YouTube, Instagram and TikTok</li>
              <li>Schedule it, or save a draft for later</li>
              <li>Let Claude or Codex post for you</li>
            </ul>
          </div>
          <div className="posty shrink-0 lg:self-center"><Mascot className="h-24 w-auto lg:h-44" /></div>
          <p className="hidden text-sm text-brand-100 lg:block">New here? Signing in creates your free account.</p>
        </div>

        <div className="flex flex-col justify-center p-5 sm:p-7">
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{next ? "Sign in to connect your app" : "Sign in or start free"}</h2>

        {error && (
          <p className="mt-4 rounded-lg bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 px-3 py-2 text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}

        <label className="mt-3 flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded accent-brand-600"
          />
          <span className="text-sm text-slate-700 dark:text-slate-300">
            I accept the{" "}
            <Link href="/terms" className="text-brand-600 dark:text-brand-400 underline">Terms of Service</Link> and{" "}
            <Link href="/privacy" className="text-brand-600 dark:text-brand-400 underline">Privacy Policy</Link>.
          </span>
        </label>

        <a
          href={next ? `/api/auth/google?next=${encodeURIComponent(next)}` : "/api/auth/google"}
          onClick={(e) => { if (!accepted) { e.preventDefault(); setError("Please accept the Terms of Service and Privacy Policy first."); } }}
          className="mt-4 flex w-full items-center justify-between rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          <span>Sign in with Google</span>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
            <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.57 5.57 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24Z" />
            <path fill="#FBBC05" d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09Z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75Z" />
          </svg>
        </a>

        <div className="my-4 flex items-center gap-3">
          <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
          <span className="text-sm text-slate-600 dark:text-slate-400">or use your email</span>
          <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
        </div>

        {method === "password" ? (
          <>
            <label className="label" htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              className="input"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <label className="label mt-4" htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              className="input"
              placeholder={pwMode === "signup" ? "At least 8 characters" : "Your password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && passwordAuth()}
            />
            <button
              onClick={passwordAuth}
              disabled={busy || !email || !password}
              className="btn-primary mt-4 w-full py-3"
            >
              {busy ? "Please wait…" : pwMode === "signin" ? "Sign in" : "Create account"}
            </button>
            <div className="mt-3 flex items-center justify-between text-sm">
              <button
                onClick={() => { setPwMode(pwMode === "signin" ? "signup" : "signin"); setError(null); }}
                className="text-slate-600 dark:text-slate-300 hover:text-brand-600 cursor-pointer"
              >
                {pwMode === "signin" ? "New here? Create account" : "Have an account? Sign in"}
              </button>
              <button
                onClick={() => { setMethod("code"); setError(null); }}
                className="text-slate-600 dark:text-slate-300 hover:text-brand-600 cursor-pointer"
              >
                Use email code instead
              </button>
            </div>
          </>
        ) : step === "email" ? (
          <>
            <label className="label" htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              className="input"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendLink()}
            />
            <button onClick={sendLink} disabled={busy || !email} className="btn-primary mt-4 w-full py-3">
              {busy ? "Sending…" : "Email me a code"}
            </button>
            <div className="mt-3 text-sm">
              <button
                onClick={() => { setMethod("password"); setError(null); }}
                className="text-slate-600 dark:text-slate-300 hover:text-brand-600 cursor-pointer shrink-0"
              >
                Use a password instead
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              We sent a 6-digit code and a magic link to <strong>{email}</strong>.
            </p>
            {message && (
              <p className="mt-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm text-slate-600 dark:text-slate-300">
                {message}
              </p>
            )}
            <label className="label mt-4" htmlFor="code">Enter code</label>
            <input
              id="code"
              inputMode="numeric"
              maxLength={6}
              className="input text-center text-xl tracking-[0.5em] font-bold"
              placeholder="••••••"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              onKeyDown={(e) => e.key === "Enter" && verify()}
            />
            <button onClick={verify} disabled={busy || code.length !== 6} className="btn-primary mt-4 w-full py-3">
              {busy ? "Verifying…" : "Verify & sign in"}
            </button>
            <div className="mt-3 flex items-center justify-between text-sm">
              <button onClick={() => setStep("email")} className="text-slate-600 dark:text-slate-300 hover:text-brand-600 cursor-pointer">
                ← Use a different email
              </button>
              <button
                onClick={sendLink}
                disabled={busy || resendIn > 0}
                className="text-slate-500 hover:text-brand-600 disabled:hover:text-slate-500 cursor-pointer disabled:cursor-default"
              >
                {resendIn > 0 ? `Resend code (${resendIn}s)` : "Resend code"}
              </button>
            </div>
          </>
        )}
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
