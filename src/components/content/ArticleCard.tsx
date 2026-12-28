import Link from "next/link";
import { CoverFallback } from "@/components/content/CoverFallback";
import { imageAlt } from "@/lib/image-alt";
import { coverFocusStyle } from "@/lib/cover-focus";
import { formatDate } from "@/lib/utils";

type ArticleCardProps = {
  href: string;
  title: string;
  excerpt?: string;
  coverImage?: string;
  coverAlt?: string;
  coverFocus?: string;
  category?: string | null;
  date?: Date | string | null;
  author?: string;
};

export function ArticleCard({
  href,
  title,
  excerpt,
  coverImage,
  coverAlt,
  coverFocus,
  category,
  date,
  author,
}: ArticleCardProps) {
  return (
    <article className="group kb-card-motion min-w-0">
      <Link href={href} className="block focus-ring">
        <div className="relative aspect-square overflow-hidden rounded-lg bg-ink-3">
          {coverImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={coverImage}
              alt={imageAlt(coverAlt, title)}
              className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
              style={coverFocusStyle(coverFocus)}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
            />
          ) : (
            <CoverFallback />
          )}
        </div>
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-paper-muted">
            {category ? <span className="font-semibold text-ember-text">{category}</span> : null}
            {date ? <span>{formatDate(date)}</span> : null}
          </div>
          <h3 className="font-display text-xl leading-snug transition group-hover:text-ember-text md:text-2xl">
            {title}
          </h3>
          {excerpt ? (
            <p className="line-clamp-3 leading-relaxed text-paper-muted">{excerpt}</p>
          ) : null}
          {author ? <p className="text-sm text-paper-muted">Par {author}</p> : null}
        </div>
      </Link>
    </article>
  );
}
