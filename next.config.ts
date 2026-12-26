import type { NextConfig } from "next";

/**
 * Headers every response carries.
 *
 * Framing is blocked on every route, not only the back-office: the public
 * inquiry form is a page a visitor can be tricked into submitting if another
 * site embeds it. A full Content-Security-Policy is deliberately not set here —
 * it needs a per-request nonce, which would stop the marketing pages from being
 * prerendered. See docs/architecture.md.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(self), geolocation=(), payment=()",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  // No Flash or PDF-reader cross-domain policy file may widen access to this site.
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  // Another site cannot hold a handle to this window across a navigation. Same-
  // origin popups keep working, so the back-office print preview is unaffected.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  // HTTPS only for two years. No includeSubDomains: that would pin every
  // subdomain too, and this change should not reach beyond the site itself.
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
];

const nextConfig: NextConfig = {
  // Off: the React Compiler roughly doubled peak build memory (about 4.9 GB to
  // 2.2 GB on a local build), which the Hostinger build container could not sustain.
  reactCompiler: false,
  // gzip and brotli on every response (also the default; set so it is explicit).
  compress: true,
  // Images are sent as AVIF or WebP when the browser accepts them (much smaller than JPEG/PNG),
  // and optimised copies are kept for a day.
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 86400,
  },
  // Not advertised to attackers.
  poweredByHeader: false,
  // Loaded from node_modules at runtime, not bundled: @react-pdf/renderer loads
  // its own WebAssembly and font data, which breaks when Next bundles it.
  serverExternalPackages: ["@react-pdf/renderer"],
  experimental: {
    // The generated Tailwind sheet is small. Inlining it removes the extra
    // render-blocking request on a visitor's first page load.
    inlineCss: true,
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Static images and fonts are the same for every visitor and rarely change:
      // cache them in the browser and on the CDN for a day, then serve stale while refetching.
      {
        source: "/:file(.*\\.(?:png|jpe?g|webp|avif|svg|ico|woff2))",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
