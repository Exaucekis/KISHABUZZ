"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  formBool,
  formOptionalId,
  formString,
  requireAdmin,
  type AdminActionState,
} from "@/lib/admin";
import { eventCapacityError, isLiveEventStatus } from "@/lib/event-capacity";
import { snapshotEvent, writeEventAudit } from "@/lib/event-audit";
import { parseEventForm, parseEventGallery, persistEvent, revalidateEvents } from "@/lib/event-save";
import { canAccessAllOrganizerEvents } from "@/lib/organizer";
import { prisma } from "@/lib/prisma";
import { applyEventCancellation } from "@/lib/ticket-lifecycle";
import { createSlug } from "@/lib/utils";

/** Seuls un superadmin ou un admin valident ce qu'un organisateur a envoyé. */
const REVIEW_ONLY = "Seul un administrateur peut publier un événement envoyé par un organisateur.";

export async function saveEvent(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  const session = await requireAdmin();
  const id = formOptionalId(formData, "id");
  const parsed = parseEventForm(formData);
  if (!parsed.ok) return { ok: false, message: parsed.message, fieldErrors: parsed.fieldErrors };

  if (id && !canAccessAllOrganizerEvents(session.user.role)) {
    const current = await prisma.event.findUnique({ where: { id }, select: { status: true } });
    if (current?.status === "PENDING_REVIEW" && parsed.form.data.status !== "PENDING_REVIEW") {
      return { ok: false, message: REVIEW_ONLY };
    }
  }

  const result = await persistEvent(parsed.form, {
    id,
    actorId: session.user.id,
    organizerId: formOptionalId(formData, "organizerId"),
    gallery: parseEventGallery(formData),
  });
  if (!result.ok) return { ok: false, message: result.message };

  const { event } = result;
  revalidateEvents(event.slug);
  const tab = isLiveEventStatus(event.status) ? "en-cours" : "fiche";
  redirect(`/admin/evenements/${event.id}?onglet=${tab}&saved=1`);
}

export async function deleteEvent(formData: FormData) {
  await requireAdmin();
  const id = formString(formData, "id");
  if (!id) return;
  const orders = await prisma.ticketOrder.count({ where: { eventId: id } });
  if (orders) return;
  const event = await prisma.event.delete({ where: { id } });
  revalidateEvents(event.slug);
  redirect("/admin/evenements?vue=en-cours");
}

const EVENT_STATUS = new Set(["DRAFT", "PUBLISHED", "SOLD_OUT", "ENDED", "CANCELLED"]);

export async function setEventStatus(formData: FormData) {
  const session = await requireAdmin();
  const id = formString(formData, "id");
  const status = formString(formData, "status");
  if (!id || !EVENT_STATUS.has(status)) return;
  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      ticketTypes: {
        select: { name: true, quantity: true, soldCount: true, reservedCount: true, price: true },
      },
    },
  });
  if (!event) return;
  if (event.status === "PENDING_REVIEW" && !canAccessAllOrganizerEvents(session.user.role)) {
    redirect(`/admin/evenements/${id}?onglet=fiche&notice=${encodeURIComponent(REVIEW_ONLY)}`);
  }

  if (status === "DRAFT" && event.status !== "DRAFT") {
    const orders = await prisma.ticketOrder.count({ where: { eventId: id } });
    if (orders) {
      redirect(
        `/admin/evenements/${id}?onglet=en-cours&notice=${encodeURIComponent(
          "Impossible de dépublier : il y a des commandes. Annulez l’événement depuis l’onglet En cours."
        )}`
      );
    }
  }

  if (status === "CANCELLED") {
    await prisma.$transaction(async (tx) => {
      await applyEventCancellation(tx, id, session.user.id);
    });
    revalidateEvents(event.slug);
    return;
  }

  const capacityMessage = eventCapacityError({
    capacity: event.capacity,
    status,
    quantities: event.ticketTypes.map((type) => type.quantity),
    takenSeats: event.ticketTypes.reduce((sum, type) => sum + type.soldCount + type.reservedCount, 0),
  });
  if (capacityMessage) {
    redirect(`/admin/evenements/${event.id}?onglet=fiche&notice=${encodeURIComponent(capacityMessage)}`);
  }
  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.event.update({ where: { id }, data: { status } });
    await writeEventAudit(tx, {
      eventId: id,
      actorId: session.user.id,
      action: "STATUS_CHANGED",
      summary: `Statut ${event.status} → ${status}`,
      beforeJson: snapshotEvent(event),
      afterJson: snapshotEvent({ ...event, status }),
    });
    return next;
  });
  revalidateEvents(updated.slug);
  const tab = isLiveEventStatus(updated.status) ? "en-cours" : "fiche";
  redirect(`/admin/evenements/${updated.id}?onglet=${tab}`);
}

const categorySchema = z.object({
  name: z.string().min(2).max(80),
  description: z.string().optional().default(""),
  visible: z.boolean(),
});

export async function saveEventCategory(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAdmin();
  const id = formOptionalId(formData, "id");
  const parsed = categorySchema.safeParse({
    name: formString(formData, "name"),
    description: formString(formData, "description"),
    visible: formBool(formData, "visible"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Nom de catégorie trop court." };
  }
  let slug = createSlug(parsed.data.name);
  const clash = await prisma.eventCategory.findUnique({ where: { slug } });
  if (clash && clash.id !== id) slug = `${slug}-${Date.now().toString(36)}`;

  const payload = {
    name: parsed.data.name,
    slug,
    description: parsed.data.description || "",
    visible: parsed.data.visible,
  };
  if (id) await prisma.eventCategory.update({ where: { id }, data: payload });
  else {
    const last = await prisma.eventCategory.aggregate({ _max: { order: true } });
    await prisma.eventCategory.create({
      data: { ...payload, order: (last._max.order ?? 0) + 1 },
    });
  }
  revalidatePath("/admin/evenements");
  revalidatePath("/admin/evenements/categories");
  revalidatePath("/evenements");
  return { ok: true, message: "Catégorie enregistrée." };
}

export async function deleteEventCategory(formData: FormData) {
  await requireAdmin();
  const id = formString(formData, "id");
  if (!id) return;
  const used = await prisma.event.count({ where: { categoryId: id } });
  if (used) return;
  await prisma.eventCategory.delete({ where: { id } });
  revalidatePath("/admin/evenements/categories");
  revalidatePath("/evenements");
}
