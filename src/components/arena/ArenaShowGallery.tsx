"use client";

import { useState } from "react";
import { Lightbox } from "@/components/media/Lightbox";

export type ShowGalleryImage = { url: string; label: string };

/** Affiche officielle puis photos du déroulement ; un appui agrandit l'image. */
export function ArenaShowGallery({ images }: { images: ShowGalleryImage[] }) {
  const [index, setIndex] = useState<number | null>(null);
  if (!images.length) return null;

  return (
    <section aria-labelledby="galerie-emission" className="mt-14">
      <h2 id="galerie-emission" className="font-display text-2xl md:text-3xl">
        {images.length > 1 ? "En images" : images[0].label}
      </h2>
      <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {images.map((image, position) => (
          <li key={image.url}>
            <button
              type="button"
              className="group relative block aspect-[4/5] w-full cursor-pointer overflow-hidden rounded-lg bg-ink-3 focus-ring"
              onClick={() => setIndex(position)}
              aria-label={`Agrandir : ${image.label}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.url}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
              />
            </button>
          </li>
        ))}
      </ul>
      <Lightbox
        items={images.map((image) => ({ src: image.url, alt: image.label, title: image.label }))}
        index={index}
        onClose={() => setIndex(null)}
        onChange={setIndex}
      />
    </section>
  );
}
