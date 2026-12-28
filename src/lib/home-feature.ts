import { articlePublicPath } from "@/lib/article-paths";
import { arenaSpotlightGuest } from "@/lib/arena-spotlight";

type FeatureShow = {
  slug: string;
  title: string;
  theme?: string | null;
  poster?: string | null;
  videoThumbnail?: string | null;
  airDate?: Date | null;
  createdAt: Date;
  guests?: Parameters<typeof arenaSpotlightGuest>[0] extends infer S
    ? S extends { guests?: infer G }
      ? G
      : never
    : never;
};

type FeatureArticle = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverImage: string;
  coverAlt?: string | null;
  coverFocus?: string | null;
  contentType: string;
  publishedAt: Date | null;
  category?: { name: string } | null;
};

export type HomeFeature = {
  kind: "show" | "article";
  label: string;
  title: string;
  text: string;
  href: string;
  action: string;
  image: string;
  imageAlt: string;
  imageFocus?: string;
  date: Date | null;
};

/** Accueil : la plus récente entre la dernière émission et la dernière actualité. */
export function pickHomeFeature(
  show: FeatureShow | null,
  article: FeatureArticle | null
): HomeFeature | null {
  const showDate = show ? show.airDate || show.createdAt : null;
  const showWins =
    show && (!article || !article.publishedAt || (showDate && showDate >= article.publishedAt));

  if (show && showWins) {
    const guest = arenaSpotlightGuest(show);
    return {
      kind: "show",
      label: "Arena Culture",
      title: show.title,
      text: [guest?.name, show.theme].filter(Boolean).join(" · "),
      href: `/arena-culture/emissions/${show.slug}`,
      action: "Regarder",
      image: show.videoThumbnail || show.poster || guest?.photo || "",
      imageAlt: guest?.name || show.title,
      date: showDate,
    };
  }

  if (!article) return null;
  return {
    kind: "article",
    label: article.category?.name || (article.contentType === "CHRONIQUE" ? "Chronique" : "Actualité"),
    title: article.title,
    text: article.excerpt,
    href: articlePublicPath(article.contentType, article.slug),
    action: "Lire l’article",
    image: article.coverImage,
    imageAlt: article.coverAlt?.trim() || article.title,
    imageFocus: article.coverFocus || undefined,
    date: article.publishedAt,
  };
}
