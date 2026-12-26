import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";

import fontkit from "@pdf-lib/fontkit";
import {
  PDFDocument,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  rgb,
} from "pdf-lib";

/**
 * A small drawing surface over pdf-lib: A4 pages, text with wrapping and
 * alignment, rules, images and a footer.
 *
 * Positions are measured from the top-left of the page, the way a layout is
 * read, and converted to PDF coordinates here so no caller has to.
 *
 * Fonts are the bundled Geist files in `public/fonts`, read once per process.
 * pdf-lib's own standard fonts are not used: they ship as data inside the
 * library, but Geist keeps every PDF in the same typeface as the site.
 */

/** A4 in PostScript points. */
/** A4 portrait in PostScript points. Landscape swaps the two. */
export const PAGE_WIDTH = 595.28;
export const PAGE_HEIGHT = 841.89;

export type PageSize = "A4" | "A5";
export type PageOrientation = "portrait" | "landscape";

export interface PageOptions {
  size?: PageSize;
  orientation?: PageOrientation;
}

/** Points for each size, portrait. */
const PAGE_DIMENSIONS: Record<PageSize, { width: number; height: number }> = {
  A4: { width: PAGE_WIDTH, height: PAGE_HEIGHT },
  A5: { width: 419.53, height: 595.28 },
};
export const MARGIN_X = 24;
export const MARGIN_TOP = 24;
/** Kept clear at the foot of each page for the footer. */
export const MARGIN_BOTTOM = 40;

/** Space between baselines, as a multiple of the font size. */
const LEADING = 1.25;

const FONT_DIR = path.join(process.cwd(), "public", "fonts");

let fontFiles: Promise<{ regular: Uint8Array; bold: Uint8Array }> | undefined;

function loadFontFiles(): Promise<{ regular: Uint8Array; bold: Uint8Array }> {
  fontFiles ??= Promise.all([
    readFile(path.join(FONT_DIR, "Geist-Regular.ttf")),
    readFile(path.join(FONT_DIR, "Geist-Bold.ttf")),
  ]).then(([regular, bold]) => ({
    regular: new Uint8Array(regular),
    bold: new Uint8Array(bold),
  }));
  return fontFiles;
}

export type Align = "left" | "right" | "center";

export type Ink = ReturnType<typeof rgb>;

export interface TextStyle {
  font: PDFFont;
  size: number;
  color: Ink;
  align?: Align;
  opacity?: number;
}

/** `#0f2741` to an rgb colour. */
export function ink(hex: string): Ink {
  const digits = hex.replace("#", "");
  const channel = (start: number): number =>
    parseInt(digits.slice(start, start + 2), 16) / 255;
  return rgb(channel(0), channel(2), channel(4));
}

/** The vertical space one line of text takes at a given size. */
export function lineHeight(size: number): number {
  return size * LEADING;
}

/**
 * Break text into lines that fit `maxWidth`. Words are never split; a word
 * wider than the box is left whole and runs past its edge.
 */
export function wrapText(
  value: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  for (const paragraph of value.split("\n")) {
    let current = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = current ? `${current} ${word}` : word;
      if (!current || font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    lines.push(current);
  }
  return lines;
}

export class PdfCanvas {
  readonly regular: PDFFont;
  readonly bold: PDFFont;

  private readonly pages: { page: PDFPage; footer: string }[] = [];
  private footer = "";
  /** Size of the current page. A4 portrait until a page says otherwise. */
  private pageWidth = PAGE_WIDTH;
  private pageHeight = PAGE_HEIGHT;
  private pageOptions: Required<PageOptions> = { size: "A4", orientation: "portrait" };
  /** Distance from the top of the current page to the next free line. */
  top = MARGIN_TOP;

  private constructor(
    private readonly doc: PDFDocument,
    regular: PDFFont,
    bold: PDFFont,
  ) {
    this.regular = regular;
    this.bold = bold;
  }

  static async create(meta: { title: string; author: string }): Promise<PdfCanvas> {
    const files = await loadFontFiles();
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    const regular = await doc.embedFont(files.regular, { subset: true });
    const bold = await doc.embedFont(files.bold, { subset: true });
    doc.setTitle(meta.title);
    doc.setAuthor(meta.author);
    doc.setCreator(meta.author);
    return new PdfCanvas(doc, regular, bold);
  }

  /** Width of the printable area between the margins. */
  get width(): number {
    return this.pageWidth - 2 * MARGIN_X;
  }

  get left(): number {
    return MARGIN_X;
  }

  get right(): number {
    return this.pageWidth - MARGIN_X;
  }

  /** Height of the current page. */
  get height(): number {
    return this.pageHeight;
  }

  /** Footer text printed on every page started from now on. */
  setFooter(text: string): void {
    this.footer = text;
  }

  /**
   * Start a new page. The top of the page is the next free line. A4 portrait
   * unless asked otherwise; every measure above follows the page it is on.
   */
  addPage(options: PageOptions = {}): PDFPage {
    const pageOptions: Required<PageOptions> = {
      size: options.size ?? "A4",
      orientation: options.orientation ?? "portrait",
    };
    const dimensions = PAGE_DIMENSIONS[pageOptions.size];
    const [width, height] =
      pageOptions.orientation === "landscape"
        ? [dimensions.height, dimensions.width]
        : [dimensions.width, dimensions.height];
    this.pageOptions = pageOptions;
    const page = this.doc.addPage([width, height]);
    this.pages.push({ page, footer: this.footer });
    this.pageWidth = width;
    this.pageHeight = height;
    this.top = MARGIN_TOP;
    return page;
  }

  get page(): PDFPage {
    const current = this.pages[this.pages.length - 1];
    if (!current) throw new Error("PdfCanvas: no page has been started");
    return current.page;
  }

  /** Whether `height` more points fit above the footer on this page. */
  fits(height: number): boolean {
    return this.top + height <= this.pageHeight - MARGIN_BOTTOM;
  }

  /**
   * Start a new page when `height` would not fit. `onNewPage` runs after the
   * break, so a repeating table header can be drawn again.
   */
  ensure(height: number, onNewPage?: () => void): void {
    if (this.fits(height)) return;
    this.addPage(this.pageOptions);
    onNewPage?.();
  }

  /** Draw one line of text. `x` is the left, centre or right edge per `align`. */
  text(value: string, x: number, top: number, style: TextStyle): void {
    if (!value) return;
    const width = style.font.widthOfTextAtSize(value, style.size);
    const offset =
      style.align === "right" ? -width : style.align === "center" ? -width / 2 : 0;
    this.page.drawText(value, {
      x: x + offset,
      y: this.pageHeight - top - style.size,
      size: style.size,
      font: style.font,
      color: style.color,
      opacity: style.opacity,
    });
  }

  /**
   * Draw text wrapped to `width`, one line per `lineHeight`. Returns the height
   * it took, so the caller can place whatever comes next.
   */
  paragraph(
    value: string,
    x: number,
    width: number,
    top: number,
    style: TextStyle,
  ): number {
    const lines = wrapText(value, style.font, style.size, width);
    const anchor =
      style.align === "right"
        ? x + width
        : style.align === "center"
          ? x + width / 2
          : x;
    lines.forEach((line, index) =>
      this.text(line, anchor, top + index * lineHeight(style.size), style),
    );
    return lines.length * lineHeight(style.size);
  }

  /** How many lines `value` takes in a box `width` wide. */
  lineCount(value: string, font: PDFFont, size: number, width: number): number {
    return wrapText(value, font, size, width).length;
  }

  /** A filled rectangle with its top-left corner at (`x`, `top`). */
  rect(x: number, top: number, width: number, height: number, color: Ink): void {
    this.page.drawRectangle({
      x,
      y: this.pageHeight - top - height,
      width,
      height,
      color,
    });
  }

  /** A horizontal rule at `top`, from `x1` to `x2`. */
  hLine(x1: number, x2: number, top: number, thickness: number, color: Ink): void {
    this.page.drawLine({
      start: { x: x1, y: this.pageHeight - top },
      end: { x: x2, y: this.pageHeight - top },
      thickness,
      color,
    });
  }

  /** A vertical rule at `x`, from `top1` down to `top2`. */
  vLine(x: number, top1: number, top2: number, thickness: number, color: Ink): void {
    this.page.drawLine({
      start: { x, y: this.pageHeight - top1 },
      end: { x, y: this.pageHeight - top2 },
      thickness,
      color,
    });
  }

  /** Embed a PNG given as a `data:image/png;base64,…` URL. Null if it is not one. */
  async embedPngDataUrl(dataUrl: string | null): Promise<PDFImage | null> {
    const match = dataUrl?.match(/^data:image\/png;base64,(.+)$/);
    if (!match?.[1]) return null;
    return this.doc.embedPng(new Uint8Array(Buffer.from(match[1], "base64")));
  }

  /** Embed a PNG or JPEG from its bytes. */
  embedImage(data: Uint8Array, format: "png" | "jpg"): Promise<PDFImage> {
    return format === "png" ? this.doc.embedPng(data) : this.doc.embedJpg(data);
  }

  /** An image scaled to fit inside a `width` by `height` box at (`x`, `top`). */
  image(img: PDFImage, x: number, top: number, width: number, height: number): void {
    const scale = Math.min(width / img.width, height / img.height);
    const drawWidth = img.width * scale;
    const drawHeight = img.height * scale;
    this.page.drawImage(img, {
      x,
      y: this.pageHeight - top - drawHeight,
      width: drawWidth,
      height: drawHeight,
    });
  }

  /** Stamp the footer and page numbers on every page, then return the PDF bytes. */
  async finish(): Promise<Uint8Array> {
    const total = this.pages.length;
    const footerStyle = { font: this.regular, size: 6.5, color: ink("#5b6b84") };
    this.pages.forEach(({ page, footer }, index) => {
      const baseline = 18;
      const pageWidth = page.getWidth();
      page.drawText(footer, {
        x: MARGIN_X,
        y: baseline,
        size: footerStyle.size,
        font: footerStyle.font,
        color: footerStyle.color,
      });
      const label = `Page ${index + 1} of ${total}`;
      page.drawText(label, {
        x: pageWidth - MARGIN_X - footerStyle.font.widthOfTextAtSize(label, footerStyle.size),
        y: baseline,
        size: footerStyle.size,
        font: footerStyle.font,
        color: footerStyle.color,
      });
    });
    return this.doc.save();
  }
}
