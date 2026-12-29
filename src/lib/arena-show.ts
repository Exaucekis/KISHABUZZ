import { calendarDayKey } from "@/lib/event-schedule";

/** Une émission passée se publie avec 4 images : l’affiche officielle et 3 photos du déroulement. */
export const SHOW_PHOTO_COUNT = 3;
export const SHOW_SUMMARY_MAX = 1000;

type ShowImage = { kind?: string | null; url?: string | null };

/** Photos du déroulement, sans l’affiche ni les doublons. */
export function showPhotos<T extends ShowImage>(poster: string | null | undefined, media: T[]) {
  const seen = new Set([String(poster || "").trim(), ""]);
  return media.filter((item) => {
    const url = String(item.url || "").trim();
    if (item.kind !== "IMAGE" || seen.has(url)) return false;
    seen.add(url);
    return true;
  });
}

/** Message d’erreur si les 4 images ne sont pas réunies, sinon une chaîne vide. */
export function showPhotoIssue(poster: string | null | undefined, photoUrls: string[]) {
  if (!String(poster || "").trim()) return "Ajoutez l’affiche officielle de l’émission.";
  const photos = showPhotos(poster, photoUrls.map((url) => ({ kind: "IMAGE", url })));
  if (photos.length >= SHOW_PHOTO_COUNT) return "";
  return `Il faut ${SHOW_PHOTO_COUNT} photos du déroulement, différentes de l’affiche et entre elles : ${photos.length} sur ${SHOW_PHOTO_COUNT} pour l’instant.`;
}

export function isFutureShowDate(airDate: Date, now = new Date()) {
  return calendarDayKey(airDate) > calendarDayKey(now);
}

/**
 * Une émission plus ancienne que celle à la une est rangée aux archives : elle reste visible dans
 * Émissions, sans prendre la une ni déclencher d’alerte aux abonnés.
 */
export function resolveShowStatus(input: {
  archived: boolean;
  isHeadline: boolean;
  airDate: Date;
  headlineAirDate?: Date | null;
}): "PUBLISHED" | "ARCHIVED" {
  if (input.archived) return "ARCHIVED";
  if (input.isHeadline || !input.headlineAirDate) return "PUBLISHED";
  return calendarDayKey(input.airDate) < calendarDayKey(input.headlineAirDate) ? "ARCHIVED" : "PUBLISHED";
}

/** Voisines dans une liste triée de la plus récente à la plus ancienne. */
export function showNeighbors<T extends { id: string }>(shows: T[], id: string) {
  const index = shows.findIndex((show) => show.id === id);
  if (index < 0) return { newer: null, older: null };
  return { newer: shows[index - 1] || null, older: shows[index + 1] || null };
}

/** Bornes de diffusion pour une année, ou un mois de cette année. */
export function showDateRange(year: number | null, month: number | null) {
  if (!year) return null;
  return month
    ? { gte: new Date(Date.UTC(year, month - 1, 1)), lt: new Date(Date.UTC(year, month, 1)) }
    : { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) };
}
