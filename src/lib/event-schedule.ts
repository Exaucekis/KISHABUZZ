import { format } from "date-fns";
import { formatDate } from "@/lib/utils";

export const EVENT_TZ = "Africa/Lubumbashi";
export const SESSION_ACCESS = ["PAID", "FREE"] as const;
export type SessionAccess = (typeof SESSION_ACCESS)[number];

export type ScheduleSession = {
  id?: string;
  startsAt: Date;
  endsAt?: Date | null;
  access?: string | null;
  label?: string | null;
};

export function calendarDayKey(date: Date, timeZone = EVENT_TZ) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function formatEventClock(date: Date, timeZone = EVENT_TZ) {
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = parts.find((part) => part.type === "hour")?.value || "00";
  const minute = parts.find((part) => part.type === "minute")?.value || "00";
  return `${hour}:${minute}`;
}

/**
 * Les horaires d'un événement sont enregistrés tels que saisis, dans le fuseau du serveur (UTC en ligne).
 * Cette fonction exprime un instant réel de la même façon, à l'heure de Lubumbashi, pour les comparer.
 */
export function eventNow(instant = new Date(), timeZone = EVENT_TZ) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(instant)
      .map((part) => [part.type, Number(part.value)])
  );
  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

function dayKey(date: Date) {
  return format(date, "yyyy-MM-dd");
}

/** Une soirée commencée la veille continue jusqu'à cette heure. */
const NIGHT_ENDS_AT = 6;
/** Avant un début juste après minuit, les portes ouvrent la veille au soir. */
const DOORS_OPEN_HOURS = 4;

/** Journée de l'événement à laquelle se rattache une heure d'entrée (`now` vient de `eventNow`). */
export function entryDayKey(sessions: { startsAt: Date }[], now: Date) {
  const today = dayKey(now);
  const hasSession = (day: string) => sessions.some((session) => dayKey(session.startsAt) === day);
  if (now.getHours() < NIGHT_ENDS_AT) {
    const started = sessions.some((session) => dayKey(session.startsAt) === today && session.startsAt <= now);
    const eve = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    return !started && hasSession(eve) ? eve : today;
  }
  if (hasSession(today)) return today;
  const doors = new Date(now.getTime() + DOORS_OPEN_HOURS * 3_600_000);
  const next = sessions.find((session) => session.startsAt > now && session.startsAt <= doors);
  return next ? dayKey(next.startsAt) : today;
}

/** Instant réel à partir duquel une entrée compte pour cette journée ; `null` s'il n'y a rien ce jour-là. */
export function entryDayStart(sessions: { startsAt: Date }[], day: string, instant = new Date()) {
  const starts = sessions
    .filter((session) => dayKey(session.startsAt) === day)
    .map((session) => session.startsAt.getTime());
  if (!starts.length) return null;
  const morning = new Date(`${day}T00:00:00`);
  morning.setHours(NIGHT_ENDS_AT);
  const doors = Math.min(...starts) - DOORS_OPEN_HOURS * 3_600_000;
  const offset = eventNow(instant).getTime() - Math.floor(instant.getTime() / 1000) * 1000;
  return new Date(Math.min(morning.getTime(), doors) - offset);
}

/** Événement à ouvrir d'abord à l'accueil : celui du jour, sinon le prochain, sinon le dernier passé. */
export function eventAtTheDoor<T extends { startsAt: Date; sessions: { startsAt: Date }[] }>(events: T[], now: Date) {
  const starts = (event: T) => (event.sessions.length ? event.sessions : [event]).map((item) => item.startsAt);
  const today = events.find((event) => {
    const sessions = starts(event).map((startsAt) => ({ startsAt }));
    const day = entryDayKey(sessions, now);
    return sessions.some((session) => dayKey(session.startsAt) === day);
  });
  if (today) return today;
  const next = (event: T) => Math.min(...starts(event).map(Number).filter((time) => time > now.getTime()));
  const last = (event: T) => Math.max(...starts(event).map(Number));
  const upcoming = events.filter((event) => Number.isFinite(next(event))).sort((a, b) => next(a) - next(b));
  return upcoming[0] ?? [...events].sort((a, b) => last(b) - last(a))[0];
}

export function sessionEnd(session: { startsAt: Date; endsAt?: Date | null }) {
  return session.endsAt && session.endsAt > session.startsAt ? session.endsAt : session.startsAt;
}

export function isPaidSession(session: { access?: string | null }) {
  return session.access !== "FREE";
}

export function paidSessions<T extends { access?: string | null }>(sessions: T[]) {
  return sessions.filter(isPaidSession);
}

export function deriveEventBounds(sessions: { startsAt: Date; endsAt?: Date | null }[]) {
  if (!sessions.length) return null;
  const starts = sessions.map((session) => session.startsAt.getTime());
  const ends = sessions.map((session) => sessionEnd(session).getTime());
  return {
    startsAt: new Date(Math.min(...starts)),
    endsAt: new Date(Math.max(...ends)),
  };
}

export function sessionsForTicketType<T extends ScheduleSession>(
  sessions: T[],
  selectedIds: string[] | null | undefined
) {
  const paid = paidSessions(sessions);
  if (!selectedIds?.length) return paid;
  const wanted = new Set(selectedIds);
  const matched = paid.filter((session) => session.id && wanted.has(session.id));
  return matched.length ? matched : paid;
}

export function boxOfficeClosesAt(event: {
  salesClosesAt?: Date | null;
  startsAt: Date;
  endsAt?: Date | null;
  sessions?: ScheduleSession[];
}) {
  if (event.salesClosesAt) return event.salesClosesAt;
  const paid = paidSessions(event.sessions || []);
  if (paid.length) {
    return new Date(Math.max(...paid.map((session) => sessionEnd(session).getTime())));
  }
  return event.endsAt && event.endsAt > event.startsAt ? event.endsAt : event.startsAt;
}

export function ticketTypeHasLiveDay(
  sessions: ScheduleSession[],
  selectedIds: string[] | null | undefined,
  now = eventNow()
) {
  return sessionsForTicketType(sessions, selectedIds).some((session) => sessionEnd(session) >= now);
}

export function ticketTypeCoversDay(
  sessions: ScheduleSession[],
  selectedIds: string[] | null | undefined,
  day: string
) {
  return sessionsForTicketType(sessions, selectedIds).some((session) => dayKey(session.startsAt) === day);
}

export function sessionOnDay(sessions: ScheduleSession[], day: string) {
  return sessions.find((session) => dayKey(session.startsAt) === day) || null;
}

export function laterPaidSessionsRemain(
  sessions: ScheduleSession[],
  selectedIds: string[] | null | undefined,
  day: string
) {
  return sessionsForTicketType(sessions, selectedIds).some((session) => dayKey(session.startsAt) > day);
}

export function formatSessionLine(session: ScheduleSession) {
  const when = formatDate(session.startsAt, "EEEE d MMMM yyyy · HH:mm");
  const access = isPaidSession(session) ? "Payant" : "Entrée libre";
  return session.label ? `${session.label} · ${when} · ${access}` : `${when} · ${access}`;
}

export function formatSessionsSummary(
  sessions: ScheduleSession[],
  fallbackStart: Date,
  _fallbackEnd?: Date | null
) {
  void _fallbackEnd;
  if (!sessions.length) {
    return formatDate(fallbackStart, "EEEE d MMMM yyyy · HH:mm");
  }
  if (sessions.length === 1) {
    return formatSessionLine(sessions[0]).replace(/ · (Payant|Entrée libre)$/, "");
  }
  return sessions.map((session) => formatDate(session.startsAt, "EEE d MMM")).join(" · ");
}

export function formatTicketValidity(sessions: ScheduleSession[]) {
  if (!sessions.length) return "";
  if (sessions.length === 1) {
    return `Valable ${formatDate(sessions[0].startsAt, "EEEE d MMMM yyyy")}`;
  }
  return `Valable : ${sessions.map((session) => formatDate(session.startsAt, "EEE d MMM")).join(", ")}`;
}
