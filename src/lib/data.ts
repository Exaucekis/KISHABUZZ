import { unstable_noStore as noStore } from "next/cache";
import { cache } from "react";
import { compareArenaDates, isUpcomingArenaDate } from "@/lib/arena-calendar";
import { ARENA_HOME_KEY, parseArenaHome } from "@/lib/arena-home";
import { showDateRange } from "@/lib/arena-show";
import { arenaSpotlightGuest } from "@/lib/arena-spotlight";
import { withPublicContactEmail } from "@/lib/contact";
import { arenaShowVideo } from "@/lib/media";
import { prisma } from "@/lib/prisma";
import { publishDueArticles, publishDueArenaShows } from "@/lib/publish-scheduled";
import { toSpotlightArtistCards } from "@/lib/spotlight-artists";
import { createSlug } from "@/lib/utils";

const fallbackSettings = {
  id: "main",
  siteTitle: "KISHA BUZZ",
  tagline:
    "Média, culture et contenus qui donnent une voix aux histoires, aux talents et aux événements.",
  aboutShort:
    "KISHA BUZZ est une plateforme média et professionnelle dédiée à la communication, aux chroniques, aux productions et à la couverture culturelle.",
  aboutLong: "",
  phone: "0974105940",
  email: "contact@kisha-buzz.com",
  address: "",
  whatsappEnabled: false,
  socialFacebook: "",
  socialInstagram: "",
  socialYoutube: "",
  socialX: "",
  socialTiktok: "",
  metaTitle: "KISHA BUZZ — Média, culture & contenus",
  metaDescription:
    "Plateforme média professionnelle : chroniques, publications, portfolio médiatique et Arena Culture.",
  heroImage: "",
  heroVideo: "",
  heroAlt: "",
  updatedAt: new Date(),
};

async function loadSettings() {
  try {
    const row = await prisma.siteSetting.findUnique({ where: { id: "main" } });
    return withPublicContactEmail(row ?? fallbackSettings);
  } catch (error) {
    console.error("settings: database unreachable, using fallback", error);
    return fallbackSettings;
  }
}

export const getSettings = cache(async () => {
  noStore();
  return loadSettings();
});

async function loadHomePageData(userId?: string) {
  try {
    await Promise.all([publishDueArticles(), publishDueArenaShows()]);
    const [settings, feed, stage, domains, galleryAlbums] = await Promise.all([
      loadSettings(),
      prisma.article.findMany({
        where: {
          status: "PUBLISHED",
          OR: [{ publishedAt: { lte: new Date() } }, { publishedAt: null }],
        },
        select: {
          id: true,
          slug: true,
          title: true,
          excerpt: true,
          coverImage: true,
          coverAlt: true,
          coverFocus: true,
          contentType: true,
          publishedAt: true,
          authorName: true,
          category: { select: { name: true } },
        },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        take: 6,
      }),
      getArenaStage(),
      prisma.domain.findMany({
        where: { visible: true },
        select: { id: true, name: true, icon: true },
        orderBy: { order: "asc" },
      }),
      prisma.photoAlbum.findMany({
        where: { visible: true },
        orderBy: [{ order: "asc" }, { date: "desc" }],
        take: 6,
        select: {
          slug: true,
          guestName: true,
          title: true,
          coverImage: true,
          photos: {
            where: { visible: true, kind: "IMAGE" },
            take: 1,
            orderBy: { createdAt: "asc" },
            select: { url: true },
          },
        },
      }),
    ]);
    const [featuredVideo, about, portfolio, partners, spotlightArtists, arenaHome] = await Promise.all([
      prisma.mediaAsset.findFirst({
        where: { visible: true, kind: "VIDEO", category: "ARENA_CULTURE" },
        orderBy: [{ featured: "desc" }, { date: "desc" }, { createdAt: "desc" }],
        select: { title: true, description: true, url: true, thumbnail: true },
      }),
      prisma.pageContent.findUnique({
        where: { key: "about.qui" },
        select: { title: true, body: true },
      }),
      prisma.portfolioItem.findMany({
        where: { status: "PUBLISHED" },
        select: { id: true, slug: true, title: true, type: true, description: true },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: 3,
      }),
      prisma.partner.findMany({
        where: { visible: true },
        select: { id: true, name: true, description: true },
        orderBy: [{ order: "asc" }, { name: "asc" }],
        take: 6,
      }),
      prisma.spotlightArtist.findMany({
        where: { visible: true },
        select: { id: true, slug: true, name: true, role: true, image: true, _count: { select: { likes: true } } },
        orderBy: { order: "asc" },
      }),
      getArenaHome(),
    ]);

    const likedArtistIds = userId
      ? new Set(
          (
            await prisma.spotlightArtistLike.findMany({
              where: { userId, artistId: { in: spotlightArtists.map((artist) => artist.id) } },
              select: { artistId: true },
            })
          ).map((like) => like.artistId)
        )
      : new Set<string>();

    const featuredAlbum = galleryAlbums[0] || null;
    const headlineShow = stage.headline;
    const announcedShow = stage.announced;
    const spotlightShow = announcedShow || headlineShow;
    const showVideo = headlineShow ? arenaShowVideo(headlineShow) : "";
    return {
      settings,
      feed,
      headlineShow,
      announcedShow,
      spotlightShow,
      domains,
      featuredAlbum,
      galleryAlbums,
      featuredVideo: showVideo
        ? {
            title: headlineShow?.title || featuredVideo?.title || "Arena Culture",
            artistName: arenaSpotlightGuest(headlineShow)?.name || "",
            description: headlineShow?.theme || featuredVideo?.description || "",
            url: showVideo,
            thumbnail: headlineShow?.videoThumbnail || "",
            slug: headlineShow?.slug || "",
          }
        : featuredVideo
          ? { ...featuredVideo, artistName: "", slug: "" }
          : null,
      about,
      portfolio,
      partners,
      artists: toSpotlightArtistCards(
        spotlightArtists.map((artist) => ({ ...artist, liked: likedArtistIds.has(artist.id) }))
      ),
      arenaHome,
    };
  } catch (error) {
    console.error("home: database unreachable, using fallback data", error);
    const arenaHome = parseArenaHome(null, "");
    return {
      settings: fallbackSettings,
      feed: [],
      headlineShow: null,
      announcedShow: null,
      spotlightShow: null,
      domains: [],
      featuredAlbum: null,
      galleryAlbums: [],
      featuredVideo: null,
      about: null,
      portfolio: [],
      partners: [],
      artists: [],
      arenaHome,
    };
  }
}


export const getHomePageData = cache(async (userId?: string) => {
  noStore();
  return loadHomePageData(userId);
});

export const getSpotlightArtistForShare = cache(async (slug: string) => {
  noStore();
  return prisma.spotlightArtist.findFirst({
    where: { slug, visible: true },
    select: { slug: true, name: true, role: true, image: true },
  });
});

export async function getPageContent(key: string) {
  return prisma.pageContent.findUnique({ where: { key } });
}

async function loadArenaHome() {
  try {
    const [home, presentation] = await Promise.all([
      prisma.pageContent.findUnique({ where: { key: ARENA_HOME_KEY } }),
      prisma.pageContent.findUnique({ where: { key: "arena.presentation" } }),
    ]);
    return parseArenaHome(home?.body, presentation?.body);
  } catch (error) {
    console.error("arena.home: database unreachable, using defaults", error);
    return parseArenaHome(null, "");
  }
}

export async function getArenaHome() {
  noStore();
  return loadArenaHome();
}

export async function getPublishedArticles(opts?: {
  contentType?: string | string[];
  take?: number;
  skip?: number;
  categorySlug?: string;
}) {
  await publishDueArticles();

  const types = opts?.contentType
    ? Array.isArray(opts.contentType)
      ? opts.contentType
      : [opts.contentType]
    : undefined;

  return prisma.article.findMany({
    where: {
      status: "PUBLISHED",
      ...(types ? { contentType: { in: types } } : {}),
      ...(opts?.categorySlug ? { category: { slug: opts.categorySlug } } : {}),
      OR: [{ publishedAt: { lte: new Date() } }, { publishedAt: null }],
    },
    include: { category: true, tags: { include: { tag: true } } },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: opts?.take,
    skip: opts?.skip,
  });
}

const articleCardSelect = {
  id: true,
  slug: true,
  title: true,
  excerpt: true,
  coverImage: true,
  coverAlt: true,
  coverFocus: true,
  contentType: true,
  publishedAt: true,
  authorName: true,
  category: { select: { name: true, slug: true } },
} as const;

function publicArticleWhere() {
  return {
    status: "PUBLISHED",
    OR: [{ publishedAt: { lte: new Date() } }, { publishedAt: null }],
  };
}

/** `contains` sans tenir compte des majuscules ; le slug permet de chercher sans les accents. */
function textMatch(query: string) {
  return { contains: query, mode: "insensitive" as const };
}

function slugMatch(query: string) {
  const slug = createSlug(query);
  return slug ? [{ slug: { contains: slug } }] : [];
}

export async function getArticleList(opts: {
  query?: string;
  categorySlug?: string;
  contentType?: string;
  page: number;
  pageSize: number;
}) {
  await publishDueArticles();
  const match = opts.query ? textMatch(opts.query) : null;
  const where = {
    AND: [
      publicArticleWhere(),
      ...(opts.contentType ? [{ contentType: opts.contentType }] : []),
      ...(opts.categorySlug ? [{ category: { slug: opts.categorySlug } }] : []),
      ...(match && opts.query
        ? [
            {
              OR: [
                { title: match },
                { excerpt: match },
                { content: match },
                { authorName: match },
                { tags: { some: { tag: { name: match } } } },
                ...slugMatch(opts.query),
              ],
            },
          ]
        : []),
    ],
  };
  const [total, articles] = await Promise.all([
    prisma.article.count({ where }),
    prisma.article.findMany({
      where,
      select: articleCardSelect,
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: opts.pageSize,
      skip: (opts.page - 1) * opts.pageSize,
    }),
  ]);
  return { articles, total };
}

export async function getMostReadArticles(take = 5) {
  return prisma.article.findMany({
    where: { ...publicArticleWhere(), views: { gt: 0 } },
    select: articleCardSelect,
    orderBy: [{ views: "desc" }, { publishedAt: "desc" }],
    take,
  });
}

/** Catégories qui ont au moins un article en ligne : aucune ne mène à une page vide. */
export async function getArticleCategories() {
  return prisma.category.findMany({
    where: { articles: { some: publicArticleWhere() } },
    select: { id: true, name: true, slug: true },
    orderBy: { name: "asc" },
  });
}

export async function getArticleBySlug(
  slug: string,
  opts?: { includeUnpublished?: boolean }
) {
  await publishDueArticles();
  return prisma.article.findFirst({
    where: {
      slug,
      ...(opts?.includeUnpublished ? {} : { status: "PUBLISHED" }),
    },
    include: { category: true, tags: { include: { tag: true } } },
  });
}

export async function getPublishedShows(opts?: { take?: number; featured?: boolean }) {
  await publishDueArenaShows();
  return prisma.arenaShow.findMany({
    where: {
      status: "PUBLISHED",
      ...(opts?.featured ? { isFeatured: true } : {}),
    },
    include: {
      season: true,
      guests: { include: { guest: true } },
      media: { where: { visible: true } },
    },
    orderBy: [{ airDate: "desc" }, { number: "desc" }],
    take: opts?.take,
  });
}

export async function getArenaStage() {
  noStore();
  await publishDueArenaShows();
  const include = {
    guests: { include: { guest: true } },
    season: true,
    media: { where: { visible: true } },
  } as const;

  const headline =
    (await prisma.arenaShow.findFirst({
      where: { isFeatured: true, status: "PUBLISHED", NOT: { videoUrl: "" } },
      include,
      orderBy: [{ updatedAt: "desc" }, { airDate: "desc" }],
    })) ||
    (await prisma.arenaShow.findFirst({
      where: { status: "PUBLISHED", NOT: { videoUrl: "" } },
      include,
      orderBy: [{ airDate: "desc" }, { number: "desc" }],
    })) ||
    (await prisma.arenaShow.findFirst({
      where: { isFeatured: true, status: "PUBLISHED" },
      include,
      orderBy: [{ updatedAt: "desc" }, { airDate: "desc" }],
    }));

  const announced = await prisma.arenaShow.findFirst({
    where: {
      status: "SCHEDULED",
      ...(headline ? { NOT: { id: headline.id } } : {}),
      OR: [{ isGuestOfWeek: true }, { isFeatured: true }],
    },
    include,
    orderBy: [{ isGuestOfWeek: "desc" }, { updatedAt: "desc" }],
  });

  return { headline, announced };
}

export async function getArenaSpotlight() {
  const { headline, announced } = await getArenaStage();
  return headline || announced;
}

/** Émissions diffusées : celle à la une et les précédentes, dès qu'elles ont une vidéo. */
const airedShowWhere = {
  status: { in: ["PUBLISHED", "ARCHIVED"] },
  NOT: { videoUrl: "" },
};
const airedShowOrder = [
  { airDate: { sort: "desc" as const, nulls: "last" as const } },
  { number: "desc" as const },
  { id: "desc" as const },
];

export async function getArenaShowList(opts: {
  query?: string;
  year?: number | null;
  month?: number | null;
  page: number;
  pageSize: number;
}) {
  noStore();
  await publishDueArenaShows();
  const match = opts.query ? textMatch(opts.query) : null;
  const range = showDateRange(opts.year ?? null, opts.month ?? null);
  const where = {
    AND: [
      airedShowWhere,
      ...(range ? [{ airDate: range }] : []),
      ...(match && opts.query
        ? [
            {
              OR: [
                { title: match },
                { theme: match },
                ...slugMatch(opts.query),
                { guests: { some: { guest: { OR: [{ name: match }, ...slugMatch(opts.query)] } } } },
              ],
            },
          ]
        : []),
    ],
  };
  const [total, shows, dates] = await Promise.all([
    prisma.arenaShow.count({ where }),
    prisma.arenaShow.findMany({
      where,
      include: { guests: { include: { guest: true } } },
      orderBy: airedShowOrder,
      take: opts.pageSize,
      skip: (opts.page - 1) * opts.pageSize,
    }),
    prisma.arenaShow.findMany({
      where: { ...airedShowWhere, airDate: { not: null } },
      select: { airDate: true },
    }),
  ]);
  const years = Array.from(new Set(dates.map((row) => row.airDate!.getUTCFullYear()))).sort((a, b) => b - a);
  return { shows, total, years };
}

/** Émissions diffusées dans l'ordre de la page Émissions, pour passer de l'une à l'autre. */
export async function getAiredShowOrder() {
  return prisma.arenaShow.findMany({
    where: airedShowWhere,
    select: { id: true, slug: true, title: true },
    orderBy: airedShowOrder,
  });
}

export async function getGuestOfTheWeek() {
  return getArenaSpotlight();
}

export async function getShowBySlug(slug: string) {
  return prisma.arenaShow.findFirst({
    where: { slug, status: { in: ["PUBLISHED", "ARCHIVED", "SCHEDULED"] } },
    include: {
      season: true,
      guests: { include: { guest: true } },
      media: { where: { visible: true }, orderBy: { createdAt: "desc" } },
      event: {
        select: {
          slug: true,
          status: true,
          venueName: true,
          city: true,
          address: true,
          sessions: { select: { access: true, startsAt: true, endsAt: true } },
          ticketTypes: {
            select: { quantity: true, soldCount: true, reservedCount: true, visible: true },
          },
        },
      },
    },
  });
}

export async function getArenaShowEngagement(showId: string, userId?: string) {
  const [likes, commentsCount, comments, liked] = await Promise.all([
    prisma.arenaShowLike.count({ where: { showId } }),
    prisma.arenaShowComment.count({ where: { showId } }),
    prisma.arenaShowComment.findMany({
      where: { showId },
      select: {
        id: true,
        content: true,
        createdAt: true,
        user: { select: { name: true } },
      },
      orderBy: { createdAt: "asc" },
      take: 50,
    }),
    userId
      ? prisma.arenaShowLike.findUnique({ where: { showId_userId: { showId, userId } }, select: { showId: true } })
      : null,
  ]);

  return {
    likes,
    commentsCount,
    liked: Boolean(liked),
    comments: comments.map((comment) => ({
      id: comment.id,
      content: comment.content,
      createdAt: comment.createdAt,
      authorName: comment.user.name || "Membre",
    })),
  };
}

export async function getFeaturedImageEngagement(
  targetType: "HOME_HERO" | "ARENA_PHOTO",
  targetId: string,
  userId?: string
) {
  const [likes, ownLike] = await Promise.all([
    prisma.featuredImageLike.count({ where: { targetType, targetId } }),
    userId
      ? prisma.featuredImageLike.findUnique({
          where: { targetType_targetId_userId: { targetType, targetId, userId } },
          select: { userId: true },
        })
      : null,
  ]);
  return { likes, liked: Boolean(ownLike) };
}

const upcomingEventSelect = {
  slug: true,
  status: true,
  venueName: true,
  city: true,
  address: true,
  sessions: { select: { access: true, startsAt: true, endsAt: true } },
  ticketTypes: {
    select: { quantity: true, soldCount: true, reservedCount: true, visible: true },
  },
} as const;

export async function getUpcomingArenaDates() {
  await publishDueArenaShows();
  const shows = await prisma.arenaShow.findMany({
    where: { status: { in: ["SCHEDULED", "PUBLISHED"] } },
    include: {
      guests: { include: { guest: true } },
      event: { select: upcomingEventSelect },
    },
    orderBy: [{ airDate: "asc" }, { number: "asc" }],
  });
  return shows.filter((show) => isUpcomingArenaDate(show)).sort(compareArenaDates);
}

export async function getVisiblePartners() {
  return prisma.partner.findMany({
    where: { visible: true },
    orderBy: [{ order: "asc" }, { name: "asc" }],
  });
}

export async function getVisibleDomains() {
  return prisma.domain.findMany({
    where: { visible: true },
    orderBy: { order: "asc" },
  });
}

export async function getGallery(opts?: {
  kind?: "IMAGE" | "VIDEO";
  category?: string;
  take?: number;
}) {
  return prisma.mediaAsset.findMany({
    where: {
      visible: true,
      ...(opts?.kind ? { kind: opts.kind } : {}),
      ...(opts?.category ? { category: opts.category as never } : {}),
    },
    include: { arenaShow: true, portfolioItem: true },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: opts?.take,
  });
}

export async function getPortfolio(opts?: { type?: string; take?: number }) {
  return prisma.portfolioItem.findMany({
    where: {
      status: "PUBLISHED",
      ...(opts?.type ? { type: opts.type } : {}),
    },
    include: { media: { where: { visible: true } } },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: opts?.take,
  });
}

export async function getCategories(type?: string) {
  return prisma.category.findMany({
    where: type ? { type } : undefined,
    orderBy: { name: "asc" },
  });
}

export async function getPortfolioBySlug(slug: string) {
  return prisma.portfolioItem.findFirst({
    where: { slug, status: "PUBLISHED" },
    include: { media: { where: { visible: true }, orderBy: { createdAt: "desc" } } },
  });
}

export async function getRelatedArticles(
  article: { id: string; categoryId?: string | null; contentType: string },
  take = 3
) {
  return prisma.article.findMany({
    where: {
      status: "PUBLISHED",
      id: { not: article.id },
      OR: [
        ...(article.categoryId ? [{ categoryId: article.categoryId }] : []),
        { contentType: article.contentType },
      ],
    },
    include: { category: true },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take,
  });
}

export async function getArenaGuests() {
  return prisma.arenaGuest.findMany({
    where: { visible: true },
    include: {
      appearances: {
        include: {
          show: { select: { id: true, title: true, slug: true, status: true, airDate: true } },
        },
      },
    },
    orderBy: [{ featured: "desc" }, { name: "asc" }],
  });
}

export async function getArenaGuestBySlug(slug: string) {
  return prisma.arenaGuest.findFirst({
    where: { slug, visible: true },
    include: {
      appearances: {
        where: { show: { status: { in: ["PUBLISHED", "ARCHIVED", "SCHEDULED"] } } },
        include: {
          show: {
            select: {
              id: true,
              title: true,
              slug: true,
              theme: true,
              poster: true,
              airDate: true,
              status: true,
            },
          },
        },
        orderBy: { showId: "desc" },
      },
    },
  });
}

export async function getFeaturedArenaGuests(take = 8) {
  const featured = await prisma.arenaGuest.findMany({
    where: { visible: true, featured: true },
    orderBy: { name: "asc" },
    take,
  });
  if (featured.length) return featured;
  return prisma.arenaGuest.findMany({
    where: { visible: true, NOT: { photo: "" } },
    orderBy: { updatedAt: "desc" },
    take,
  });
}

const arenaVideoWhere = {
  kind: "VIDEO" as const,
  visible: true,
  OR: [{ category: "ARENA_CULTURE" }, { arenaShowId: { not: null } }],
};

export async function getFeaturedArenaVideo() {
  const featured = await prisma.mediaAsset.findFirst({
    where: { ...arenaVideoWhere, featured: true },
    include: { arenaShow: true },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });
  if (featured) return featured;
  return prisma.mediaAsset.findFirst({
    where: arenaVideoWhere,
    include: { arenaShow: true },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });
}

export async function getArenaSeasons() {
  return prisma.arenaSeason.findMany({
    orderBy: [{ year: "desc" }, { number: "desc" }],
    include: { _count: { select: { shows: true } } },
  });
}

export async function getArchivedShows(opts?: {
  year?: number;
  seasonId?: string;
  take?: number;
}) {
  return prisma.arenaShow.findMany({
    where: {
      status: "ARCHIVED",
      ...(opts?.seasonId ? { seasonId: opts.seasonId } : {}),
      ...(opts?.year
        ? {
            OR: [
              { season: { year: opts.year } },
              {
                airDate: {
                  gte: new Date(`${opts.year}-01-01`),
                  lt: new Date(`${opts.year + 1}-01-01`),
                },
              },
            ],
          }
        : {}),
    },
    include: {
      season: true,
      guests: { include: { guest: true } },
    },
    orderBy: [{ airDate: "desc" }, { number: "desc" }],
    take: opts?.take,
  });
}

export async function getArenaArchiveBundle(opts?: { year?: number; seasonId?: string }) {
  const yearStart = opts?.year ? new Date(`${opts.year}-01-01`) : null;
  const yearEnd = opts?.year ? new Date(`${opts.year + 1}-01-01`) : null;
  const yearClause =
    yearStart && yearEnd
      ? { OR: [{ date: { gte: yearStart, lt: yearEnd } }, { date: null }] }
      : null;

  const [shows, videos, visualAssets] = await Promise.all([
    getArchivedShows(opts),
    prisma.mediaAsset.findMany({
      where: {
        kind: "VIDEO",
        visible: true,
        featured: false,
        AND: [
          { OR: [{ category: "ARENA_CULTURE" }, { arenaShowId: { not: null } }] },
          ...(yearClause ? [yearClause] : []),
        ],
      },
      include: { arenaShow: { select: { slug: true, title: true } } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    }),
    prisma.mediaAsset.findMany({
      where: {
        kind: "IMAGE",
        visible: true,
        category: "ARENA_CULTURE",
        title: { startsWith: "Archive ·" },
        ...(yearClause || {}),
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const visualUrls = new Set(visualAssets.map((item) => item.url));
  const posterVisuals = shows
    .filter((show) => show.poster && !visualUrls.has(show.poster))
    .map((show) => ({
      id: `show-poster:${show.id}`,
      title: `Archive · ${show.title}`,
      url: show.poster,
      thumbnail: show.poster,
      alt: show.title,
      date: show.airDate,
    }));

  return {
    shows,
    videos,
    visuals: [
      ...visualAssets.map((item) => ({
        id: item.id,
        title: item.title,
        url: item.url,
        thumbnail: item.thumbnail || item.url,
        alt: item.alt || item.title,
        date: item.date,
      })),
      ...posterVisuals,
    ],
  };
}

export async function getUpcomingShow() {
  const now = new Date();
  return prisma.arenaShow.findFirst({
    where: {
      status: "PUBLISHED",
      airDate: { gt: now },
    },
    include: {
      season: true,
      guests: { include: { guest: true } },
    },
    orderBy: { airDate: "asc" },
  });
}

export async function searchAll(q: string) {
  await Promise.all([publishDueArticles(), publishDueArenaShows()]);
  const query = q.trim();
  if (!query || query.length < 2) {
    return {
      articles: [],
      shows: [],
      guests: [],
      albums: [],
      portfolio: [],
      partners: [],
      media: [],
      events: [],
    };
  }

  const [articles, shows, guests, albums, portfolio, partners, media, events] = await Promise.all([
    prisma.article.findMany({
      where: {
        status: "PUBLISHED",
        OR: [
          { title: textMatch(query) },
          { excerpt: textMatch(query) },
          { content: textMatch(query) },
        ],
      },
      take: 12,
      orderBy: { publishedAt: "desc" },
    }),
    prisma.arenaShow.findMany({
      where: {
        status: { in: ["PUBLISHED", "ARCHIVED"] },
        OR: [
          { title: textMatch(query) },
          { theme: textMatch(query) },
          { description: textMatch(query) },
          { guests: { some: { guest: { name: textMatch(query) } } } },
        ],
      },
      take: 12,
      include: { guests: { include: { guest: true } } },
    }),
    prisma.arenaGuest.findMany({
      where: {
        visible: true,
        OR: [{ name: textMatch(query) }, { profession: textMatch(query) }],
      },
      take: 12,
    }),
    prisma.photoAlbum.findMany({
      where: {
        visible: true,
        OR: [
          { title: textMatch(query) },
          { guestName: textMatch(query) },
          { description: textMatch(query) },
        ],
      },
      take: 12,
      orderBy: [{ order: "asc" }, { date: "desc" }],
      select: { id: true, slug: true, title: true, guestName: true },
    }),
    prisma.portfolioItem.findMany({
      where: {
        status: "PUBLISHED",
        OR: [{ title: textMatch(query) }, { description: textMatch(query) }],
      },
      take: 12,
    }),
    prisma.partner.findMany({
      where: {
        visible: true,
        OR: [{ name: textMatch(query) }, { description: textMatch(query) }],
      },
      take: 12,
    }),
    prisma.mediaAsset.findMany({
      where: {
        visible: true,
        // Les photos d'une émission se trouvent par sa fiche.
        NOT: { kind: "IMAGE", arenaShowId: { not: null } },
        OR: [{ title: textMatch(query) }, { description: textMatch(query) }],
      },
      take: 12,
    }),
    prisma.event.findMany({
      where: {
        status: "PUBLISHED",
        OR: [
          { title: textMatch(query) },
          { summary: textMatch(query) },
          { description: textMatch(query) },
          { city: textMatch(query) },
          { venueName: textMatch(query) },
        ],
      },
      take: 12,
      orderBy: { startsAt: "asc" },
      select: { id: true, slug: true, title: true, city: true, venueName: true, startsAt: true },
    }),
  ]);

  return { articles, shows, guests, albums, portfolio, partners, media, events };
}

export async function getArenaPhotoAlbums() {
  return prisma.photoAlbum.findMany({
    where: { visible: true },
    include: {
      photos: {
        where: { visible: true, kind: "IMAGE" },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: [{ order: "asc" }, { date: "desc" }, { createdAt: "desc" }],
  });
}

export async function getArenaPhotoAlbumBySlug(slug: string) {
  return prisma.photoAlbum.findFirst({
    where: { slug, visible: true },
    include: {
      photos: {
        where: { visible: true, kind: "IMAGE" },
        orderBy: { createdAt: "asc" },
      },
    },
  });
}

export async function getPublishedEvents(opts?: { categorySlug?: string }) {
  return prisma.event.findMany({
    where: {
      status: { in: ["PUBLISHED", "SOLD_OUT"] },
      ...(opts?.categorySlug ? { category: { slug: opts.categorySlug, visible: true } } : {}),
    },
    include: {
      category: true,
      ticketTypes: {
        where: { visible: true },
        orderBy: { sortOrder: "asc" },
      },
      sessions: { orderBy: { sortOrder: "asc" } },
    },
    orderBy: [{ featured: "desc" }, { startsAt: "asc" }],
  });
}

export async function getEventBySlug(slug: string) {
  return prisma.event.findFirst({
    where: {
      slug,
      status: { in: ["PUBLISHED", "SOLD_OUT", "ENDED", "CANCELLED"] },
    },
    include: {
      category: true,
      organizer: { select: { name: true } },
      ticketTypes: {
        where: { visible: true },
        orderBy: { sortOrder: "asc" },
        include: { sessions: { include: { session: true } } },
      },
      sessions: { orderBy: { sortOrder: "asc" } },
      media: { where: { visible: true }, orderBy: { createdAt: "desc" } },
    },
  });
}

export async function getVisibleEventCategories() {
  return prisma.eventCategory.findMany({
    where: { visible: true },
    orderBy: [{ order: "asc" }, { name: "asc" }],
  });
}
