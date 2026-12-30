"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formInt, formString, type AdminActionState } from "@/lib/admin";
import { auth } from "@/lib/auth";
import { writeEventAudit } from "@/lib/event-audit";
import { SEATED_TICKETS } from "@/lib/event-seating";
import { foldText, guestKey, readGuestCsv, tableTitle } from "@/lib/guest-list";
import { getEventAccess } from "@/lib/organizer";
import { prisma } from "@/lib/prisma";

const DENIED: AdminActionState = { ok: false, message: "Vous n’avez pas accès à cet événement." };

async function manager(formData: FormData) {
  const session = await auth();
  const eventId = formString(formData, "eventId");
  if (!session?.user?.id || !eventId) return null;
  const access = await getEventAccess(session.user.id, session.user.role, eventId);
  return access.manage ? { userId: session.user.id, eventId } : null;
}

function refreshEvent() {
  revalidatePath("/organisateur", "layout");
}

async function ownTable(eventId: string, tableId: string) {
  return tableId ? prisma.eventTable.findFirst({ where: { id: tableId, eventId } }) : null;
}

/** Une table pleine n'empêche rien : l'organisateur est seulement averti. */
async function fullTableWarning(table: { id: string; name: string; label: string; seats: number } | null) {
  if (!table?.seats) return "";
  const [guests, tickets] = await Promise.all([
    prisma.eventGuest.count({ where: { tableId: table.id } }),
    prisma.ticket.count({ where: { tableId: table.id, ...SEATED_TICKETS } }),
  ]);
  const taken = guests + tickets;
  return taken > table.seats
    ? ` Attention : ${tableTitle(table)} compte ${taken} personnes pour ${table.seats} places.`
    : "";
}

const guestSchema = z.object({
  fullName: z.string().min(2, "Indiquez le nom de l’invité.").max(120),
  phone: z.string().max(40),
  accessType: z.string().max(40),
  note: z.string().max(300),
});

export async function saveGuest(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const access = await manager(formData);
  if (!access) return DENIED;
  const parsed = guestSchema.safeParse({
    fullName: formString(formData, "fullName").replace(/\s+/g, " "),
    phone: formString(formData, "phone"),
    accessType: formString(formData, "accessType"),
    note: formString(formData, "note"),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };

  const id = formString(formData, "id");
  const tableId = formString(formData, "tableId");
  const table = await ownTable(access.eventId, tableId);
  if (tableId && !table) return { ok: false, message: "Cette table n’existe plus. Rechargez la page." };
  const data = { ...parsed.data, tableId: table?.id ?? null };

  if (id) {
    const { count } = await prisma.eventGuest.updateMany({ where: { id, eventId: access.eventId }, data });
    if (!count) return { ok: false, message: "Cet invité n’existe plus. Rechargez la page." };
  } else {
    await prisma.eventGuest.create({ data: { ...data, eventId: access.eventId } });
  }
  refreshEvent();
  return {
    ok: true,
    message: `${parsed.data.fullName} ${id ? "est à jour" : "est sur la liste"}.${await fullTableWarning(table)}`,
  };
}

export async function deleteGuest(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const access = await manager(formData);
  if (!access) return DENIED;
  const { count } = await prisma.eventGuest.deleteMany({
    where: { id: formString(formData, "id"), eventId: access.eventId, arrivedAt: null },
  });
  refreshEvent();
  return count
    ? { ok: true, message: "Invité retiré." }
    : { ok: false, message: "Cet invité est déjà arrivé, ou n’est plus sur la liste." };
}

export async function undoGuestArrival(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const access = await manager(formData);
  if (!access) return DENIED;
  const id = formString(formData, "id");
  const done = await prisma.$transaction(async (tx) => {
    const { count } = await tx.eventGuest.updateMany({
      where: { id, eventId: access.eventId, arrivedAt: { not: null } },
      data: { arrivedAt: null, arrivedByStaffId: null },
    });
    if (!count) return false;
    const guest = await tx.eventGuest.findUnique({ where: { id }, select: { fullName: true } });
    await writeEventAudit(tx, {
      eventId: access.eventId,
      actorId: access.userId,
      action: "GUEST_ARRIVAL_UNDONE",
      summary: `Arrivée annulée : ${guest?.fullName || "invité"}`,
    });
    return true;
  });
  refreshEvent();
  return done ? { ok: true, message: "Arrivée annulée." } : { ok: false, message: "Aucune arrivée à annuler." };
}

export async function importGuests(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const access = await manager(formData);
  if (!access) return DENIED;
  const { eventId } = access;
  const read = readGuestCsv(formString(formData, "csv"));
  if (read.error) return { ok: false, message: read.error };

  const result = await prisma.$transaction(async (tx) => {
    // Un seul import à la fois par événement : un double envoi ne crée pas de doublons.
    await tx.$executeRaw`SELECT 1 FROM "Event" WHERE id = ${eventId} FOR UPDATE`;
    const [existing, tables] = await Promise.all([
      tx.eventGuest.findMany({ where: { eventId }, select: { fullName: true, phone: true } }),
      tx.eventTable.findMany({ where: { eventId }, select: { id: true, name: true, sortOrder: true } }),
    ]);
    const known = new Set(existing.map(guestKey));
    const fresh = read.guests.filter((guest) => !known.has(guestKey(guest)));

    // « 5 » dans le fichier désigne aussi « Table 05 ».
    const tableKey = (name: string) => foldText(name).replace(/^table\s*/, "").replace(/^0+(?=\d)/, "");
    const byName = new Map(tables.map((table) => [tableKey(table.name), table.id]));
    const missing = new Map<string, string>();
    for (const guest of fresh) {
      const key = tableKey(guest.table);
      if (guest.table && !byName.has(key) && !missing.has(key)) {
        missing.set(key, /^\d+$/.test(guest.table) ? `Table ${guest.table.padStart(2, "0")}` : guest.table);
      }
    }
    if (missing.size) {
      const created = await tx.eventTable.createManyAndReturn({
        data: [...missing.values()].map((name) => ({ eventId, name })),
        select: { id: true, name: true },
      });
      for (const table of created) byName.set(tableKey(table.name), table.id);
    }
    await tx.eventGuest.createMany({
      data: fresh.map(({ table, ...guest }) => ({
        ...guest,
        eventId,
        tableId: table ? byName.get(tableKey(table)) : null,
      })),
    });
    return { added: fresh.length, known: read.guests.length - fresh.length, tables: missing.size };
  }, { timeout: 20_000 });

  refreshEvent();
  const parts = [`${result.added} invité${result.added > 1 ? "s" : ""} ajouté${result.added > 1 ? "s" : ""}.`];
  if (result.known) parts.push(`${result.known} déjà sur la liste.`);
  if (read.skipped) parts.push(`${read.skipped} ligne${read.skipped > 1 ? "s" : ""} ignorée${read.skipped > 1 ? "s" : ""} (sans nom ou en double).`);
  if (result.tables) parts.push(`${result.tables} table${result.tables > 1 ? "s créées" : " créée"} : précisez leurs places.`);
  return { ok: true, message: parts.join(" ") };
}

const MAX_TABLES = 300;

export async function saveTable(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const access = await manager(formData);
  if (!access) return DENIED;
  const { eventId } = access;
  const id = formString(formData, "id");
  const name = formString(formData, "name").replace(/\s+/g, " ").slice(0, 60);
  const label = formString(formData, "label").slice(0, 60);
  const seats = Math.min(1000, Math.max(0, formInt(formData, "seats", 0)));
  const count = id ? 1 : Math.min(100, Math.max(1, formInt(formData, "count", 1)));
  if (!name) return { ok: false, message: "Donnez un nom à la table." };

  const others = await prisma.eventTable.findMany({
    where: { eventId, ...(id ? { id: { not: id } } : {}) },
    select: { name: true },
  });
  const used = new Set(others.map((table) => foldText(table.name)));
  if (count === 1) {
    if (used.has(foldText(name))) return { ok: false, message: `« ${name} » existe déjà.` };
    if (id) {
      const updated = await prisma.eventTable.updateMany({ where: { id, eventId }, data: { name, label, seats } });
      if (!updated.count) return { ok: false, message: "Cette table n’existe plus. Rechargez la page." };
      refreshEvent();
      return { ok: true, message: `${name} est à jour.` };
    }
  }
  if (others.length + count > MAX_TABLES) return { ok: false, message: `${MAX_TABLES} tables maximum.` };

  const names: string[] = count === 1 ? [name] : [];
  for (let number = 1; names.length < count; number += 1) {
    const next = `${name} ${String(number).padStart(2, "0")}`;
    if (!used.has(foldText(next))) names.push(next);
  }
  const created = await prisma.eventTable.createMany({
    data: names.map((value) => ({ eventId, name: value, label, seats })),
    skipDuplicates: true,
  });
  refreshEvent();
  return { ok: true, message: created.count > 1 ? `${created.count} tables ajoutées.` : `${names[0]} ajoutée.` };
}

export async function deleteTable(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const access = await manager(formData);
  if (!access) return DENIED;
  const { count } = await prisma.eventTable.deleteMany({
    where: { id: formString(formData, "id"), eventId: access.eventId },
  });
  refreshEvent();
  return count ? { ok: true, message: "Table supprimée." } : { ok: false, message: "Cette table n’existe plus." };
}

/** Place un invité ou un acheteur à une table (vide : aucune table). */
export async function assignTable(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const access = await manager(formData);
  if (!access) return DENIED;
  const { eventId } = access;
  const id = formString(formData, "id");
  const tableId = formString(formData, "tableId");
  const table = await ownTable(eventId, tableId);
  if (tableId && !table) return { ok: false, message: "Cette table n’existe plus. Rechargez la page." };
  const change = { where: { id, eventId }, data: { tableId: table?.id ?? null } };
  const { count } =
    formString(formData, "kind") === "ticket"
      ? await prisma.ticket.updateMany(change)
      : await prisma.eventGuest.updateMany(change);
  if (!count) return { ok: false, message: "Personne introuvable. Rechargez la page." };
  refreshEvent();
  return { ok: true, message: `${table ? tableTitle(table) : "Sans table"}.${await fullTableWarning(table)}` };
}

/** Nom du porteur : l'acheteur ou l'organisateur, tant que le billet n'a pas servi. */
export async function renameTicket(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const session = await auth();
  if (!session?.user?.id) return DENIED;
  const id = formString(formData, "id");
  const holderName = formString(formData, "holderName").replace(/\s+/g, " ").slice(0, 120);
  if (holderName.length < 2) return { ok: false, message: "Indiquez le nom de la personne." };
  const ticket = await prisma.ticket.findUnique({ where: { id }, select: { userId: true, eventId: true } });
  if (!ticket) return { ok: false, message: "Billet introuvable." };
  if (
    ticket.userId !== session.user.id &&
    !(await getEventAccess(session.user.id, session.user.role, ticket.eventId)).manage
  ) {
    return DENIED;
  }
  const { count } = await prisma.ticket.updateMany({
    where: { id, status: "VALID", order: { status: "PAID" }, scans: { none: { result: "OK" } } },
    data: { holderName },
  });
  if (!count) return { ok: false, message: "Ce billet a déjà servi ou n’est plus valable : le nom ne change plus." };
  refreshEvent();
  revalidatePath(`/compte/billets/${id}`);
  return { ok: true, message: "Nom enregistré." };
}
