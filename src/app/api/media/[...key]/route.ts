import { NextRequest, NextResponse } from "next/server";
import { createReadStream } from "fs";
import { stat } from "fs/promises";
import path from "path";
import { Readable } from "stream";
import { uploadDir } from "@/lib/upload";
import { verifyMediaSignature } from "@/lib/media-url";

const MIME: Record<string, string> = {
  ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
  ".gif": "image/gif", ".webp": "image/webp", ".pdf": "application/pdf",
};

// Serves files stored under uploads/, but only to a caller holding a signed,
// unexpired URL. This endpoint cannot require a session: Instagram, Facebook
// and Threads fetch these URLs from their own servers to pull the media, with
// no cookie. See lib/media-url.ts.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ key: string[] }> }
) {
  const { key } = await params;
  const rel = key.join("/");

  const q = req.nextUrl.searchParams;
  if (!verifyMediaSignature(rel, q.get("exp"), q.get("sig"))) {
    // Same response for missing, malformed, wrong and expired signatures, so
    // this can't be used to probe which files exist.
    return new NextResponse("Not found", { status: 404 });
  }

  const full = path.normalize(path.join(uploadDir(), rel));
  if (!full.startsWith(uploadDir())) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  const info = await stat(full).catch(() => null);
  if (!info?.isFile()) return new NextResponse("Not found", { status: 404 });

  const headers: Record<string, string> = {
    "content-type": MIME[path.extname(full).toLowerCase()] ?? "application/octet-stream",
    "accept-ranges": "bytes",
  };
  // Streamed, with ranges: Meta fetches large videos in pieces, and buffering a
  // whole file per request would exhaust memory.
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get("range") ?? "");
  let start = 0;
  let end = info.size - 1;
  if (range) {
    start = Number(range[1]);
    if (range[2]) end = Math.min(end, Number(range[2]));
    if (start > end) {
      return new NextResponse(null, { status: 416, headers: { "content-range": `bytes */${info.size}` } });
    }
    headers["content-range"] = `bytes ${start}-${end}/${info.size}`;
  }
  headers["content-length"] = String(Math.max(0, end - start + 1));
  if (info.size === 0) return new NextResponse(null, { headers });
  const body = Readable.toWeb(createReadStream(full, { start, end })) as unknown as ReadableStream;
  return new NextResponse(body, { status: range ? 206 : 200, headers });
}
