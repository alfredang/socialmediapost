import { requireSessionAccount } from "@/lib/session";
import { db } from "@/lib/db";
import { VideoClient } from "./video-client";

export const metadata = { title: "Post a video" };
export const dynamic = "force-dynamic";

export default async function VideoPage() {
  const account = await requireSessionAccount();
  const profiles = await db.profile.findMany({
    where: { accountId: account.id },
    include: { socialAccounts: true },
    orderBy: { createdAt: "asc" },
  });
  return (
    <VideoClient
      profiles={profiles.map((p) => ({
        id: p.id,
        name: p.name,
        accounts: p.socialAccounts.map((a) => ({ platform: a.platform, handle: a.handle, status: a.status })),
      }))}
    />
  );
}
