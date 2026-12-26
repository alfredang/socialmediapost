import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow the dev server's client resources (HMR, chunks) to load when the app
  // is reached through an ngrok tunnel. Without this, Next.js blocks the
  // cross-origin dev requests and client components never hydrate.
  allowedDevOrigins: ["*.ngrok-free.dev", "dweeb-unnoticed-gaming.ngrok-free.dev"],
  async headers() {
    // Search Console listed fonts, icons and the manifest as "Crawled -
    // currently not indexed" on the tertiaryinfotech.com domain property.
    // noindex moves them out of that report; browsers are unaffected. 2026-12-03.
    const noindex = [{ key: "X-Robots-Tag", value: "noindex" }];
    return [
      { source: "/_next/static/:path*", headers: noindex },
      { source: "/favicon.ico", headers: noindex },
      { source: "/manifest.webmanifest", headers: noindex },
      { source: "/manifest.json", headers: noindex },
      // A framed consent page could be clickjacked into granting access.
      { source: "/oauth/:path*", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" }, { key: "X-Frame-Options", value: "DENY" }] },
    ];
  },
};

export default nextConfig;
