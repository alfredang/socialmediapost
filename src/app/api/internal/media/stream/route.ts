import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/internal-auth";
import { MediaError, saveStream } from "@/lib/media-stream";

// POST ?name=clip.mp4 with the raw file as the body. Streams to disk, unlike the
// multipart /api/internal/media route, so large videos don't sit in memory.
export async function POST(req: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  const name = (req.nextUrl.searchParams.get("name") ?? "video.mp4").slice(0, 200);
  try {
    return NextResponse.json({ success: true, media: await saveStream(req.body, name) });
  } catch (err) {
    if (err instanceof MediaError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    console.error("[media] stream upload failed:", err);
    return NextResponse.json({ success: false, error: "The upload was interrupted. Try again." }, { status: 500 });
  }
}
