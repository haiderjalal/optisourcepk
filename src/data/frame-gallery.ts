/**
 * Frame photographs shown on the Optical Frames page, under "Female frames".
 * Each is a stock photo in public/frames/published.
 *
 * Photos showing a third-party brand name, on the frame or on the card, are
 * not listed here. Add a new photo only after checking it carries no brand name.
 */
export interface FrameGalleryPhoto {
  src: string;
  alt: string;
}

export const FRAME_GALLERY: readonly FrameGalleryPhoto[] = [
  { src: "/frames/published/female-01.webp", alt: "Two-tone yellow and brown acetate optical frame" },
  { src: "/frames/published/female-02.webp", alt: "Black square acetate optical frame" },
  { src: "/frames/published/female-03.webp", alt: "Two-tone black and grey acetate optical frame" },
  { src: "/frames/published/female-04.webp", alt: "Tortoiseshell acetate optical frame" },
  { src: "/frames/published/female-05.webp", alt: "Clear optical frame with blue multicolour rims" },
  { src: "/frames/published/female-06.webp", alt: "Two-tone orange and grey acetate optical frame" },
  { src: "/frames/published/female-07.webp", alt: "Clear round TR optical frame" },
  { src: "/frames/published/female-08.webp", alt: "Clear rectangular TR optical frame" },
];
