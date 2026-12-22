import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/internal-auth";
import { fetchCreatorInfo } from "@/lib/tiktok";
import { ensureFreshToken } from "@/lib/token-refresh";
import { TokenExpiredError } from "@/lib/oauth-errors";

// GET ?profileId= — who will post, and which audiences and interactions TikTok
// allows them right now. TikTok requires the composer to show this.
export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  const account = await db.socialAccount.findFirst({
    where: {
      platform: "tiktok",
      profileId: req.nextUrl.searchParams.get("profileId") ?? "",
      profile: { accountId: auth },
    },
  });
  if (!account?.accessToken) {
    return NextResponse.json({ success: false, error: "TikTok isn't connected to this profile" }, { status: 404 });
  }
  try {
    const fresh = await ensureFreshToken(account);
    const c = await fetchCreatorInfo(fresh.accessToken!);
    return NextResponse.json({
      success: true,
      creator: {
        nickname: c.creator_nickname || account.handle,
        username: c.creator_username ?? null,
        privacyOptions: c.privacy_level_options ?? [],
        commentDisabled: Boolean(c.comment_disabled),
        duetDisabled: Boolean(c.duet_disabled),
        stitchDisabled: Boolean(c.stitch_disabled),
        maxSeconds: c.max_video_post_duration_sec ?? null,
      },
    });
  } catch (err) {
    const error =
      err instanceof TokenExpiredError
        ? "TikTok needs you to sign in again. Reconnect it on the Users page."
        : err instanceof Error
          ? err.message
          : "TikTok didn't respond";
    return NextResponse.json({ success: false, error }, { status: 502 });
  }
}
