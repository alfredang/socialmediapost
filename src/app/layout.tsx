import type { Metadata } from "next";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const grotesk = Space_Grotesk({
  variable: "--font-grotesk",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jbmono = JetBrains_Mono({
  variable: "--font-jbmono",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

// Production origin. Used for absolute canonical / OG URLs; the env var lets a
// staging build point elsewhere.
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://socialmediapost.tertiaryinfotech.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // "./" resolves to each route's own path with the query string dropped, so
  // every page self-canonicalises (GSC "Duplicate without user-selected
  // canonical" was raised for pages that had no canonical at all).
  alternates: { canonical: "./" },
  title: {
    default: "LahLah Post: post one video to YouTube, Instagram and TikTok",
    template: "%s · LahLah Post",
  },
  description:
    "Add a video once and publish it to YouTube, Instagram, TikTok and more. Schedule it, post from Claude or Codex, or use one API call.",
  keywords: [
    "social media API", "post to all platforms", "social media scheduler",
    "social media automation", "TikTok API", "Instagram API", "YouTube API",
  ],
  openGraph: {
    title: "LahLah Post: post one video to YouTube, Instagram and TikTok",
    description: "Upload once, publish everywhere. Scheduling, analytics and whitelabel included.",
    type: "website",
    siteName: "LahLah Post",
  },
};

// Light by default; dark only when the visitor picked it with the toggle. The key
// is versioned so choices saved while dark was the default don't carry over.
const themeScript = `(function(){try{var t=localStorage.getItem("sp-theme-v2");if(t==="dark"){document.documentElement.classList.add("dark")}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${grotesk.variable} ${jbmono.variable} antialiased min-h-screen flex flex-col`}>
        {children}
      </body>
    </html>
  );
}
