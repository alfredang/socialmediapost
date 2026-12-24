import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { PublicHeader } from "@/components/PublicHeader";

// Sign-in screen: keep it out of Google's index (it inherited the landing
// page's title and was reported as "Duplicate without user-selected canonical").
export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: true },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader signIn={false} />
      {children}
      <Footer />
    </div>
  );
}
