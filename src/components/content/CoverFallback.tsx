import Image from "next/image";

/** Visuel de remplacement quand un contenu n'a pas d'image. */
export function CoverFallback() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-ink-3">
      <Image
        src="/brand/kisha-buzz-logo.png"
        alt=""
        width={96}
        height={96}
        className="h-24 w-24 object-contain opacity-60"
      />
    </div>
  );
}
