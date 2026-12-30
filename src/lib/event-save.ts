import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formBool, formDate, formDateTime, formInt, formOptionalId, formString } from "@/lib/admin";
import { applyPublicWrites } from "@/lib/cache";
import { snapshotEvent, writeEventAudit } from "@/lib/event-audit";
import { eventCapacityError, ticketQuantityFloorError } from "@/lib/event-capacity";
import { deriveEventBounds } from "@/lib/event-schedule";
import { isCinetPayAmount, normalizeEventCurrency } from "@/lib/events";
import { prisma } from "@/lib/prisma";
import { applyEventCancellation } from "@/lib/ticket-lifecycle";
import { createSlug } from "@/lib/utils";

const eventSchema = z.object({
  title: z.string().min(2).max(220),
  summary: z.string().max(400).optional().default(""),
  description: z.string().optional().default(""),
  poster: z.string().optional().default(""),
  startsAt: z.date(),
  endsAt: z.date().nullable().optional(),
  venueName: z.string().max(220).optional().default(""),
  address: z.string().max(300).optional().default(""),
  city: z.string().max(120).optional().default(""),
  categoryId: z.string().nullable().optional(),
  capacity: z.number().int().min(0).optional().default(0),
  status: z.enum(["DRAFT", "PENDING_REVIEW", "PUBLISHED", "SOLD_OUT", "ENDED", "CANCELLED"]),
  currency: z.enum(["CDF", "USD"]).optional().default("CDF"),
  salesOpensAt: z.date().nullable().optional(),
  salesClosesAt: z.date().nullable().optional(),
  featured: z.boolean(),
});

const ticketTypeSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(2).max(120),
  description: z.string().optional().default(""),
  benefits: z.string().optional().default(""),
  price: z.number().int().min(0),
  quantity: z.number().int().min(0),
  maxPerOrder: z.number().int().min(1).max(50).optional().default(6),
  visible: z.boolean().optional().default(true),
  sessionKeys: z.array(z.string()).optional().default([]),
});

async function uniqueEventSlug(base: string, excludeId?: string) {
  const slug = createSlug(base);
  let i = 0;
  while (true) {
    const candidate = i === 0 ? slug : `${slug}-${i}`;
    const existing = await prisma.event.findUnique({ where: { slug: candidate } });
    if (!existing || existing.id === excludeId) return candidate;
    i += 1;
  }
}

function parseTicketTypes(raw: string) {
  if (!raw.trim()) return [] as z.infer<typeof ticketTypeSchema>[];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((row) => {
        const item = ticketTypeSchema.safeParse({
          id: typeof row?.id === "string" && row.id ? row.id : undefined,
          name: String(row?.name || "").trim(),
          description: String(row?.description || ""),
          benefits: String(row?.benefits || ""),
          price: Number.parseInt(String(row?.price ?? "0"), 10) || 0,
          quantity: Number.parseInt(String(row?.quantity ?? "0"), 10) || 0,
          maxPerOrder: Number.parseInt(String(row?.maxPerOrder ?? "6"), 10) || 6,
          visible: row?.visible !== false && row?.visible !== "0",
          sessionKeys: Array.isArray(row?.sessionKeys)
            ? row.sessionKeys.map((key: unknown) => String(key || "").trim()).filter(Boolean)
            : [],
        });
        return item.success ? item.data : null;
      })
      .filter((row): row is z.infer<typeof ticketTypeSchema> => Boolean(row));
  } catch {
    return [];
  }
}

type SessionDraft = {
  key: string;
  id?: string;
  startsAt: Date;
  endsAt: Date | null;
  access: "PAID" | "FREE";
};

function parseSessions(raw: string): SessionDraft[] {
  if (!raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const items: SessionDraft[] = [];
    for (const row of parsed) {
      const startsAt = row?.startsAt ? new Date(String(row.startsAt)) : null;
      if (!startsAt || Number.isNaN(startsAt.getTime())) continue;
      const endsRaw = row?.endsAt ? new Date(String(row.endsAt)) : null;
      const endsAt = endsRaw && !Number.isNaN(endsRaw.getTime()) ? endsRaw : null;
      items.push({
        key: String(row?.key || row?.id || `tmp-${items.length}`),
        id: typeof row?.id === "string" && row.id && !row.id.startsWith("tmp-") ? row.id : undefined,
        startsAt,
        endsAt,
        access: row?.access === "FREE" ? "FREE" : "PAID",
      });
    }
    return items.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  } catch {
    return [];
  }
}

type GalleryItem = { id?: string; url: string };

function parseGallery(raw: string): GalleryItem[] {
  if (!raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const items: GalleryItem[] = [];
    for (const row of parsed) {
      const url = String(row?.url || "").trim();
      if (!url) continue;
      const id = typeof row?.id === "string" && row.id ? row.id : undefined;
      items.push({ id, url });
    }
    return items;
  } catch {
    return [];
  }
}

export function revalidateEvents(slug?: string) {
  revalidatePath("/admin/evenements");
  revalidatePath("/admin");
  revalidatePath("/organisateur", "layout");
  revalidatePath("/evenements");
  if (slug) revalidatePath(`/evenements/${slug}`);
  applyPublicWrites();
}

/** Valeurs du formulaire d'événement, communes à l'administration et à l'espace organisateur. */
export function parseEventForm(formData: FormData, statusOverride?: string) {
  const ticketTypes = parseTicketTypes(formString(formData, "ticketTypes"));
  const sessions = parseSessions(formString(formData, "sessions"));
  const bounds = deriveEventBounds(sessions);
  const parsed = eventSchema.safeParse({
    title: formString(formData, "title"),
    summary: formString(formData, "summary"),
    description: formString(formData, "description"),
    poster: formString(formData, "poster"),
    startsAt: bounds?.startsAt || formDate(formData, "startsAt"),
    endsAt: bounds?.endsAt || formDate(formData, "endsAt"),
    venueName: formString(formData, "venueName"),
    address: formString(formData, "address"),
    city: formString(formData, "city"),
    categoryId: formOptionalId(formData, "categoryId"),
    capacity: formInt(formData, "capacity", 0),
    status: statusOverride || formString(formData, "status") || "DRAFT",
    currency: normalizeEventCurrency(formString(formData, "currency")),
    salesOpensAt: formDateTime(formData, "salesOpensAtDate", "salesOpensAtTime", "00:00"),
    salesClosesAt: formDateTime(formData, "salesClosesAtDate", "salesClosesAtTime", "23:59"),
    featured: formBool(formData, "featured"),
  });
  if (!parsed.success || !sessions.length) {
    return {
      ok: false as const,
      message: "Veuillez corriger le formulaire (titre et au moins une journée avec date et heure).",
      fieldErrors: parsed.success
        ? undefined
        : (parsed.error.flatten().fieldErrors as Record<string, string[]>),
    };
  }
  return { ok: true as const, form: { data: parsed.data, ticketTypes, sessions } };
}

export type EventFormValues = Extract<ReturnType<typeof parseEventForm>, { ok: true }>["form"];

export function parseEventGallery(formData: FormData) {
  return parseGallery(formString(formData, "gallery"));
}

type SaveOptions = {
  id: string | null;
  actorId: string;
  /** Absent : l'organisateur ne change pas (ou l'auteur, à la création). */
  organizerId?: string | null;
  /** Absente : la galerie existante ne change pas. */
  gallery?: GalleryItem[];
  /** Contrôle la fiche comme si elle allait être publiée. */
  checkAsPublished?: boolean;
  submitted?: boolean;
  /** Écrit avec l'événement, dans la même transaction. */
  extra?: { reviewNote?: string; pendingJson?: string };
  auditAction?: "REVIEW_REQUESTED" | "REVIEW_ACCEPTED";
  /** Envoi que l'administrateur a sous les yeux : refusé si l'organisateur a renvoyé autre chose depuis. */
  expectedSubmittedAt?: Date | null;
};

export async function checkEvent(form: EventFormValues, id: string | null, asPublished = false) {
  const { data, ticketTypes, sessions } = form;
  const status = asPublished ? "PUBLISHED" : data.status;
  const paidDays = sessions.filter((session) => session.access === "PAID");
  if (status === "PUBLISHED" && ticketTypes.some((type) => type.visible !== false) && !paidDays.length) {
    return {
      ok: false as const,
      message:
        "Pour vendre des billets, au moins une journée doit être payante. Sinon passez toutes les journées en entrée libre et retirez les tarifs.",
    };
  }

  const previous = id
    ? await prisma.event.findUnique({
        where: { id },
        include: {
          ticketTypes: {
            select: { id: true, name: true, quantity: true, soldCount: true, reservedCount: true, price: true },
          },
        },
      })
    : null;
  if (id && !previous) return { ok: false as const, message: "Événement introuvable." };

  const currentById = new Map((previous?.ticketTypes || []).map((type) => [type.id, type]));
  const takenSeats = ticketTypes.reduce((sum, type) => {
    const existing = type.id ? currentById.get(type.id) : undefined;
    return sum + (existing ? existing.soldCount + existing.reservedCount : 0);
  }, 0);
  const currencyLocked = Boolean(
    previous?.ticketTypes.some((type) => type.soldCount > 0 || type.reservedCount > 0)
  );
  const currency = normalizeEventCurrency(currencyLocked ? previous?.currency : data.currency);

  const invalidPrice = ticketTypes.find((type) => type.price > 0 && !isCinetPayAmount(type.price, currency));
  if (invalidPrice) {
    return {
      ok: false as const,
      message:
        currency === "USD"
          ? `Le prix « ${invalidPrice.name} » doit être un nombre entier de dollars.`
          : `Le prix « ${invalidPrice.name} » doit être un multiple de 5 (exigence CinetPay).`,
    };
  }

  const capacityMessage = eventCapacityError({
    capacity: data.capacity || 0,
    status,
    quantities: ticketTypes.map((type) => type.quantity),
    takenSeats,
  });
  if (capacityMessage) return { ok: false as const, message: capacityMessage };
  return { ok: true as const, previous, currency };
}

export async function persistEvent(form: EventFormValues, options: SaveOptions) {
  const { id, actorId, organizerId, gallery } = options;
  const checked = await checkEvent(form, id, options.checkAsPublished);
  if (!checked.ok) return checked;
  const { previous, currency } = checked;
  const { data, ticketTypes, sessions } = form;
  const paidSessionKeys = sessions.filter((session) => session.access === "PAID").map((session) => session.key);

  if (organizerId) {
    const organizer = await prisma.user.findUnique({ where: { id: organizerId }, select: { id: true } });
    if (!organizer) return { ok: false as const, message: "Organisateur introuvable." };
  }

  const goingCancelled = data.status === "CANCELLED" && previous?.status !== "CANCELLED";
  // Une fois l'événement montré au public, son adresse ne change plus : les liens partagés restent valables.
  const keepSlug = previous && previous.status !== "DRAFT" && previous.status !== "PENDING_REVIEW";
  const slug = keepSlug ? previous.slug : await uniqueEventSlug(data.title, id || undefined);
  const payload = {
    title: data.title,
    slug,
    summary: data.summary || "",
    description: data.description || "",
    poster: data.poster || "",
    startsAt: data.startsAt,
    endsAt: data.endsAt,
    venueName: data.venueName || "",
    address: data.address || "",
    city: data.city || "",
    categoryId: data.categoryId,
    capacity: data.capacity || 0,
    status: goingCancelled ? previous?.status || "DRAFT" : data.status,
    currency,
    salesOpensAt: data.salesOpensAt,
    salesClosesAt: data.salesClosesAt,
    featured: data.featured,
    ...(options.submitted ? { submittedAt: new Date() } : {}),
    ...options.extra,
  };

  try {
    const event = await prisma.$transaction(async (tx) => {
    if (id && options.expectedSubmittedAt !== undefined) {
      await tx.$executeRaw`SELECT 1 FROM "Event" WHERE id = ${id} FOR UPDATE`;
      const now = await tx.event.findUnique({ where: { id }, select: { submittedAt: true } });
      if (now?.submittedAt?.getTime() !== options.expectedSubmittedAt?.getTime()) {
        throw new Error("L’organisateur a modifié sa demande entre-temps. Rechargez la page.");
      }
    }
    const saved = id
      ? await tx.event.update({
          where: { id },
          data: {
            ...payload,
            ...(organizerId ? { organizerId } : {}),
          },
        })
      : await tx.event.create({
          data: { ...payload, organizerId: organizerId || actorId },
        });

    const keyToSessionId = new Map<string, string>();
    const keepSessionIds: string[] = [];
    for (const [index, day] of sessions.entries()) {
      const sessionData = {
        startsAt: day.startsAt,
        endsAt: day.endsAt,
        access: day.access,
        sortOrder: index,
        label: day.access === "FREE" ? "Entrée libre" : "",
      };
      if (day.id) {
        const existing = await tx.eventSession.findFirst({
          where: { id: day.id, eventId: saved.id },
        });
        if (existing) {
          await tx.eventSession.update({ where: { id: existing.id }, data: sessionData });
          keyToSessionId.set(day.key, existing.id);
          keepSessionIds.push(existing.id);
          continue;
        }
      }
      const created = await tx.eventSession.create({
        data: { ...sessionData, eventId: saved.id },
      });
      keyToSessionId.set(day.key, created.id);
      keepSessionIds.push(created.id);
    }
    await tx.eventSession.deleteMany({
      where: { eventId: saved.id, ...(keepSessionIds.length ? { id: { notIn: keepSessionIds } } : {}) },
    });

    const keepIds: string[] = [];
    const typeLinks: { id: string; sessionKeys: string[] }[] = [];
    for (const [index, type] of ticketTypes.entries()) {
      const typeData = {
        name: type.name,
        description: type.description || "",
        benefits: type.benefits || "",
        price: type.price,
        quantity: type.quantity,
        maxPerOrder: type.maxPerOrder || 6,
        visible: type.visible !== false,
        sortOrder: index,
      };
      if (type.id) {
        const existing = await tx.ticketType.findFirst({
          where: { id: type.id, eventId: saved.id },
        });
        if (!existing) continue;
        const floor = ticketQuantityFloorError(
          existing.name,
          type.quantity,
          existing.soldCount,
          existing.reservedCount
        );
        if (floor) throw new Error(floor);
        await tx.ticketType.update({ where: { id: existing.id }, data: typeData });
        keepIds.push(existing.id);
        typeLinks.push({ id: existing.id, sessionKeys: type.sessionKeys || [] });
      } else {
        const created = await tx.ticketType.create({
          data: { ...typeData, eventId: saved.id },
        });
        keepIds.push(created.id);
        typeLinks.push({ id: created.id, sessionKeys: type.sessionKeys || [] });
      }
    }

    const removable = await tx.ticketType.findMany({
      where: { eventId: saved.id, id: { notIn: keepIds } },
      select: { id: true, soldCount: true, reservedCount: true, name: true },
    });
    const locked = removable.find((type) => type.soldCount + type.reservedCount > 0);
    if (locked) {
      throw new Error(
        `Impossible de retirer « ${locked.name} » : des places sont déjà vendues ou réservées.`
      );
    }
    if (removable.length) {
      await tx.ticketType.deleteMany({ where: { id: { in: removable.map((type) => type.id) } } });
    }

    for (const link of typeLinks) {
      const keys = link.sessionKeys.length
        ? link.sessionKeys.filter((key) => paidSessionKeys.includes(key))
        : paidSessionKeys;
      const sessionIds = [...new Set(keys.map((key) => keyToSessionId.get(key)).filter(Boolean))] as string[];
      await tx.ticketTypeSession.deleteMany({ where: { ticketTypeId: link.id } });
      if (sessionIds.length) {
        await tx.ticketTypeSession.createMany({
          data: sessionIds.map((sessionId) => ({ ticketTypeId: link.id, sessionId })),
        });
      }
    }

    if (gallery) {
    const keepMediaIds: string[] = [];
    for (const item of gallery) {
      if (item.id) {
        const existing = await tx.mediaAsset.findFirst({
          where: { id: item.id, eventId: saved.id },
        });
        if (!existing) continue;
        await tx.mediaAsset.update({
          where: { id: existing.id },
          data: { url: item.url, title: saved.title, kind: "IMAGE" },
        });
        keepMediaIds.push(existing.id);
      } else {
        const created = await tx.mediaAsset.create({
          data: {
            title: saved.title,
            url: item.url,
            kind: "IMAGE",
            category: "EVENEMENTS",
            eventId: saved.id,
          },
        });
        keepMediaIds.push(created.id);
      }
    }
    await tx.mediaAsset.updateMany({
      where: {
        eventId: saved.id,
        ...(keepMediaIds.length ? { id: { notIn: keepMediaIds } } : {}),
      },
      data: { eventId: null },
    });
    }

    if (goingCancelled || (!previous && data.status === "CANCELLED")) {
      await applyEventCancellation(tx, saved.id, actorId);
    } else {
      await writeEventAudit(tx, {
        eventId: saved.id,
        actorId: actorId,
        action: options.auditAction || (previous ? "EVENT_UPDATED" : "EVENT_CREATED"),
        summary: previous
          ? `Enregistré · ${data.status} · capacité ${data.capacity}`
          : `Créé · ${data.title}`,
        beforeJson: previous ? snapshotEvent(previous) : "",
        afterJson: snapshotEvent({
          title: data.title,
          status: data.status,
          capacity: data.capacity,
          ticketTypes: ticketTypes.map((type) => ({
            name: type.name,
            quantity: type.quantity,
            soldCount: type.id
              ? previous?.ticketTypes.find((row) => row.id === type.id)?.soldCount || 0
              : 0,
            reservedCount: type.id
              ? previous?.ticketTypes.find((row) => row.id === type.id)?.reservedCount || 0
              : 0,
            price: type.price,
          })),
        }),
      });
    }

    return saved;
    });
    return { ok: true as const, event };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Impossible d’enregistrer l’événement.",
    };
  }
}
