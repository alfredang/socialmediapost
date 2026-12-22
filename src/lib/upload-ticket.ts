// One-shot upload links for MCP clients. A remote MCP server can't read files on
// the caller's machine, so create_upload hands back a link the agent PUTs the
// file to, plus an upload_id to post with.
//
// The two signatures are separate on purpose: the link proves "may write this
// key until exp", the id proves "this key belongs to this account". Each is
// prefixed with its purpose so neither can stand in for the other, or for the
// read URLs in media-url.ts that platforms receive.

import { createHmac, timingSafeEqual } from "crypto";
import { mediaSigningKey } from "./session";
import { newUploadKey } from "./upload";
import { mediaExt } from "./media-stream";

export const UPLOAD_LINK_TTL_MS = 60 * 60 * 1000;

const sign = (purpose: string, ...parts: (string | number)[]) =>
  createHmac("sha256", mediaSigningKey()).update([purpose, ...parts].join("\n")).digest("base64url");

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function createUploadTicket(accountId: string, filename: string) {
  const key = newUploadKey(mediaExt(filename));
  const exp = Date.now() + UPLOAD_LINK_TTL_MS;
  return {
    uploadId: `${key}~${sign("owner", accountId, key)}`,
    path: `/api/mcp/upload/${key}?exp=${exp}&sig=${sign("write", key, exp)}`,
    expiresAt: new Date(exp),
  };
}

export function verifyUploadLink(key: string, exp: string | null, sig: string | null): boolean {
  if (!/^[0-9]+-[0-9a-f]+\.[a-z0-9]+$/.test(key) || !exp || !sig) return false;
  const ms = Number(exp);
  return Number.isFinite(ms) && Date.now() <= ms && same(sign("write", key, ms), sig);
}

/** The storage key behind an upload_id, or null when it isn't this account's. */
export function keyFromUploadId(accountId: string, uploadId: string): string | null {
  const [key, sig] = uploadId.split("~");
  if (!key || !sig) return null;
  return same(sign("owner", accountId, key), sig) ? key : null;
}
