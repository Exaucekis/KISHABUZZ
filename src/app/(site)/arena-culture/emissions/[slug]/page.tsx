import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { PageViews } from "@/components/content/PageViews";
import { ArenaShowEngagement } from "@/components/arena/ArenaShowEngagement";
import { ArenaShowGallery } from "@/components/arena/ArenaShowGallery";
import { ArenaVideoChannel } from "@/components/arena/ArenaVideoChannel";
import { getAiredShowOrder, getArenaShowEngagement, getShowBySlug } from "@/lib/data";
import { auth } from "@/lib/auth";
import { showNeighbors, showPhotos } from "@/lib/arena-show";
import { arenaSpotlightGuest } from "@/lib/arena-spotlight";
import { arenaShowVideo, videoPoster } from "@/lib/media";
import { arenaShowPlace, arenaTicketCta } from "@/lib/arena-calendar";
import { formatDate } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ video?: string | string[] }> };

export const dynamic = "force-dynamic";

/** Titre, vidéo et texte sur les mêmes bords. */
const FRAME = { maxWidth: "62rem", marginInline: "auto", paddingInline: "var(--ac-pad)" };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const show = await getShowBySlug(slug);
  if (!show) return { title: "Émission" };
  const guest = arenaSpotlightGuest(show);
  const requestedVideo = (await searchParams).video;
  const selectedVideo = typeof requestedVideo === "string" ? show.media.find((media) => media.id === requestedVideo && media.kind === "VIDEO") : null;
  const title = selectedVideo?.title || `${guest?.name || show.title} · Arena Culture`;
  const description = selectedVideo?.description || show.description || show.theme || guest?.profession || `Émission ${show.number} — Arena Culture`;
  const poster = videoPoster(selectedVideo?.url || arenaShowVideo(show), selectedVideo?.thumbnail || show.videoThumbnail) || show.poster;
  return {
    title,
    description,
    openGraph: poster ? { type: "website", title, description, images: [{ url: poster, alt: title }] } : undefined,
    twitter: poster ? { card: "summary_large_image", title, description, images: [poster] } : undefined,
  };
}

export default async function ArenaEmissionDetailPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const requestedVideo = (await searchParams).video;
  const show = await getShowBySlug(slug);
  if (!show) notFound();

  const [session, engagement, airedShows] = await Promise.all([
    auth(),
    getArenaShowEngagement(show.id),
    getAiredShowOrder(),
  ]);
  const { newer, older } = showNeighbors(airedShows, show.id);
  const personalizedEngagement = session?.user?.id
    ? await getArenaShowEngagement(show.id, session.user.id)
    : engagement;

  const guests = show.guests.map((g) => g.guest).filter((g) => g.visible !== false);
  const lead = arenaSpotlightGuest(show);
  const video = arenaShowVideo(show);
  const extraVideos = show.media.filter((m) => m.kind === "VIDEO" && m.url !== video);
  const playlist = video
    ? [
        { id: "main", title: show.title, description: show.description || show.theme, url: video, thumbnail: videoPoster(video, show.videoThumbnail) },
        ...extraVideos.map((media) => ({ id: media.id, title: media.title, description: media.description, url: media.url, thumbnail: videoPoster(media.url, media.thumbnail) })),
      ]
    : [];
  const images = [
    ...(show.poster ? [{ url: show.poster, label: "Affiche officielle" }] : []),
    // La requête donne les médias du plus récent au plus ancien ; les photos suivent l'ordre du formulaire.
    ...showPhotos(show.poster, [...show.media].reverse()).map((photo, index) => ({
      url: photo.url,
      label: photo.alt || `Photo ${index + 1} de l’émission`,
    })),
  ];
  const place = arenaShowPlace(show, show.event);
  const ticket = arenaTicketCta(show.event);

  return (
    <article>
      <header className="ac-intro" style={FRAME}>
        <p className="ac-kicker">
          {show.status === "SCHEDULED"
            ? "Prochain invité"
            : show.status === "PUBLISHED"
              ? "Nouvelle émission"
              : "Arena Culture"}
          {` · Épisode ${String(show.number).padStart(2, "0")}`}
          {show.season ? ` · Saison ${show.season.number} (${show.season.year})` : ""}
        </p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] md:text-5xl lg:text-6xl">
          {lead?.name || show.title}
        </h1>
        {show.theme || lead?.profession ? (
          <p className="mt-4 text-lg text-paper-muted md:text-xl">
            {show.theme || lead?.profession}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-3 text-sm text-paper-muted">
          {show.airDate ? (
            <span>
              {formatDate(show.airDate)}
              {show.airTime ? ` · ${show.airTime}` : ""}
            </span>
          ) : null}
          {place ? <span>{place}</span> : null}
          <PageViews kind="show" id={show.id} initial={show.views} />
        </div>
        {ticket ? (
          <div className="ac-cal-card__actions">
            <Link
              href={ticket.href}
              className={`ac-btn ${ticket.kind === "soldout" ? "ac-btn--ghost" : "ac-btn--primary"}`}
            >
              {ticket.label}
            </Link>
            <Link href="/arena-culture/calendrier" className="ac-btn ac-btn--ghost">
              Toutes les dates
            </Link>
          </div>
        ) : null}
      </header>

      {video ? (
        <div className="pt-4" style={FRAME}>
          <ArenaVideoChannel
            videos={playlist}
            showPath={`/arena-culture/emissions/${show.slug}`}
            initialVideoId={typeof requestedVideo === "string" ? requestedVideo : undefined}
          />
          {show.status !== "ARCHIVED" ? (
            <ArenaShowEngagement
              showId={show.id}
              initialLikes={personalizedEngagement.likes}
              initialLiked={personalizedEngagement.liked}
              initialComments={personalizedEngagement.comments}
              initialCommentsCount={personalizedEngagement.commentsCount}
            />
          ) : null}
        </div>
      ) : null}

      <div className="py-12" style={FRAME}>
        {show.description ? (
          <p className="max-w-3xl whitespace-pre-line text-lg leading-relaxed text-paper/85 md:text-xl">
            {show.description}
          </p>
        ) : null}

        {guests.length > 1 ? (
          <div className="mt-12">
            <h2 className="font-display text-2xl">Invités</h2>
            <ul className="mt-6 space-y-3">
              {guests.map((g) => (
                <li key={g.id}>
                  <p className="font-display text-xl">{g.name}</p>
                  {g.profession ? <p className="mt-1 text-sm text-paper-muted">{g.profession}</p> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <ArenaShowGallery images={images} />

        {newer || older ? (
          <nav className="mt-16 grid gap-3 sm:grid-cols-2" aria-label="Autres émissions">
            {older ? (
              <Link
                href={`/arena-culture/emissions/${older.slug}`}
                className="group rounded-lg bg-ink-2 p-5 focus-ring hover:bg-ink-3"
              >
                <span className="flex items-center gap-2 text-sm text-paper-muted">
                  <ArrowLeft className="h-4 w-4" aria-hidden />
                  Émission précédente
                </span>
                <span className="mt-1 block break-words font-display text-xl group-hover:text-arena-accent">
                  {older.title}
                </span>
              </Link>
            ) : null}
            {newer ? (
              <Link
                href={`/arena-culture/emissions/${newer.slug}`}
                className="group rounded-lg bg-ink-2 p-5 focus-ring hover:bg-ink-3 sm:col-start-2 sm:text-right"
              >
                <span className="flex items-center gap-2 text-sm text-paper-muted sm:justify-end">
                  Émission suivante
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </span>
                <span className="mt-1 block break-words font-display text-xl group-hover:text-arena-accent">
                  {newer.title}
                </span>
              </Link>
            ) : null}
          </nav>
        ) : null}

        <p className="mt-10">
          <Link
            href="/arena-culture/emissions"
            className="inline-flex min-h-11 items-center font-semibold text-arena-accent"
          >
            ← Toutes les émissions
          </Link>
        </p>
      </div>
    </article>
  );
}
