import type { MetadataRoute } from "next";

/**
 * Web app manifest for installing the retail app to a phone or PC.
 * Served at /retail/manifest.webmanifest. Nested manifest.ts files are not
 * served by Next, so this is a route handler.
 */
const RETAIL_MANIFEST: MetadataRoute.Manifest = {
  name: "OptiSource PK Retail",
  short_name: "Retail",
  description: "Orders, stock and expenses for the OptiSource PK retail shop.",
  id: "/retail",
  start_url: "/retail",
  scope: "/retail/",
  display: "standalone",
  background_color: "#f1f4f8",
  theme_color: "#16294a",
  icons: [
    { src: "/icons/retail-192.png", sizes: "192x192", type: "image/png" },
    { src: "/icons/retail-512.png", sizes: "512x512", type: "image/png" },
    {
      src: "/icons/retail-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ],
};

export function GET(): Response {
  return Response.json(RETAIL_MANIFEST, {
    headers: { "Content-Type": "application/manifest+json" },
  });
}
