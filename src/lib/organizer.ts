import { asRole } from "@/lib/roles";
import { prisma } from "@/lib/prisma";
import { summarizeOrganizerEvent } from "@/lib/organizer-stats";

export async function listEventOrganizerOptions(currentId?: string | null) {
  return prisma.user.findMany({
    where: {
      OR: [
        { role: { in: ["SUPERADMIN", "ADMIN", "EDITOR", "AUTHOR"] } },
        ...(currentId ? [{ id: currentId }] : []),
        { organizedEvents: { some: {} } },
        { organizerProfile: { status: "APPROVED" } },
      ],
    },
    select: { id: true, name: true, email: true, role: true },
    orderBy: [{ name: "asc" }, { email: "asc" }],
    take: 200,
  });
}

export function canAccessAllOrganizerEvents(role: string | null | undefined) {
  const value = asRole(role);
  return value === "SUPERADMIN" || value === "ADMIN";
}

async function isSuspended(userId: string) {
  const profile = await prisma.organizerProfile.findUnique({ where: { userId }, select: { status: true } });
  return profile?.status === "SUSPENDED";
}

export async function canAccessOrganizerHome(userId: string, role: string | null | undefined) {
  if (canAccessAllOrganizerEvents(role)) return true;
  const profile = await prisma.organizerProfile.findUnique({ where: { userId }, select: { status: true } });
  if (profile?.status === "APPROVED") return true;
  if (profile?.status === "SUSPENDED") return false;
  const [managed, organized] = await Promise.all([
    prisma.eventStaff.count({ where: { userId, role: "MANAGER" } }),
    prisma.event.count({ where: { organizerId: userId } }),
  ]);
  return managed > 0 || organized > 0;
}

/** Créer un événement : KISHA BUZZ, ou un organisateur accepté. */
export async function canCreateOrganizerEvent(userId: string, role: string | null | undefined) {
  if (canAccessAllOrganizerEvents(role)) return true;
  const profile = await prisma.organizerProfile.findUnique({ where: { userId }, select: { status: true } });
  return profile?.status === "APPROVED";
}

export type EventAccess = {
  /** Fiche, demande de publication, équipe. */
  owner: boolean;
  /** Tableau de bord, invités, tables, rapports. */
  manage: boolean;
  /** Contrôle d'entrée. */
  scan: boolean;
};

const NO_ACCESS: EventAccess = { owner: false, manage: false, scan: false };

/** Droits d'une personne sur un événement. Un compte suspendu n'en a plus aucun. */
export async function getEventAccess(
  userId: string,
  role: string | null | undefined,
  eventId: string
): Promise<EventAccess> {
  if (canAccessAllOrganizerEvents(role)) return { owner: true, manage: true, scan: true };
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { organizerId: true, staff: { where: { userId }, select: { role: true } } },
  });
  if (!event) return NO_ACCESS;
  const owner = event.organizerId === userId;
  const staffRole = event.staff[0]?.role;
  if (!owner && !staffRole) return NO_ACCESS;
  if (await isSuspended(userId)) return NO_ACCESS;
  return { owner, manage: owner || staffRole === "MANAGER", scan: true };
}

export async function canManageEventDashboard(userId: string, role: string | null | undefined, eventId: string) {
  return (await getEventAccess(userId, role, eventId)).manage;
}

export async function listManagedEvents(userId: string, role: string | null | undefined) {
  if (canAccessAllOrganizerEvents(role)) {
    return prisma.event.findMany({
      include: {
        ticketTypes: { select: { quantity: true, soldCount: true, reservedCount: true, price: true } },
        orders: { where: { status: "PAID" }, select: { amount: true } },
      },
      orderBy: { startsAt: "desc" },
      take: 80,
    });
  }

  return prisma.event.findMany({
    where: {
      OR: [{ organizerId: userId }, { staff: { some: { userId, role: "MANAGER" } } }],
    },
    include: {
      ticketTypes: { select: { quantity: true, soldCount: true, reservedCount: true, price: true } },
      orders: { where: { status: "PAID" }, select: { amount: true } },
    },
    orderBy: { startsAt: "desc" },
  });
}

export async function getEventDashboard(eventId: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      category: { select: { name: true } },
      ticketTypes: { orderBy: { sortOrder: "asc" } },
      orders: {
        where: { status: { in: ["PAID", "AWAITING_PAYMENT", "PENDING", "REFUNDED"] } },
        include: {
          items: true,
          payment: { select: { status: true, paymentMethod: true, transactionId: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 120,
      },
      tickets: {
        include: { ticketType: { select: { name: true } }, table: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 50,
      },
      scans: {
        include: {
          ticket: { select: { publicCode: true, holderName: true } },
          staff: { select: { name: true } },
        },
        orderBy: { scannedAt: "desc" },
        take: 40,
      },
    },
  });
  if (!event) return null;

  // Billets entrés au moins une fois : un billet de plusieurs jours reste « Valide » après sa première entrée.
  const [scannedCount, ticketCount, guestCount, tableCount] = await Promise.all([
    prisma.ticket.count({ where: { eventId: event.id, status: { in: ["VALID", "USED"] }, scans: { some: { result: "OK" } } } }),
    prisma.ticket.count({ where: { eventId: event.id } }),
    prisma.eventGuest.count({ where: { eventId: event.id } }),
    prisma.eventTable.count({ where: { eventId: event.id } }),
  ]);
  const paidOrders = event.orders.filter((order) => order.status === "PAID");
  const refundedOrders = event.orders.filter((order) => order.status === "REFUNDED");
  const paidItems = paidOrders.flatMap((order) =>
    order.items.map((item) => ({
      ticketTypeId: item.ticketTypeId,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    }))
  );
  const stats = summarizeOrganizerEvent(event.ticketTypes, paidItems, scannedCount, event.capacity);

  return {
    event,
    stats,
    ticketCount,
    guestCount,
    tableCount,
    paidOrders,
    refundedOrders,
    pendingOrders: event.orders.filter((order) => order.status !== "PAID" && order.status !== "REFUNDED"),
  };
}
