import { NextRequest, NextResponse } from "next/server";
import { MediaError, saveStream } from "@/lib/media-stream";
import { verifyUploadLink } from "@/lib/upload-ticket";

// PUT the raw file to a link from the MCP create_upload tool. The signed URL is
// the whole credential: it writes one file, once, within the hour.
export async function PUT(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const q = req.nextUrl.searchParams;
  if (!verifyUploadLink(key, q.get("exp"), q.get("sig"))) {
    return NextResponse.json({ success: false, error: "This upload link is invalid or has expired." }, { status: 403 });
  }
  try {
    const file = await saveStream(req.body, key, key);
    return NextResponse.json({ success: true, size: file.size, type: file.mime });
  } catch (err) {
    if (err instanceof MediaError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    console.error("[mcp] upload failed:", err);
    return NextResponse.json({ success: false, error: "The upload was interrupted. Create a new link and retry." }, { status: 500 });
  }
}
