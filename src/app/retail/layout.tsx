import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree, JetBrains_Mono } from "next/font/google";

import { Toaster } from "@/retail/components/ui/sonner";

import "@/retail/styles/retail.css";

const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "OptiSource PK Retail", template: "%s · OptiSource PK Retail" },
  // Internal business app: keep every page out of search engines.
  robots: { index: false, follow: false },
};

/**
 * The retail app inside the shared root layout. Its styles are scoped to
 * `.retail-root`, so the wholesale `/shop` pages and the public site are unaffected.
 */
export default function RetailLayout({ children }: LayoutProps<"/retail">) {
  return (
    <div className={`retail-root ${figtree.variable} ${bricolage.variable} ${jetbrains.variable} min-h-dvh`}>
      {children}
      <Toaster position="top-center" theme="light" richColors closeButton />
    </div>
  );
}
