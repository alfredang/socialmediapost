import { redirect } from "next/navigation";
import { getSessionAccount } from "@/lib/session";
import { Navbar } from "@/components/Navbar";
import { AppFooter } from "@/components/Footer";
import type { Metadata } from "next";

// Signed-in app screens: unauthenticated crawls redirect to /login, so keep the
// whole group out of the index.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const account = await getSessionAccount();
  if (!account) redirect("/login");

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar email={account.email} plan={account.plan} isAdmin={account.role === "admin"} />
      <div className="flex flex-1 flex-col lg:pl-60">
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-5 sm:px-6">{children}</main>
        <AppFooter />
      </div>
    </div>
  );
}
