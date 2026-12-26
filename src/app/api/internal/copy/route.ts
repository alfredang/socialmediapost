import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/internal-auth";
import { COPY_NETWORKS, CopyNetwork } from "@/lib/copy-rules";
import { writeCopy } from "@/lib/copywriter";

// POST { topic, details?, networks? } — titles and captions for the composer
// and the phone apps.
export async function POST(req: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  const body = await req.json().catch(() => ({}));
  const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 5000) : "";
  if (!topic) return NextResponse.json({ success: false, error: "Say what the video is about first" }, { status: 400 });
  const networks = Array.isArray(body.networks)
    ? COPY_NETWORKS.filter((n: CopyNetwork) => body.networks.includes(n))
    : [];
  const details = typeof body.details === "string" ? body.details.slice(0, 20_000) : "";
  return NextResponse.json({ success: true, ...(await writeCopy(auth, { topic, details, networks })) });
}
