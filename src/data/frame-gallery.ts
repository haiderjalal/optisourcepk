/**
 * Frame photographs shown on the Optical Frames page. Each is a branded card in
 * public/frames/published, built from a studio photo of the stock.
 *
 * Photos showing a third-party brand name are not listed here. Add a new photo
 * only after checking it carries no brand name.
 */
export interface FrameGalleryPhoto {
  src: string;
  alt: string;
}

export const FRAME_GALLERY: readonly FrameGalleryPhoto[] = [
  { src: "/frames/published/frame-6-35-35pm-copy-1.webp", alt: "Tortoiseshell cat-eye optical frame on a display stand" },
  { src: "/frames/published/frame-6-35-35pm.webp", alt: "Tortoiseshell cat-eye optical frame, front view" },
  { src: "/frames/published/frame-6-39-52pm.webp", alt: "Clear acetate optical frame with orange temple detail" },
  { src: "/frames/published/frame-6-43-35pm.webp", alt: "Black metal-temple optical frame, side view" },
  { src: "/frames/published/frame-6-51-16pm-copy-1.webp", alt: "Pink and tortoiseshell optical frame, side view" },
  { src: "/frames/published/frame-6-52-55pm-copy-1.webp", alt: "Pink translucent optical frame, side view" },
  { src: "/frames/published/frame-6-53-59pm.webp", alt: "Black round optical frame with thin metal temples" },
];
