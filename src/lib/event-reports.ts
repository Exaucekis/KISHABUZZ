import { toCsv } from "@/lib/csv";
import { formatEventClock, calendarDayKey } from "@/lib/event-schedule";
import { orderStatusLabel, ticketStatusLabel } from "@/lib/events";
import { csvPhone, tableTitle } from "@/lib/guest-list";
import { prisma } from "@/lib/prisma";

export const REPORTS = {
  participants: "Participants",
  ventes: "Ventes",
  arrivees: "Arrivées",
} as const;
export type ReportKind = keyof typeof REPORTS;

/** Jour et heure à Lubumbashi, reconnus par Excel. */
function stamp(date: Date | null | undefined) {
  if (!date) return "";
  const [year, month, day] = calendarDayKey(date).split("-");
  return `${day}/${month}/${year} ${formatEventClock(date)}`;
}

async function participants(eventId: string) {
  const [guests, tickets] = await Promise.all([
    prisma.eventGuest.findMany({ where: { eventId }, include: { table: true } }),
    prisma.ticket.findMany({
      where: { eventId },
      include: {
        table: true,
        ticketType: { select: { name: true } },
        order: { select: { buyerName: true, buyerPhone: true, buyerEmail: true } },
        scans: { where: { result: "OK" }, orderBy: { scannedAt: "asc" }, take: 1, select: { scannedAt: true } },
      },
    }),
  ]);
  const rows = [
    ...guests.map((guest) => [
      guest.fullName, "Invité", guest.accessType, tableTitle(guest.table), csvPhone(guest.phone), "", "", "",
      stamp(guest.arrivedAt), guest.note,
    ]),
    ...tickets.map((ticket) => [
      ticket.holderName, "Billet", ticket.ticketType.name, tableTitle(ticket.table), csvPhone(ticket.order.buyerPhone),
      ticket.order.buyerEmail, ticket.publicCode, ticketStatusLabel(ticket.status),
      stamp(ticket.scans[0]?.scannedAt), ticket.order.buyerName === ticket.holderName ? "" : `Acheté par ${ticket.order.buyerName}`,
    ]),
  ].sort((a, b) => a[0].localeCompare(b[0], "fr"));
  return [
    ["Nom", "Origine", "Type d’accès", "Table", "Téléphone", "E-mail", "Billet", "Statut", "Arrivée", "Note"],
    ...rows,
  ];
}

async function sales(eventId: string) {
  const orders = await prisma.ticketOrder.findMany({
    where: { eventId, status: { in: ["PAID", "REFUNDED"] } },
    include: { items: { include: { ticketType: { select: { name: true } } } }, payment: { select: { paymentMethod: true } } },
    orderBy: { createdAt: "asc" },
  });
  return [
    ["Date", "Commande", "Acheteur", "Téléphone", "E-mail", "Billet", "Quantité", "Prix unitaire", "Total", "Devise", "Moyen", "Statut"],
    ...orders.flatMap((order) =>
      order.items.map((item) => [
        stamp(order.createdAt), order.orderNumber, order.buyerName, csvPhone(order.buyerPhone), order.buyerEmail,
        item.ticketType.name, item.quantity, item.unitPrice, item.quantity * item.unitPrice, order.currency,
        order.payment?.paymentMethod || (order.amount ? "" : "Gratuit"), orderStatusLabel(order.status),
      ])
    ),
  ];
}

async function arrivals(eventId: string) {
  const [guests, scans] = await Promise.all([
    prisma.eventGuest.findMany({
      where: { eventId, arrivedAt: { not: null } },
      include: { table: true, arrivedByStaff: { select: { name: true } } },
    }),
    prisma.ticketScan.findMany({
      where: { eventId, result: "OK" },
      include: {
        staff: { select: { name: true } },
        ticket: { include: { table: true, ticketType: { select: { name: true } } } },
      },
    }),
  ]);
  const rows = [
    ...guests.map((guest) => ({
      at: guest.arrivedAt as Date,
      cells: [guest.fullName, "Invité", guest.accessType, tableTitle(guest.table), "", guest.arrivedByStaff?.name || ""],
    })),
    ...scans.map((scan) => ({
      at: scan.scannedAt,
      cells: [
        scan.ticket.holderName, "Billet", scan.ticket.ticketType.name, tableTitle(scan.ticket.table),
        scan.ticket.publicCode, scan.staff?.name || "",
      ],
    })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  return [
    ["Arrivée", "Nom", "Origine", "Type d’accès", "Table", "Billet", "Accueilli par"],
    ...rows.map((row) => [stamp(row.at), ...row.cells]),
  ];
}

export async function buildEventReport(eventId: string, kind: ReportKind) {
  const rows = kind === "participants" ? participants : kind === "ventes" ? sales : arrivals;
  return toCsv(await rows(eventId));
}
