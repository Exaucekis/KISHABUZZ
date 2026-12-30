import type { EventFormValues } from "@/lib/event-save";
import { formatMoney } from "@/lib/events";
import { formatDate } from "@/lib/utils";

/** Champs du formulaire gardés quand un organisateur demande un changement sur un événement publié. */
export const REVIEW_FIELDS = [
  "title",
  "poster",
  "sessions",
  "venueName",
  "address",
  "city",
  "categoryId",
  "capacity",
  "currency",
  "salesOpensAtDate",
  "salesOpensAtTime",
  "salesClosesAtDate",
  "salesClosesAtTime",
  "ticketTypes",
] as const;

export type ReviewChange = { label: string; before: string; after: string };

type CurrentEvent = {
  title: string;
  poster: string;
  venueName: string;
  address: string;
  city: string;
  categoryId: string | null;
  capacity: number;
  currency: string;
  salesOpensAt: Date | null;
  salesClosesAt: Date | null;
  sessions: { id: string; startsAt: Date; access: string }[];
  ticketTypes: {
    name: string;
    price: number;
    quantity: number;
    maxPerOrder: number;
    visible: boolean;
    benefits: string;
    sessions: { sessionId: string }[];
  }[];
};

const when = (date: Date | null | undefined) => (date ? formatDate(date, "d MMM yyyy HH:mm") : "—");

function describeDays(sessions: { startsAt: Date; access: string }[]) {
  return sessions
    .map((day) => `${when(day.startsAt)}${day.access === "FREE" ? " (entrée libre)" : ""}`)
    .sort()
    .join("\n");
}

/** Ce qui change entre l'événement en ligne et le formulaire envoyé, en clair pour la personne qui valide. */
export function describeEventChanges(
  current: CurrentEvent,
  form: EventFormValues,
  categoryName: (id: string | null | undefined) => string = (id) => id || "—"
): ReviewChange[] {
  const { data, ticketTypes, sessions } = form;
  const currentPaid = current.sessions.filter((day) => day.access !== "FREE");
  const nextPaid = sessions.filter((day) => day.access !== "FREE");
  const days = (keys: string[], all: { key: string; startsAt: Date }[]) => {
    const chosen = all.filter((day) => keys.includes(day.key));
    return !chosen.length || chosen.length === all.length
      ? ""
      : ` · ${chosen.map((day) => formatDate(day.startsAt, "d MMM")).join(", ")}`;
  };
  const type = (row: {
    name: string;
    price: number;
    quantity: number;
    maxPerOrder: number;
    visible: boolean;
    benefits: string;
  }, currency: string, suffix: string) =>
    `${row.name} : ${formatMoney(row.price, currency)}, ${row.quantity} places, ${row.maxPerOrder} max par commande${
      row.visible ? "" : ", masqué"
    }${suffix}${row.benefits ? ` · ${row.benefits}` : ""}`;

  const rows: ReviewChange[] = [
    { label: "Titre", before: current.title, after: data.title },
    { label: "Affiche", before: current.poster, after: data.poster },
    { label: "Journées", before: describeDays(current.sessions), after: describeDays(sessions) },
    { label: "Lieu", before: current.venueName, after: data.venueName },
    { label: "Adresse", before: current.address, after: data.address },
    { label: "Ville", before: current.city, after: data.city },
    { label: "Catégorie", before: categoryName(current.categoryId), after: categoryName(data.categoryId) },
    { label: "Capacité", before: String(current.capacity), after: String(data.capacity) },
    { label: "Ouverture des ventes", before: when(current.salesOpensAt), after: when(data.salesOpensAt) },
    { label: "Fermeture des ventes", before: when(current.salesClosesAt), after: when(data.salesClosesAt) },
    {
      label: "Billets",
      before: current.ticketTypes
        .map((row) =>
          type(
            row,
            current.currency,
            days(
              row.sessions.map((link) => link.sessionId),
              currentPaid.map((day) => ({ key: day.id, startsAt: day.startsAt }))
            )
          )
        )
        .join("\n"),
      after: ticketTypes
        .map((row) => type(row, data.currency, days(row.sessionKeys, nextPaid)))
        .join("\n"),
    },
  ];
  return rows.filter((row) => row.before !== row.after);
}

export function reviewFieldsToJson(formData: FormData) {
  return JSON.stringify(Object.fromEntries(REVIEW_FIELDS.map((name) => [name, String(formData.get(name) ?? "")])));
}

/** Recompose le formulaire demandé ; les textes libres restent ceux de l'événement en ligne. */
export function reviewJsonToFormData(
  json: string,
  current: { summary: string; description: string; featured: boolean }
) {
  let values: Record<string, unknown> = {};
  try {
    values = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
  const formData = new FormData();
  for (const name of REVIEW_FIELDS) formData.set(name, String(values[name] ?? ""));
  formData.set("summary", current.summary);
  formData.set("description", current.description);
  if (current.featured) formData.set("featured", "1");
  return formData;
}
