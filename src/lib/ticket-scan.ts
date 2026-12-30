import type { Prisma } from "@prisma/client";
import {
  entryDayKey,
  entryDayStart,
  eventNow,
  formatEventClock,
  laterPaidSessionsRemain,
  sessionOnDay,
  ticketTypeCoversDay,
  type ScheduleSession,
} from "@/lib/event-schedule";
import { SEATED_TICKETS } from "@/lib/event-seating";
import { foldText, tableTitle } from "@/lib/guest-list";
import { canAccessAllOrganizerEvents, getEventAccess } from "@/lib/organizer";
import { prisma } from "@/lib/prisma";
import { isPublicCode } from "@/lib/ticket-codes";
import { parseTicketQrPayload, verifyTicketSignature } from "@/lib/ticket-qr";
import {
  classifyTicketScan,
  scanResultLabel,
  type LiveState,
  type Presence,
  type ScanMatch,
  type ScanOutcome,
  type ScanPerson,
  type ScanResultCode,
} from "@/lib/ticket-scan-core";

export type { ScanOutcome, ScanResultCode } from "@/lib/ticket-scan-core";
export { scanResultLabel, classifyTicketScan } from "@/lib/ticket-scan-core";

type Staff = { userId: string; role?: string | null };

export async function listScannableEvents(userId: string, role: string | null | undefined) {
  const suspended = await prisma.organizerProfile.count({ where: { userId, status: "SUSPENDED" } });
  const all = canAccessAllOrganizerEvents(role);
  if (suspended && !all) return [];
  return prisma.event.findMany({
    where: {
      status: { in: ["PUBLISHED", "SOLD_OUT", "ENDED"] },
      ...(all ? {} : { OR: [{ staff: { some: { userId } } }, { organizerId: userId }] }),
    },
    select: { id: true, title: true, startsAt: true, sessions: { select: { startsAt: true } } },
    orderBy: { startsAt: "desc" },
    take: 80,
  });
}

export async function canScanEvent(userId: string, role: string | null | undefined, eventId: string) {
  return (await getEventAccess(userId, role, eventId)).scan;
}

export async function canAccessScan(userId: string, role: string | null | undefined) {
  if (canAccessAllOrganizerEvents(role)) return true;
  const [staff, organized] = await Promise.all([
    prisma.eventStaff.count({ where: { userId } }),
    prisma.event.count({ where: { organizerId: userId } }),
  ]);
  return staff + organized > 0;
}

/** Journée en cours pour l'accueil d'un événement. */
function currentDay(event: { startsAt: Date; sessions: ScheduleSession[] }, instant: Date) {
  const schedule = event.sessions.length ? event.sessions : [{ startsAt: event.startsAt }];
  const day = entryDayKey(schedule, eventNow(instant));
  return { day, start: entryDayStart(schedule, day, instant) };
}

const SESSION_SELECT = { id: true, startsAt: true, endsAt: true, access: true } as const;

async function loadDay(eventId: string, instant = new Date()) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { startsAt: true, sessions: { select: SESSION_SELECT } },
  });
  if (!event) return null;
  return { ...currentDay(event, instant), sessions: event.sessions };
}

type Day = NonNullable<Awaited<ReturnType<typeof loadDay>>>;

/** Présents et attendus aujourd'hui (tout l'événement si aucune journée n'est en cours). */
async function countPresence(eventId: string, { day, start, sessions }: Day): Promise<Presence> {
  const todayIds = sessions.filter((session) => sessionOnDay([session], day)).map((session) => session.id);
  const since = start ? { gte: start } : undefined;
  const expectedToday: Prisma.TicketWhereInput =
    start && todayIds.length
      ? {
          ticketType: {
            OR: [{ sessions: { none: {} } }, { sessions: { some: { sessionId: { in: todayIds } } } }],
          },
        }
      : {};
  const [guests, arrived, tickets, entered] = await Promise.all([
    prisma.eventGuest.count({ where: { eventId } }),
    prisma.eventGuest.count({ where: { eventId, arrivedAt: since ?? { not: null } } }),
    prisma.ticket.count({ where: { eventId, ...SEATED_TICKETS, ...expectedToday } }),
    prisma.ticket.count({
      where: { eventId, ...SEATED_TICKETS, scans: { some: { result: "OK", scannedAt: since } } },
    }),
  ]);
  return { present: arrived + entered, expected: guests + tickets };
}

const refused = (message: string): ScanOutcome => ({
  result: "INVALID",
  message,
  person: null,
  time: "",
  presence: null,
});

export async function scanTicketAtEvent(params: {
  rawPayload: string;
  eventId: string;
  staff: Staff;
  deviceNote?: string;
}): Promise<ScanOutcome> {
  const { eventId, staff } = params;
  if (!eventId) return refused("Choisissez un événement.");
  if (!(await canScanEvent(staff.userId, staff.role, eventId))) {
    return refused("Vous n’êtes pas autorisé à contrôler cet événement.");
  }

  const parsed = parseTicketQrPayload(params.rawPayload);
  const publicCode = parsed.publicCode.trim().toUpperCase();
  const signatureOk = parsed.signature ? verifyTicketSignature(publicCode, parsed.signature) : null;
  if (!isPublicCode(publicCode) || signatureOk === false) return refused(scanResultLabel("INVALID"));

  const now = new Date();
  const outcome = await prisma.$transaction(async (tx): Promise<ScanOutcome> => {
    // Deux téléphones qui scannent le même billet passent l'un après l'autre.
    await tx.$executeRaw`SELECT 1 FROM "Ticket" WHERE "publicCode" = ${publicCode} FOR UPDATE`;
    const ticket = await tx.ticket.findUnique({
      where: { publicCode },
      include: {
        order: { select: { status: true } },
        table: { select: { name: true, label: true } },
        event: { select: { startsAt: true, sessions: { select: SESSION_SELECT } } },
        ticketType: { select: { name: true, sessions: { select: { sessionId: true } } } },
        scans: { where: { result: "OK" }, select: { scannedAt: true }, orderBy: { scannedAt: "asc" } },
      },
    });
    if (!ticket) return refused(scanResultLabel("INVALID"));

    const sessions = ticket.event.sessions;
    const selectedIds = ticket.ticketType.sessions.map((row) => row.sessionId);
    const { day, start } = currentDay(ticket.event, now);
    const enteredToday = ticket.scans.find((scan) => !start || scan.scannedAt >= start);

    let result: ScanResultCode = classifyTicketScan({
      ticket: { eventId: ticket.eventId, status: ticket.status, orderStatus: ticket.order.status },
      eventId,
      signatureOk,
    });
    let message = scanResultLabel(result);
    if (result === "OK") {
      if (sessionOnDay(sessions, day)?.access === "FREE") {
        result = "WRONG_DAY";
        message = "Aujourd’hui entrée libre : pas de contrôle de billet.";
      } else if (sessions.length && !ticketTypeCoversDay(sessions, selectedIds, day)) {
        result = "WRONG_DAY";
        message = scanResultLabel("WRONG_DAY");
      } else if (enteredToday) {
        result = "ALREADY_USED";
        message = scanResultLabel("ALREADY_USED");
      }
    }

    if (result === "OK" && !laterPaidSessionsRemain(sessions, selectedIds, day)) {
      await tx.ticket.update({
        where: { id: ticket.id },
        data: { status: "USED", usedAt: now, usedByStaffId: staff.userId },
      });
    }
    await tx.ticketScan.create({
      data: {
        ticketId: ticket.id,
        eventId,
        staffUserId: staff.userId,
        result,
        deviceNote: (params.deviceNote || "").slice(0, 180),
        scannedAt: now,
      },
    });

    // Un billet d'un autre événement ne montre rien de son porteur à cette équipe.
    if (result === "WRONG_EVENT") return { result, message, person: null, time: "", presence: null };
    const firstEntry = enteredToday?.scannedAt ?? ticket.scans.at(-1)?.scannedAt ?? ticket.usedAt;
    return {
      result,
      message,
      person: {
        name: ticket.holderName,
        origin: "Billet",
        accessType: ticket.ticketType.name,
        table: tableTitle(ticket.table),
        code: ticket.publicCode,
        note: "",
      },
      time:
        result === "OK" ? formatEventClock(now) : result === "ALREADY_USED" && firstEntry ? formatEventClock(firstEntry) : "",
      presence: null,
    };
    // À l'ouverture des portes, mieux vaut patienter que refuser.
  }, { maxWait: 8_000, timeout: 12_000 });

  return withPresence(eventId, outcome);
}

async function withPresence(eventId: string, outcome: ScanOutcome): Promise<ScanOutcome> {
  const day = await loadDay(eventId);
  return day ? { ...outcome, presence: await countPresence(eventId, day) } : outcome;
}

export async function welcomeGuest(params: { guestId: string; eventId: string; staff: Staff }): Promise<ScanOutcome> {
  const { guestId, eventId, staff } = params;
  if (!(await canScanEvent(staff.userId, staff.role, eventId))) {
    return refused("Vous n’êtes pas autorisé à contrôler cet événement.");
  }
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { status: true } });
  if (event?.status === "CANCELLED") return refused("Événement annulé.");
  const day = await loadDay(eventId);
  if (!day) return refused("Événement introuvable.");

  const now = new Date();
  // Une seule arrivée par journée, même si deux agents valident en même temps.
  const { count } = await prisma.eventGuest.updateMany({
    where: {
      id: guestId,
      eventId,
      OR: [{ arrivedAt: null }, ...(day.start ? [{ arrivedAt: { lt: day.start } }] : [])],
    },
    data: { arrivedAt: now, arrivedByStaffId: staff.userId },
  });
  const guest = await prisma.eventGuest.findFirst({ where: { id: guestId, eventId }, include: { table: true } });
  if (!guest) return refused("Cet invité n’est plus sur la liste.");
  const result = count ? "OK" : "ALREADY_USED";
  return {
    result,
    message: scanResultLabel(result),
    person: guestPerson(guest),
    time: guest.arrivedAt ? formatEventClock(guest.arrivedAt) : "",
    presence: await countPresence(eventId, day),
  };
}

function guestPerson(guest: {
  fullName: string;
  accessType: string;
  note: string;
  table: { name: string; label: string } | null;
}): ScanPerson {
  return {
    name: guest.fullName,
    origin: "Invité",
    accessType: guest.accessType,
    table: tableTitle(guest.table),
    code: "",
    note: guest.note,
  };
}

const ACCENTED = "àáâãäåçèéêëìíîïñòóôõöùúûüýÿ";
const PLAIN = "aaaaaaceeeeiiiinooooouuuuyy";
const MAX_MATCHES = 20;

/** Recherche par nom, sans tenir compte des accents ni des majuscules. */
export async function searchPeople(eventId: string, query: string): Promise<ScanMatch[]> {
  const words = foldText(query).split(" ").filter(Boolean).slice(0, 5);
  if (words.join("").length < 2) return [];
  const patterns = words.map((word) => `%${word.replace(/[\\%_]/g, "\\$&")}%`);
  const [guestIds, ticketIds, day] = await Promise.all([
    prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM "EventGuest"
      WHERE "eventId" = ${eventId} AND translate(lower("fullName"), ${ACCENTED}, ${PLAIN}) LIKE ALL (${patterns})
      ORDER BY "fullName" LIMIT ${MAX_MATCHES}`,
    prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Ticket"
      WHERE "eventId" = ${eventId} AND status IN ('VALID', 'USED')
        AND translate(lower("holderName"), ${ACCENTED}, ${PLAIN}) LIKE ALL (${patterns})
      ORDER BY "holderName" LIMIT ${MAX_MATCHES}`,
    loadDay(eventId),
  ]);
  const [guests, tickets] = await Promise.all([
    prisma.eventGuest.findMany({ where: { id: { in: guestIds.map((row) => row.id) } }, include: { table: true } }),
    prisma.ticket.findMany({
      where: { id: { in: ticketIds.map((row) => row.id) } },
      include: {
        table: true,
        ticketType: { select: { name: true } },
        scans: { where: { result: "OK" }, orderBy: { scannedAt: "asc" }, select: { scannedAt: true } },
      },
    }),
  ]);
  const today = (date: Date | null | undefined) => Boolean(date && (!day?.start || date >= day.start));
  const matches: ScanMatch[] = [
    ...guests.map((guest) => ({
      kind: "guest" as const,
      id: guest.id,
      person: guestPerson(guest),
      enteredAt: guest.arrivedAt && today(guest.arrivedAt) ? formatEventClock(guest.arrivedAt) : "",
    })),
    ...tickets.map((ticket) => {
      const entry = ticket.scans.find((scan) => today(scan.scannedAt));
      return {
        kind: "ticket" as const,
        id: ticket.id,
        person: {
          name: ticket.holderName,
          origin: "Billet",
          accessType: ticket.ticketType.name,
          table: tableTitle(ticket.table),
          code: ticket.publicCode,
          note: "",
        },
        enteredAt: entry ? formatEventClock(entry.scannedAt) : "",
      };
    }),
  ];
  return matches.sort((a, b) => a.person.name.localeCompare(b.person.name, "fr")).slice(0, MAX_MATCHES);
}

export async function getLiveState(eventId: string): Promise<LiveState> {
  const day = await loadDay(eventId);
  if (!day) return { presence: { present: 0, expected: 0 }, recent: [] };
  const [presence, scans, guests] = await Promise.all([
    countPresence(eventId, day),
    prisma.ticketScan.findMany({
      where: { eventId, result: { not: "WRONG_EVENT" } },
      include: { ticket: { select: { holderName: true } } },
      orderBy: { scannedAt: "desc" },
      take: 8,
    }),
    prisma.eventGuest.findMany({
      where: { eventId, arrivedAt: { not: null } },
      select: { id: true, fullName: true, arrivedAt: true },
      orderBy: { arrivedAt: "desc" },
      take: 8,
    }),
  ]);
  const recent = [
    ...scans.map((scan) => ({
      id: scan.id,
      name: scan.ticket.holderName,
      label: scanResultLabel(scan.result),
      ok: scan.result === "OK",
      at: scan.scannedAt,
    })),
    ...guests.map((guest) => ({
      id: guest.id,
      name: guest.fullName,
      label: scanResultLabel("OK"),
      ok: true,
      at: guest.arrivedAt as Date,
    })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 8)
    .map(({ at, ...entry }) => ({ ...entry, time: formatEventClock(at) }));
  return { presence, recent };
}
