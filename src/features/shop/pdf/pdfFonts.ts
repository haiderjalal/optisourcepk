import "server-only";

import path from "node:path";

import { Font } from "@react-pdf/renderer";

/**
 * The font every back-office and retail PDF is set in.
 *
 * Geist is bundled in `public/fonts`, so PDFs do not depend on the built-in
 * Helvetica/Times files that `pdfkit` loads from `node_modules`. Those files
 * were missing on the Hostinger deployment and every PDF failed to render.
 */
export const PDF_FONT_FAMILY = "Geist";

const FONT_DIR = path.join(process.cwd(), "public", "fonts");

Font.register({
  family: PDF_FONT_FAMILY,
  fonts: [
    { src: path.join(FONT_DIR, "Geist-Regular.ttf"), fontWeight: "normal" },
    { src: path.join(FONT_DIR, "Geist-Bold.ttf"), fontWeight: "bold" },
  ],
});
