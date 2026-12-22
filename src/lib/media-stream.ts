// Streams large media straight to uploads/. saveUploadedFile() buffers the whole
// multipart body in memory first, which a few concurrent marketing videos would
// turn into an out-of-memory restart.

import { createWriteStream } from "fs";
import { open, stat, unlink } from "fs/promises";
import path from "path";
import { Readable, Transform } from "stream";
import { pipeline } from "stream/promises";
import type { ReadableStream as NodeWebStream } from "stream/web";
import { ensureUploadDir, newUploadKey, sniffMediaKind, StoredFile, uploadPath } from "./upload";
import { safeFetch } from "./safe-fetch";

export const MAX_STREAM_BYTES = 1024 * 1024 * 1024; // 1 GB

export class MediaError extends Error {}

const tooBig = () => new MediaError(`That file is over the ${MAX_STREAM_BYTES / 1048576} MB limit.`);

export function mediaExt(name: string): string {
  const ext = path.extname(name).toLowerCase();
  return /^\.[a-z0-9]{1,5}$/.test(ext) ? ext : ".mp4";
}

async function detectMime(key: string): Promise<string> {
  const fh = await open(uploadPath(key), "r");
  try {
    const buf = Buffer.alloc(16);
    const { bytesRead } = await fh.read(buf, 0, 16, 0);
    const kind = sniffMediaKind(buf.subarray(0, bytesRead));
    const brand = buf.toString("latin1", 8, 12);
    // HEIC/AVIF photos share MP4's container signature but no network takes them.
    if (/^(hei|hev|mif|msf|avi)/.test(brand) && buf.toString("latin1", 4, 8) === "ftyp") {
      throw new MediaError("HEIC and AVIF images aren't supported. Export as JPEG or PNG.");
    }
    if (!kind || kind.startsWith("audio/")) {
      throw new MediaError("That isn't a video or image file. Use MP4, MOV, WebM, JPEG or PNG.");
    }
    return brand === "qt  " ? "video/quicktime" : kind;
  } finally {
    await fh.close();
  }
}

/** Describes a file already in uploads/, or null when it isn't there. */
export async function storedFileFor(key: string, name = key): Promise<StoredFile | null> {
  const info = await stat(uploadPath(key)).catch(() => null);
  if (!info?.isFile()) return null;
  return { path: key, name, size: info.size, mime: await detectMime(key) };
}

export async function saveStream(
  body: ReadableStream<Uint8Array> | null,
  name: string,
  key = newUploadKey(mediaExt(name))
): Promise<StoredFile> {
  if (!body) throw new MediaError("The upload was empty.");
  await ensureUploadDir();
  const dest = uploadPath(key);

  let total = 0;
  const cap = new Transform({
    transform(chunk, _enc, cb) {
      total += chunk.length;
      if (total > MAX_STREAM_BYTES) cb(tooBig());
      else cb(null, chunk);
    },
  });
  try {
    // "wx": an upload link writes once and can never replace an existing file.
    await pipeline(
      Readable.fromWeb(body as unknown as NodeWebStream),
      cap,
      createWriteStream(dest, { flags: "wx" })
    );
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") {
      throw new MediaError("This upload link was already used. Create a new one.");
    }
    await unlink(dest).catch(() => {});
    throw err;
  }
  try {
    return (await storedFileFor(key, name))!;
  } catch (err) {
    await unlink(dest).catch(() => {});
    throw err;
  }
}

/** Downloads a caller-supplied URL into uploads/ behind the SSRF guard. */
export async function importRemoteMedia(url: string): Promise<StoredFile> {
  const res = await safeFetch(url);
  if (!res.ok) throw new MediaError("Could not download the media URL. Check it opens without signing in.");
  if (Number(res.headers.get("content-length")) > MAX_STREAM_BYTES) throw tooBig();
  const name = path.posix.basename(new URL(url).pathname) || "video.mp4";
  return saveStream(res.body, name);
}
