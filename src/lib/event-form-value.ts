import { format } from "date-fns";
import type { EventFormValues } from "@/lib/event-save";

/**
 * Les heures sont mises en texte côté serveur, dans le fuseau où elles sont relues à l'enregistrement.
 * Converties dans le navigateur, elles se décalaient à chaque enregistrement.
 */
export function toFormDateTime(date: Date | null | undefined) {
  return date ? format(date, "yyyy-MM-dd'T'HH:mm") : "";
}

type SourceEvent = {
  id: string;
  title: string;
  summary: string;
  description: string;
  poster: string;
  startsAt: Date;
  venueName: string;
  address: string;
  city: string;
  categoryId: string | null;
  organizerId: string | null;
  capacity: number;
  status: string;
  currency: string;
  salesOpensAt: Date | null;
  salesClosesAt: Date | null;
  featured: boolean;
  sessions: { id: string; startsAt: Date; access: string }[];
  ticketTypes: {
    id: string;
    name: string;
    description: string;
    benefits: string;
    price: number;
    quantity: number;
    maxPerOrder: number;
    visible: boolean;
    soldCount: number;
    reservedCount: number;
    sessions: { sessionId: string }[];
  }[];
  media?: { id: string; url: string }[];
};

export type EventFormInitial = ReturnType<typeof eventFormInitial>;

/** Valeurs de départ du formulaire ; `requested` remplace celles d'un changement déjà demandé. */
export function eventFormInitial(event: SourceEvent, requested?: EventFormValues | null) {
  const data = requested?.data;
  const taken = new Map(event.ticketTypes.map((type) => [type.id, type]));
  return {
    id: event.id,
    title: data?.title ?? event.title,
    summary: event.summary,
    description: event.description,
    poster: data?.poster ?? event.poster,
    startsAt: toFormDateTime(event.startsAt),
    venueName: data?.venueName ?? event.venueName,
    address: data?.address ?? event.address,
    city: data?.city ?? event.city,
    categoryId: (data ? data.categoryId : event.categoryId) ?? null,
    organizerId: event.organizerId,
    capacity: data?.capacity ?? event.capacity,
    status: event.status,
    currency: data?.currency ?? event.currency,
    salesOpensAt: toFormDateTime(data ? data.salesOpensAt : event.salesOpensAt),
    salesClosesAt: toFormDateTime(data ? data.salesClosesAt : event.salesClosesAt),
    featured: event.featured,
    gallery: (event.media || []).map((item) => ({ id: item.id, url: item.url })),
    sessions: (requested?.sessions || event.sessions.map((day) => ({ ...day, key: day.id }))).map((day) => ({
      id: day.id,
      key: day.key,
      startsAt: toFormDateTime(day.startsAt),
      access: day.access,
    })),
    ticketTypes: requested
      ? requested.ticketTypes.map((type) => ({
          ...type,
          soldCount: (type.id && taken.get(type.id)?.soldCount) || 0,
          reservedCount: (type.id && taken.get(type.id)?.reservedCount) || 0,
        }))
      : event.ticketTypes.map((type) => ({
          id: type.id,
          name: type.name,
          description: type.description,
          benefits: type.benefits,
          price: type.price,
          quantity: type.quantity,
          maxPerOrder: type.maxPerOrder,
          visible: type.visible,
          soldCount: type.soldCount,
          reservedCount: type.reservedCount,
          sessionKeys: type.sessions.map((row) => row.sessionId),
        })),
  };
}
