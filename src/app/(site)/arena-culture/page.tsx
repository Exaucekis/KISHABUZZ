import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Archive, ArrowRight, Handshake } from "lucide-react";
import { ArenaHero } from "@/components/arena/ArenaHero";
import { ArenaMediaRow } from "@/components/arena/ArenaMediaRow";
import { ArenaShowEngagement } from "@/components/arena/ArenaShowEngagement";
import { ShareButtons } from "@/components/content/ShareButtons";

import {
  getArenaHome,
  getArenaPhotoAlbums,
  getArenaStage,
  getArenaShowEngagement,
} from "@/lib/data";
import { arenaSpotlightGuest } from "@/lib/arena-spotlight";
import { formatDate } from "@/lib/utils";
import { auth } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Arena Culture",
  description:
    "Émissions, photos et archives — l'univers médiatique de KISHA BUZZ.",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function ArenaCulturePage() {
  await connection();
  const [home, stage, albums, session] = await Promise.all([
    getArenaHome(),
    getArenaStage(),
    getArenaPhotoAlbums(),
    auth(),
  ]);

  const headline = stage.headline;
  const spotlight = stage.announced;
  const guest = arenaSpotlightGuest(spotlight);
  const headlineGuest = arenaSpotlightGuest(headline);
  const spotlightEngagement = spotlight
    ? await getArenaShowEngagement(spotlight.id, session?.user?.id)
    : null;

  const heroPoster = home.hero.poster;

  const photoTiles = albums
    .map((album) => ({
      title: album.guestName || album.title,
      image: album.coverImage || album.photos[0]?.url || "",
      href: `/arena-culture/albums/${album.slug}`,
    }))
    .filter((tile) => tile.image)
    .slice(0, 6);

  return (
    <>
      <ArenaHero
        line1={home.hero.line1}
        line2={home.hero.line2}
        line3={home.hero.line3}
        description={home.hero.text}
        poster={heroPoster}
        spotlightTitle={headlineGuest?.name ?? guest?.name ?? undefined}
        spotlightHref={
          headline
            ? `/arena-culture/emissions/${headline.slug}`
            : spotlight
              ? `/arena-culture/emissions/${spotlight.slug}`
              : "/arena-culture/emissions"
        }
        ctaLabel={
          headline
            ? `Nouvelle émission · ${headlineGuest?.name || headline.title}`
            : spotlight
              ? `${home.spotlight.emptyLabel} · ${guest?.name || spotlight.title}`
              : "Voir les émissions"
        }
        shareTitle={headlineGuest?.name || guest?.name || "Arena Culture"}
        sharePath={
          headline
            ? `/arena-culture/emissions/${headline.slug}`
            : spotlight
              ? `/arena-culture/emissions/${spotlight.slug}`
              : "/arena-culture"
        }
      />

      <section className="ac-spotlight">
        <div className="ac-spotlight__grid">
          {spotlight?.poster || guest?.photo ? (
            <div className="ac-spotlight__visual">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={spotlight?.poster || guest?.photo || undefined}
                alt={guest?.name || spotlight?.title || "Prochain invité Arena Culture"}
                loading="lazy"
                decoding="async"
              />
            </div>
          ) : null}
          <div className="ac-spotlight__copy">
            <p className="ac-kicker">{home.spotlight.emptyLabel}</p>
            {spotlight ? (
              <>
                <h2>{guest?.name || spotlight.title}</h2>
                <p>
                  {[spotlight.theme, guest?.profession].filter(Boolean).join(" · ") ||
                    "Bientôt sur le plateau Arena Grand Culture."}
                  {spotlight.airDate
                    ? ` — ${formatDate(spotlight.airDate)}${spotlight.airTime ? ` · ${spotlight.airTime}` : ""}`
                    : ""}
                </p>
                <div className="ac-spotlight__actions">
                  <Link
                    href={`/arena-culture/emissions/${spotlight.slug}`}
                    className="ac-btn ac-btn--primary"
                  >
                    Voir l&apos;affiche
                  </Link>
                  <Link href="/arena-culture/emissions" className="ac-btn ac-btn--ghost">
                    {home.spotlight.emptySecondary}
                  </Link>
                </div>
                {spotlightEngagement ? (
                  <ArenaShowEngagement
                    showId={spotlight.id}
                    initialLikes={spotlightEngagement.likes}
                    initialLiked={spotlightEngagement.liked}
                    initialComments={spotlightEngagement.comments}
                    initialCommentsCount={spotlightEngagement.commentsCount}
                    compact
                  />
                ) : null}
                <div className="mt-4">
                  <ShareButtons
                    title={`Prochain invité · ${guest?.name || spotlight.title}`}
                    path={`/arena-culture/emissions/${spotlight.slug}`}
                    compact
                  />
                </div>
              </>
            ) : (
              <>
                <h2>{home.spotlight.emptyTitle}</h2>
                <p>{home.spotlight.emptyBody}</p>
                <div className="ac-spotlight__actions">
                  <Link href="/contact" className="ac-btn ac-btn--primary">
                    {home.spotlight.emptyCta}
                  </Link>
                  <Link href="/arena-culture/emissions" className="ac-btn ac-btn--ghost">
                    {home.spotlight.emptySecondary}
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      <ArenaMediaRow
        eyebrow="Galerie"
        title={home.photos.title}
        href="/arena-culture/photos"
        items={photoTiles}
        variant="square"
      />

      {/* Section Mémoire & Archives Redessinée Ultra-Premium */}
      <section className="mx-4 my-12 rounded-lg bg-[#17120b] px-6 py-12 text-center md:mx-6 md:py-20">

        <div className="relative z-10 mx-auto max-w-3xl">
          <p className="text-sm font-bold text-amber-400">{home.memory.eyebrow || "Archives"}</p>

          <h2 className="mt-4 font-display text-3xl font-extrabold text-white sm:text-4xl md:text-5xl">
            {home.memory.title || "La mémoire de l'Arena"}
          </h2>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">
            {home.memory.body || "Retrouvez l’ensemble des saisons, épisodes, visuels et grands moments déjà diffusés sur le plateau."}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/arena-culture/archives"
              className="group inline-flex items-center gap-2.5 min-h-12 rounded-lg bg-amber-500 px-7 py-3.5 text-base font-bold text-black transition-all"
            >
              <Archive className="h-4 w-4 text-black transition-transform group-hover:scale-110" />
              <span>{home.memory.cta || "Ouvrir les archives"}</span>
              <ArrowRight className="h-4 w-4 text-black transition-transform group-hover:translate-x-1" />
            </Link>

            <Link
              href="/contact"
              className="group inline-flex items-center gap-2 rounded-xl border border-white/20 bg-black/40 px-6 py-3.5 text-base font-bold text-white backdrop-blur-md transition-all hover:border-amber-400/40 hover:bg-white/10 hover:text-amber-300"
            >
              <Handshake className="h-4 w-4 text-amber-400 transition-transform group-hover:scale-110" />
              <span>{home.memory.secondary || "Collaborer"}</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
