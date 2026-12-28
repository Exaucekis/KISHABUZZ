import { BrandLogo } from "@/components/brand/BrandLogo";
import { FeaturedImageActions } from "@/components/content/FeaturedImageActions";
import { VideoEmbed } from "@/components/media/VideoEmbed";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { coverFocusStyle } from "@/lib/cover-focus";
import type { HomeFeature } from "@/lib/home-feature";
import { isDirectVideo, parseMediaEmbed, youtubeBackgroundSrc } from "@/lib/media";
import { cn, formatDate } from "@/lib/utils";

/** Haut de l'accueil : la dernière émission ou actualité, avec le visuel de fond choisi dans l'admin. */
export function HomeHero({
  tagline,
  feature,
  featureVideo,
  heroImage,
  heroVideo,
  heroAlt,
  imageEngagement,
}: {
  tagline: string;
  feature: HomeFeature | null;
  featureVideo?: { url: string; title: string; thumbnail?: string } | null;
  heroImage?: string;
  heroVideo?: string;
  heroAlt?: string;
  imageEngagement?: { likes: number; liked: boolean };
}) {
  const embed = heroVideo ? parseMediaEmbed(heroVideo) : null;
  const fileVideo = Boolean(heroVideo && isDirectVideo(heroVideo));
  const youtubeBg = embed?.provider === "youtube";
  const vimeoBg = embed?.provider === "vimeo";
  const imageBg = Boolean(heroImage && !fileVideo && !youtubeBg && !vimeoBg);
  const hasMedia = fileVideo || youtubeBg || vimeoBg || imageBg;

  return (
    <section className={cn("feature", hasMedia && "feature--media surface-dark")}>
      {!hasMedia && feature?.image ? (
        <div
          className="feature__backdrop"
          style={{ backgroundImage: `url(${JSON.stringify(feature.image)})` }}
          aria-hidden
        />
      ) : null}

      {hasMedia ? (
        <div className="absolute inset-0 z-[-2]">
          {imageBg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={heroImage} alt={heroAlt?.trim() || ""} className="hero-media" />
          ) : null}
          {fileVideo && heroVideo ? (
            <video
              className="hero-media"
              src={heroVideo}
              autoPlay
              muted
              loop
              playsInline
              poster={heroImage || undefined}
            />
          ) : null}
          {(youtubeBg || vimeoBg) && embed ? (
            <div className="hero-media-frame" aria-hidden>
              <iframe
                src={
                  youtubeBg
                    ? youtubeBackgroundSrc(embed.id)
                    : `${embed.src}?background=1&autoplay=1&muted=1&loop=1`
                }
                title=""
                allow="autoplay; encrypted-media"
                tabIndex={-1}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mx-auto max-w-7xl px-4 md:px-6">
        <div className="feature__grid">
          {featureVideo && feature?.kind === "show" ? (
            <div className="feature__visual feature__visual--video">
              <VideoEmbed
                url={featureVideo.url}
                title={featureVideo.title}
                poster={featureVideo.thumbnail || feature.image || undefined}
              />
            </div>
          ) : feature?.image ? (
            <div className="feature__visual">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={feature.image}
                alt={feature.imageAlt}
                className="absolute inset-0 h-full w-full object-cover"
                style={coverFocusStyle(feature.imageFocus)}
                fetchPriority="high"
                decoding="async"
              />
            </div>
          ) : (
            <div className="flex justify-center lg:order-2">
              <BrandLogo href={null} size="hero" priority />
            </div>
          )}

          <div className="min-w-0">
            <h1 className={feature ? "text-sm text-paper-muted" : "feature__title font-display"}>
              {feature ? "KISHA BUZZ, la" : "La"} révolution culturelle &amp; marketing
            </h1>
            {feature ? (
              <>
                <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="rounded bg-ember px-2 py-1 font-bold text-on-ember">À LA UNE</span>
                  <span className="font-semibold">{feature.label}</span>
                  {feature.date ? (
                    <span className="text-paper-muted">{formatDate(feature.date)}</span>
                  ) : null}
                </p>
                <h2 className="feature__title mt-4 font-display">{feature.title}</h2>
              </>
            ) : null}
            {feature?.text || !feature ? (
              <p className="mt-5 line-clamp-3 max-w-xl text-base leading-relaxed text-paper-muted md:text-lg">
                {feature ? feature.text : tagline}
              </p>
            ) : null}
            <div className="mt-7 flex flex-wrap gap-3">
              <ButtonLink href={feature?.href || "/arena-culture"}>
                {feature?.action || "Arena Culture"}
              </ButtonLink>
              <ButtonLink href="/contact" variant="secondary">
                Collaborer
              </ButtonLink>
            </div>
            {heroImage && imageEngagement ? (
              <div className="mt-6">
                <FeaturedImageActions
                  targetType="HOME_HERO"
                  targetId="main"
                  initialLikes={imageEngagement.likes}
                  initialLiked={imageEngagement.liked}
                  title="KISHA BUZZ"
                  path="/"
                  dark
                />
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
