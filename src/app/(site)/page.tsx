import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ArenaLogo } from "@/components/brand/ArenaLogo";
import { CoverFallback } from "@/components/content/CoverFallback";
import { DomainIcon } from "@/components/content/DomainIcon";
import { HomeHero } from "@/components/home/HomeHero";
import { ArtistRail } from "@/components/home/ArtistRail";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { PublicImage } from "@/components/media/PublicImage";
import { VideoEmbed } from "@/components/media/VideoEmbed";
import { getFeaturedImageEngagement, getHomePageData, getSpotlightArtistForShare } from "@/lib/data";
import { articlePublicPath } from "@/lib/article-paths";
import { arenaSpotlightGuest } from "@/lib/arena-spotlight";
import { coverFocusStyle } from "@/lib/cover-focus";
import { pickHomeFeature } from "@/lib/home-feature";
import { imageAlt } from "@/lib/image-alt";
import { formatDate, portfolioTypeLabel } from "@/lib/utils";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type HomePageProps = {
  searchParams: Promise<{ spotlight?: string | string[] }>;
};

export async function generateMetadata({ searchParams }: HomePageProps): Promise<Metadata> {
  const spotlight = (await searchParams).spotlight;
  const slug = typeof spotlight === "string" ? spotlight : "";
  if (!slug) return {};

  const artist = await getSpotlightArtistForShare(slug);
  if (!artist) return {};

  const title = `${artist.name} · ${artist.role}`;
  const description = `Découvrez ${artist.name}, artiste à la une sur KISHA BUZZ.`;
  const sharePath = `/?spotlight=${encodeURIComponent(artist.slug)}#artistes-a-la-une`;

  return {
    title,
    description,
    alternates: { canonical: sharePath },
    openGraph: {
      type: "website",
      locale: "fr_FR",
      title,
      description,
      url: sharePath,
      images: [{ url: artist.image, alt: artist.name }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [artist.image],
    },
  };
}

export default async function HomePage() {
  await connection();
  const session = await auth();
  const home = await getHomePageData(session?.user?.id);
  const {
    settings,
    feed,
    headlineShow,
    announcedShow,
    domains,
    galleryAlbums,
    featuredVideo,
    about,
    portfolio,
    partners,
    artists,
    arenaHome,
  } = home;
  const heroEngagement = settings.heroImage
    ? await getFeaturedImageEngagement("HOME_HERO", "main", session?.user?.id)
    : null;

  const feature = pickHomeFeature(headlineShow, feed[0] || null);
  const news = feature?.kind === "article" ? feed.slice(1) : feed;
  const [mainNews, ...otherNews] = news.slice(0, 4);
  const showInHero = feature?.kind === "show" && Boolean(featuredVideo?.slug) && featuredVideo?.slug === headlineShow?.slug;

  const guest = arenaSpotlightGuest(announcedShow);
  const nextGuestPoster = announcedShow?.poster || guest?.photo || "";
  const albums = galleryAlbums
    .map((album) => ({ ...album, cover: album.coverImage || album.photos[0]?.url || "" }))
    .filter((album) => album.cover);
  const telHref = `tel:${settings.phone.replace(/\s/g, "")}`;

  return (
    <>
      <HomeHero
        tagline={settings.tagline}
        feature={feature}
        featureVideo={showInHero ? featuredVideo : null}
        heroImage={settings.heroImage}
        heroVideo={settings.heroVideo}
        heroAlt={settings.heroAlt}
        imageEngagement={heroEngagement || undefined}
      />

      <ArtistRail artists={artists} signedIn={Boolean(session?.user?.id)} />

      {mainNews ? (
        <section id="actualites" className="scroll-mt-20 border-t border-line">
          <div className="mx-auto max-w-7xl px-4 py-14 md:px-6 md:py-24">
            <SectionHeading
              title="Derniers articles"
              description="Actualités, culture et chroniques signées KISHA BUZZ."
              link={{ href: "/publications", label: "Tout voir" }}
            />
            <div className={`mt-8 grid gap-10 md:mt-12 ${otherNews.length ? "lg:grid-cols-[1.35fr_1fr] lg:gap-14" : ""}`}>
              <Link href={articlePublicPath(mainNews.contentType, mainNews.slug)} className="group block min-w-0">
                <div className="relative aspect-square overflow-hidden rounded-lg bg-ink-3">
                  {mainNews.coverImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={mainNews.coverImage}
                      alt={imageAlt(mainNews.coverAlt, mainNews.title)}
                      className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                      style={coverFocusStyle(mainNews.coverFocus)}
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <CoverFallback />
                  )}
                </div>
                <p className="mt-5 flex flex-wrap gap-x-3 text-sm text-paper-muted">
                  {mainNews.category ? (
                    <span className="font-semibold text-ember-text">{mainNews.category.name}</span>
                  ) : null}
                  {mainNews.publishedAt ? <span>{formatDate(mainNews.publishedAt)}</span> : null}
                </p>
                <h3 className="mt-2 break-words font-display text-2xl leading-tight group-hover:text-ember-text md:text-4xl">
                  {mainNews.title}
                </h3>
                {mainNews.excerpt ? (
                  <p className="mt-3 line-clamp-3 max-w-2xl leading-relaxed text-paper-muted">{mainNews.excerpt}</p>
                ) : null}
              </Link>

              {otherNews.length ? (
                <ul className="divide-y divide-line border-y border-line lg:self-start">
                  {otherNews.map((article) => (
                    <li key={article.id}>
                      <Link
                        href={articlePublicPath(article.contentType, article.slug)}
                        className="group grid grid-cols-[6.5rem_1fr] items-center gap-4 py-5 sm:grid-cols-[9rem_1fr] sm:gap-6"
                      >
                        <div className="relative aspect-square overflow-hidden rounded-lg bg-ink-3">
                          {article.coverImage ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={article.coverImage}
                              alt=""
                              className="absolute inset-0 h-full w-full object-cover"
                              style={coverFocusStyle(article.coverFocus)}
                              loading="lazy"
                              decoding="async"
                            />
                          ) : (
                            <CoverFallback />
                          )}
                        </div>
                        <div className="min-w-0">
                          {article.publishedAt ? (
                            <p className="text-sm text-paper-muted">{formatDate(article.publishedAt)}</p>
                          ) : null}
                          <h3 className="mt-1 line-clamp-4 break-words font-display text-lg leading-snug group-hover:text-ember-text md:text-xl">
                            {article.title}
                          </h3>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      <section id="univers-arena" className="arena-band scroll-mt-16">
        <div className="mx-auto max-w-7xl px-4 py-14 md:px-6 md:py-24">
          <div className="grid items-center gap-10 md:grid-cols-[1.1fr_0.9fr] md:gap-16">
            <div className="min-w-0">
              <p className="eyebrow">
                {announcedShow ? `Arena Culture · ${arenaHome.spotlight.emptyLabel}` : arenaHome.explore.eyebrow}
              </p>
              <h2 className="mt-3 break-words font-display text-4xl leading-[1.04] md:text-6xl">
                {announcedShow ? guest?.name || announcedShow.title : arenaHome.explore.title}
              </h2>
              <p className="mt-5 max-w-xl leading-relaxed text-paper-muted md:text-lg">
                {announcedShow
                  ? [
                      announcedShow.theme,
                      guest?.profession,
                      announcedShow.airDate ? formatDate(announcedShow.airDate) : "",
                      announcedShow.airTime,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Prochain invité Arena Culture."
                  : arenaHome.hero.text}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink
                  href={announcedShow ? `/arena-culture/emissions/${announcedShow.slug}` : "/arena-culture"}
                >
                  {announcedShow ? "Voir l'affiche" : "Entrer dans Arena"}
                </ButtonLink>
                <ButtonLink href={announcedShow ? "/arena-culture" : "/contact"} variant="secondary">
                  {announcedShow ? "Entrer dans Arena" : arenaHome.spotlight.emptyCta}
                </ButtonLink>
              </div>
            </div>

            {nextGuestPoster ? (
              <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-ink-3">
                <PublicImage
                  src={nextGuestPoster}
                  alt={guest?.name || announcedShow?.title || "Prochain invité Arena Culture"}
                  fill
                  sizes="(max-width: 768px) 90vw, 40vw"
                  className="object-cover"
                />
              </div>
            ) : (
              <div className="hidden justify-center md:flex">
                <ArenaLogo href={null} size="lg" className="!h-auto !w-64" />
              </div>
            )}
          </div>

          {featuredVideo && !showInHero ? (
            <div className="mt-14 md:mt-20">
              <SectionHeading
                title={featuredVideo.title}
                description={featuredVideo.artistName || featuredVideo.description || undefined}
                link={{
                  href: featuredVideo.slug
                    ? `/arena-culture/emissions/${featuredVideo.slug}`
                    : "/arena-culture/emissions",
                  label: "Voir l’émission",
                }}
              />
              <div className="home-video mt-8">
                <VideoEmbed
                  url={featuredVideo.url}
                  title={featuredVideo.title}
                  poster={featuredVideo.thumbnail || undefined}
                />
              </div>
            </div>
          ) : null}

          {albums.length ? (
            <div className="mt-14 md:mt-20">
              <SectionHeading title="Galerie" link={{ href: "/arena-culture/photos", label: "Galerie Arena" }} />
              <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-3 lg:gap-6">
                {albums.map((album) => (
                  <Link key={album.slug} href={`/arena-culture/albums/${album.slug}`} className="group block min-w-0">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-ink-3">
                      <PublicImage
                        src={album.cover}
                        alt={album.guestName || album.title}
                        fill
                        sizes="(max-width: 1024px) 45vw, 30vw"
                        className="object-cover transition duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                    <h3 className="mt-3 break-words font-display text-lg group-hover:text-ember-text md:text-2xl">
                      {album.guestName || album.title}
                    </h3>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {portfolio.length ? (
        <section className="mx-auto max-w-7xl px-4 py-14 md:px-6 md:py-24">
          <SectionHeading
            title="Portfolio média"
            description="Reportages, interviews, couvertures d'événements et productions."
            link={{ href: "/portfolio", label: "Explorer" }}
          />
          <div className="mt-8 divide-y divide-line border-y border-line">
            {portfolio.map((item) => (
              <Link key={item.id} href={`/portfolio/${item.slug}`} className="group block py-7">
                <p className="text-sm font-semibold text-ember-text">{portfolioTypeLabel(item.type)}</p>
                <h3 className="mt-2 font-display text-2xl group-hover:text-ember-text md:text-3xl">{item.title}</h3>
                {item.description ? (
                  <p className="mt-2 line-clamp-2 max-w-3xl text-paper-muted">{item.description}</p>
                ) : null}
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:px-6 md:py-24 lg:grid-cols-2 lg:gap-16">
        <div>
          <SectionHeading
            title={about?.title || "Qui sommes-nous ?"}
            description={about?.body || settings.aboutShort}
          />
          <div className="mt-8">
            <ButtonLink href="/a-propos" variant="secondary">
              Lire le profil
            </ButtonLink>
          </div>
        </div>
        {domains.length ? (
          <ul className="divide-y divide-line border-y border-line lg:self-start" aria-label="Nos services">
            {domains.map((d) => (
              <li key={d.id} className="flex min-h-16 items-center gap-4 py-3">
                <DomainIcon icon={d.icon} name={d.name} size="sm" />
                <span className="font-display text-lg md:text-xl">{d.name}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {partners.length ? (
        <section className="mx-auto max-w-7xl border-t border-line px-4 py-14 md:px-6 md:py-24">
          <SectionHeading
            title="Partenaires & collaborations"
            description="Les partenaires officiels de KISHA BUZZ."
            link={{ href: "/collaborations", label: "Tous les partenaires" }}
          />
          <div className="mt-10 grid gap-8 sm:grid-cols-2 md:grid-cols-3">
            {partners.map((p) => (
              <div key={p.id}>
                <h3 className="font-display text-xl">{p.name}</h3>
                {p.description ? <p className="mt-2 text-paper-muted">{p.description}</p> : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="bg-ember text-on-ember">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-14 md:px-6 md:py-20 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="max-w-3xl font-display text-4xl leading-[1.02] md:text-6xl">Collaborer avec KISHA BUZZ</h2>
            <p className="mt-5 max-w-xl md:text-lg">
              Couvertures, interviews, partenariats, production de contenu ou Arena Culture.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link
              href="/contact"
              className="inline-flex min-h-12 items-center rounded-lg bg-on-ember px-6 font-bold text-ember"
            >
              Envoyer une demande
            </Link>
            <a href={telHref} className="inline-flex min-h-11 items-center text-xl font-bold">
              {settings.phone}
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
