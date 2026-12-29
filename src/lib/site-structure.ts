import {
  CalendarDays,
  Home,
  User,
  Briefcase,
  Handshake,
  Mail,
  Mic2,
  Newspaper,
  Search,
  type LucideIcon,
} from "lucide-react";

/** Navigation KISHA BUZZ — une seule liste pour header, menu mobile et pied de page. */
export const SITE_NAV = [
  { href: "/", label: "Accueil", icon: Home },
  { href: "/evenements", label: "Événements", icon: CalendarDays },
  { href: "/a-propos", label: "À propos", icon: User },
  { href: "/portfolio", label: "Portfolio", icon: Briefcase },
  { href: "/collaborations", label: "Partenaires", icon: Handshake },
  { href: "/contact", label: "Contact", icon: Mail },
] as const;

/** Barre desktop compacte : Partenaires reste dans le menu mobile et le pied. */
export const SITE_NAV_DESKTOP = SITE_NAV.filter((item) => item.href !== "/collaborations");

export const SITE_ARENA = {
  href: "/arena-culture",
  label: "Arena Culture",
  icon: Mic2,
} as const;

export const SITE_SEARCH = { href: "/recherche", label: "Recherche", icon: Search } as const;

/** Articles : publications et chroniques réunies. L’adresse /publications reste celle déjà partagée. */
export const SITE_NEWS = { href: "/publications", label: "Articles", icon: Newspaper } as const;

/** En-tête : ce que le public vient voir d’abord. Contact est porté par le bouton « Collaborer ». */
export const SITE_NAV_HEADER = [
  SITE_ARENA,
  SITE_NEWS,
  ...SITE_NAV.filter((item) => ["/evenements", "/portfolio", "/a-propos"].includes(item.href)),
];

/** Menu mobile : l’en-tête complété par l’accueil, les partenaires et la recherche. */
export const SITE_NAV_MOBILE = [
  SITE_NAV[0],
  ...SITE_NAV_HEADER,
  ...SITE_NAV.filter((item) => ["/collaborations", "/contact"].includes(item.href)),
];

/** Menu KISHA BUZZ avec Arena après Portfolio — mobile et pied de page. */
export const SITE_NAV_WITH_ARENA = [
  ...SITE_NAV.slice(0, 6),
  SITE_ARENA,
  ...SITE_NAV.slice(6),
] as const;

/** Rubriques publiques Arena — identiques partout. */
export const ARENA_NAV = [
  { href: "/arena-culture", label: "Accueil", exact: true },
  { href: "/arena-culture/emissions", label: "Émissions", exact: false },
  { href: "/arena-culture/photos", label: "Galerie", exact: false },
  { href: "/arena-culture/archives", label: "Archives", exact: false },
] as const;

/**
 * Onglets admin Arena : même ordre que le public,
 * plus Prochain invité / Saisons / Alertes (réservés au CMS).
 */
export const ARENA_ADMIN_LINKS = [
  { href: "/admin/arena", label: "Page Arena", hint: "Textes de l’accueil Arena" },
  { href: "/admin/arena/prochain-invite", label: "Prochain invité", hint: "Affiche d’accueil, après la fiche" },
  { href: "/admin/arena/emissions", label: "Émissions", hint: "Date, synthèse, affiche, photos, vidéo" },
  { href: "/admin/arena/guests", label: "Fiches invités", hint: "Nom, portrait et bio — étape 1" },
  { href: "/admin/arena/albums", label: "Galerie", hint: "Albums photos, un par invité" },
  { href: "/admin/arena/archives", label: "Archives", hint: "Anciennes émissions" },
  { href: "/admin/arena/seasons", label: "Saisons", hint: "Découpage de l’année" },
  { href: "/admin/arena/alertes", label: "Alertes", hint: "Email et WhatsApp" },
] as const;

export type SiteNavIcon = LucideIcon;
