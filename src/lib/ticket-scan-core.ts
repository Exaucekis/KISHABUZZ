export const SCAN_RESULTS = ["OK", "ALREADY_USED", "INVALID", "WRONG_EVENT", "UNPAID", "CANCELLED", "REFUNDED", "WRONG_DAY"] as const;
export type ScanResultCode = (typeof SCAN_RESULTS)[number];

export type ScanPerson = {
  name: string;
  /** « Billet » ou « Invité ». */
  origin: string;
  accessType: string;
  table: string;
  code: string;
  note: string;
};

export type Presence = { present: number; expected: number };

export type ScanOutcome = {
  result: ScanResultCode;
  message: string;
  person: ScanPerson | null;
  /** Heure de cette entrée, ou de la première si la personne est déjà entrée. */
  time: string;
  presence: Presence | null;
};

export type ScanMatch = {
  kind: "ticket" | "guest";
  id: string;
  person: ScanPerson;
  /** Heure d'entrée du jour, vide si la personne n'est pas encore entrée. */
  enteredAt: string;
};

export type RecentEntry = { id: string; name: string; label: string; ok: boolean; time: string };

export type LiveState = { presence: Presence; recent: RecentEntry[] };

export function scanResultLabel(result: string) {
  const map: Record<string, string> = {
    OK: "Entrée validée",
    ALREADY_USED: "Déjà entré",
    INVALID: "Billet invalide",
    WRONG_EVENT: "Mauvais événement",
    UNPAID: "Non payé",
    CANCELLED: "Événement annulé",
    REFUNDED: "Billet remboursé",
    WRONG_DAY: "Billet pas valable aujourd’hui",
  };
  return map[result] || result;
}

export function classifyTicketScan(input: {
  ticket: null | { eventId: string; status: string; orderStatus: string };
  eventId: string;
  signatureOk: boolean | null;
}): ScanResultCode {
  if (input.signatureOk === false) return "INVALID";
  if (!input.ticket) return "INVALID";
  if (input.ticket.eventId !== input.eventId) return "WRONG_EVENT";
  if (input.ticket.orderStatus === "REFUNDED" || input.ticket.status === "REFUNDED") return "REFUNDED";
  if (input.ticket.status === "CANCELLED") return "CANCELLED";
  if (input.ticket.orderStatus !== "PAID") return "UNPAID";
  if (input.ticket.status === "USED") return "ALREADY_USED";
  if (input.ticket.status !== "VALID") return "INVALID";
  return "OK";
}
