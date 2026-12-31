import Image from "next/image";
import { FRAME_GALLERY } from "@/data/frame-gallery";

/**
 * A photo gallery of female frames. Shown on the Optical Frames page only; each
 * photo has its own alt text, and the grid reflows from one column on phones to
 * four on large screens.
 */
export function FrameGallery() {
  return (
    <section aria-labelledby="frame-gallery-heading" className="container-brand py-14">
      <h2 id="frame-gallery-heading" className="eyebrow text-navy-400">
        Female frames
      </h2>
      <p className="text-navy-600 mt-3 max-w-prose text-sm leading-relaxed">
        A selection of female frames from current stock. Ask us for the full
        range and its sizes.
      </p>
      <ul className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {FRAME_GALLERY.map((photo) => (
          <li
            key={photo.src}
            className="shadow-lift overflow-hidden rounded-2xl bg-white transition-transform duration-300 hover:-translate-y-1"
          >
            <Image
              src={photo.src}
              alt={photo.alt}
              width={1200}
              height={1200}
              sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
              className="h-auto w-full"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
