import { createSign, randomBytes } from "crypto";
import nodemailer from "nodemailer";

// Auth email delivery. Every configured transport is tried in priority order,
// falling back to the next on failure, so one broken provider no longer takes
// down sign-in:
//   1. Gmail service account — GMAIL_SERVICE_ACCOUNT_KEY (the downloaded JSON
//      key file) + GMAIL_SENDER (the Workspace mailbox to send as). Requires
//      domain-wide delegation for https://www.googleapis.com/auth/gmail.send.
//      Unlike an app password, this survives mailbox password changes.
//   2. Brevo HTTP API  — set BREVO_API_KEY (+ MAIL_FROM with a verified sender)
//   3. SMTP            — set SMTP_HOST, SMTP_PORT (587), SMTP_USER, SMTP_PASS,
//                        SMTP_SECURE ("true" for 465)
//   4. None set        — dev mode: request-otp returns the code in the response.
// MAIL_FROM (or legacy SMTP_FROM) formats the sender: `Name <email@domain>`.

export function emailConfigured(): boolean {
  return TRANSPORTS.some((t) => t.configured());
}

function sender(fallbackEmail?: string): { name: string; email: string } {
  const raw = process.env.MAIL_FROM || process.env.SMTP_FROM || "";
  const m = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim() || "LahLah Post", email: m[2].trim() };
  if (raw.includes("@")) return { name: "LahLah Post", email: raw.trim() };
  return { name: "LahLah Post", email: fallbackEmail ?? "no-reply@socialpost.local" };
}

function otpTemplate(code: string, magicLink: string) {
  return {
    subject: `${code} is your LahLah Post sign-in code`,
    text: [
      `Your LahLah Post sign-in code is: ${code}`,
      "",
      `Or sign in with one click: ${magicLink}`,
      "",
      "The code and link expire in 10 minutes. If you didn't request this, you can ignore this email.",
    ].join("\n"),
    html: `
<div style="margin:0 auto;max-width:480px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a;padding:32px 24px">
  <div style="text-align:center;margin-bottom:24px">
    <span style="display:inline-block;background:#1d5bf0;color:#fff;font-weight:800;font-size:18px;border-radius:12px;padding:10px 16px">LahLah Post</span>
  </div>
  <h1 style="font-size:20px;text-align:center;margin:0 0 8px">Your sign-in code</h1>
  <p style="font-size:14px;color:#475569;text-align:center;margin:0 0 24px">
    Enter this code on the sign-in page. It expires in 10 minutes.
  </p>
  <div style="text-align:center;margin-bottom:24px">
    <span style="display:inline-block;background:#eff5ff;border:1px solid #bfd6ff;border-radius:12px;padding:14px 28px;font-size:32px;font-weight:800;letter-spacing:0.35em;color:#1d5bf0">${code}</span>
  </div>
  <div style="text-align:center;margin-bottom:24px">
    <a href="${magicLink}" style="display:inline-block;background:#1d5bf0;color:#fff;text-decoration:none;font-weight:600;font-size:14px;border-radius:10px;padding:12px 24px">Or sign in with one click</a>
  </div>
  <p style="font-size:12px;color:#94a3b8;text-align:center;margin:0">
    If you didn't request this, you can safely ignore this email.
  </p>
</div>`,
  };
}

// ---------------------------------------------------------------------------
// Gmail API via service account (domain-wide delegation)

type ServiceAccountKey = { client_email: string; private_key: string };

function gmailKey(): ServiceAccountKey | null {
  const raw = process.env.GMAIL_SERVICE_ACCOUNT_KEY;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed.client_email === "string" && typeof parsed.private_key === "string") {
      return parsed;
    }
  } catch {
    // fall through
  }
  return null;
}

// One token per (service account, impersonated mailbox), reused until expiry.
let gmailToken: { key: string; token: string; expiresAt: number } | null = null;

async function gmailAccessToken(sa: ServiceAccountKey, sendAs: string): Promise<string> {
  const cacheKey = `${sa.client_email}:${sendAs}`;
  if (gmailToken && gmailToken.key === cacheKey && Date.now() < gmailToken.expiresAt - 60_000) {
    return gmailToken.token;
  }

  const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url({ alg: "RS256", typ: "JWT" })}.${b64url({
    iss: sa.client_email,
    sub: sendAs, // the delegated mailbox — this is what domain-wide delegation authorizes
    scope: "https://www.googleapis.com/auth/gmail.send",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(sa.private_key).toString("base64url");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // unauthorized_client here almost always means domain-wide delegation is
    // missing or lists a different scope than gmail.send.
    throw new Error(`Gmail token: ${data.error_description ?? data.error ?? res.statusText}`);
  }
  gmailToken = {
    key: cacheKey,
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
  return data.access_token;
}

function mimeMessage(
  from: { name: string; email: string },
  to: string,
  subject: string,
  text: string,
  html: string
): string {
  const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64").replace(/(.{76})/g, "$1\r\n");
  const word = (s: string) => `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`;
  const boundary = `=_sp_${randomBytes(12).toString("hex")}`;
  return [
    `From: ${word(from.name)} <${from.email}>`,
    `To: ${to}`,
    `Subject: ${word(subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(text),
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(html),
    `--${boundary}--`,
    "",
  ].join("\r\n");
}

async function sendViaGmail(to: string, subject: string, text: string, html: string) {
  const sa = gmailKey();
  if (!sa) {
    throw new Error(
      "GMAIL_SERVICE_ACCOUNT_KEY is not a valid service-account JSON key (needs client_email and private_key)"
    );
  }
  const sendAs = process.env.GMAIL_SENDER!.trim();
  const token = await gmailAccessToken(sa, sendAs);
  // Gmail rewrites a From the mailbox doesn't own, so default to the mailbox
  // itself rather than any SMTP_USER-derived address.
  const raw = Buffer.from(mimeMessage(sender(sendAs), to, subject, text, html)).toString("base64url");
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ raw }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(`Gmail send: ${data.error?.message ?? res.statusText}`);
  }
}

// ---------------------------------------------------------------------------

async function sendViaBrevo(to: string, subject: string, text: string, html: string) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": process.env.BREVO_API_KEY!,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender: sender(process.env.SMTP_USER),
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(`Brevo: ${data.message ?? res.statusText}`);
  }
}

async function sendViaSmtp(to: string, subject: string, text: string, html: string) {
  const port = Number(process.env.SMTP_PORT ?? 587);
  const from = sender(process.env.SMTP_USER);
  await nodemailer
    .createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE === "true" || port === 465,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    })
    .sendMail({ from: `"${from.name}" <${from.email}>`, to, subject, text, html });
}

type Transport = {
  name: string;
  configured: () => boolean;
  send: (to: string, subject: string, text: string, html: string) => Promise<void>;
};

const TRANSPORTS: Transport[] = [
  {
    name: "Gmail service account",
    configured: () => Boolean(process.env.GMAIL_SERVICE_ACCOUNT_KEY && process.env.GMAIL_SENDER),
    send: sendViaGmail,
  },
  { name: "Brevo", configured: () => Boolean(process.env.BREVO_API_KEY), send: sendViaBrevo },
  { name: "SMTP", configured: () => Boolean(process.env.SMTP_HOST), send: sendViaSmtp },
];

export async function sendOtpEmail(to: string, code: string, magicLink: string) {
  const { subject, text, html } = otpTemplate(code, magicLink);
  return sendMail(to, subject, text, html);
}

// Tries every configured transport in priority order and returns the name of
// the one that delivered. Throws only when ALL of them fail, with each
// transport's error in the message so the admin test button shows the real
// causes instead of a generic failure.
export async function sendMail(to: string, subject: string, text: string, html: string): Promise<string> {
  const available = TRANSPORTS.filter((t) => t.configured());
  if (!available.length) {
    throw new Error(
      "No email transport configured — set up a Gmail service account, BREVO_API_KEY, or SMTP_HOST"
    );
  }
  const failures: string[] = [];
  for (const transport of available) {
    try {
      await transport.send(to, subject, text, html);
      return transport.name;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[mail] ${transport.name} failed, trying next transport:`, message);
      failures.push(`${transport.name}: ${message}`);
    }
  }
  throw new Error(`All email transports failed — ${failures.join(" | ")}`);
}
