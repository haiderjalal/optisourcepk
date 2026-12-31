/**
 * Frame photographs shown on the Optical Frames page, under "Female frames".
 * Each is a stock photo in public/frames/published.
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
  { src: "/frames/published/female-09.webp", alt: "Black optical frame with silver temples" },
  { src: "/frames/published/female-10.webp", alt: "Pink translucent optical frame with patterned temples" },
  { src: "/frames/published/female-11.webp", alt: "Brown rectangular acetate optical frame" },
  { src: "/frames/published/female-12.webp", alt: "Pink optical frame with crystal temple detail" },
  { src: "/frames/published/female-13.webp", alt: "Pink translucent square optical frame" },
  { src: "/frames/published/female-14.webp", alt: "Matte black round optical frame" },
  { src: "/frames/published/female-15.webp", alt: "Tortoiseshell and burgundy cat-eye optical frame" },
  { src: "/frames/published/female-16.webp", alt: "Green tortoiseshell optical frame" },
  { src: "/frames/published/female-17.webp", alt: "Pink round optical frame" },
  { src: "/frames/published/female-18.webp", alt: "Clear rectangular optical frame with black temples" },
];
