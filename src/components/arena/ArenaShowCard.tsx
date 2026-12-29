import Link from "next/link";
import { Play, Tv } from "lucide-react";
import { arenaShowCover, arenaSpotlightGuest } from "@/lib/arena-spotlight";
import { formatDate } from "@/lib/utils";

type Show = {
  slug: string;
  title: string;
  theme: string;
  description: string;
  poster: string;
  videoThumbnail: string;
  airDate: Date | null;
  guests: { guest: { name: string; photo: string; profession: string; visible: boolean } }[];
};

export function ArenaShowCard({ show }: { show: Show }) {
  const guest = arenaSpotlightGuest(show);
  const name = guest?.name || show.title;
  const cover = show.poster || arenaShowCover(show);
  const summary = show.description || show.theme || guest?.profession || "";

  return (
    <article className="min-w-0">
      <Link href={`/arena-culture/emissions/${show.slug}`} className="group block focus-ring">
        <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-ink-3">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center">
              <Tv className="h-10 w-10 text-paper-muted" aria-hidden />
            </span>
          )}
          <span className="absolute bottom-3 left-3 grid h-11 w-11 place-items-center rounded-full bg-arena-accent text-black">
            <Play className="h-4 w-4 fill-current" aria-hidden />
          </span>
        </div>
        {show.airDate ? (
          <p className="mt-4 text-sm text-paper-muted">{formatDate(show.airDate)}</p>
        ) : null}
        <h2 className="mt-1 break-words font-display text-2xl leading-tight group-hover:text-arena-accent">
          {name}
        </h2>
        {summary ? <p className="mt-2 line-clamp-2 leading-relaxed text-paper-muted">{summary}</p> : null}
      </Link>
    </article>
  );
}
