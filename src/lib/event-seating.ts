import type { Prisma } from "@prisma/client";
import { sortTables } from "@/lib/guest-list";
import { prisma } from "@/lib/prisma";

/** Billets qui occupent une place : ni annulés, ni remboursés. */
export const SEATED_TICKETS = { status: { in: ["VALID", "USED"] } } satisfies Prisma.TicketWhereInput;

export async function listTables(eventId: string) {
  const tables = await prisma.eventTable.findMany({
    where: { eventId },
    include: { _count: { select: { guests: true, tickets: { where: SEATED_TICKETS } } } },
  });
  return sortTables(tables).map(({ _count, ...table }) => ({ ...table, taken: _count.guests + _count.tickets }));
}
