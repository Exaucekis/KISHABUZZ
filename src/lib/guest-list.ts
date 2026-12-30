import { parseCsv } from "@/lib/csv";
import { digitsOnly, toCinetPayPhone } from "@/lib/phone";

export const GUEST_IMPORT_MAX = 2000;
export const ACCESS_TYPES = ["Standard", "VIP", "VVIP", "Presse", "Artiste", "Partenaire", "Équipe"];

export type GuestInput = {
  fullName: string;
  phone: string;
  accessType: string;
  note: string;
  table: string;
};

export function foldText(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Deux lignes pour la même personne : même nom et même téléphone. */
export function guestKey(guest: { fullName: string; phone: string }) {
  return `${foldText(guest.fullName)}|${toCinetPayPhone(guest.phone)}`;
}

/** Excel transforme « +243… » en nombre : le numéro est écrit pour rester du texte. */
export function csvPhone(phone: string) {
  const digits = toCinetPayPhone(phone);
  if (!digits) return "";
  return digits.startsWith("243") && digits.length === 12
    ? `(+243) ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`
    : `tél. +${digits}`;
}

const HEADERS: Record<Exclude<keyof GuestInput, never> | "firstName", string[]> = {
  fullName: ["nom", "nom complet", "noms", "nom et prenom", "nom et postnom", "invite", "invites", "participant", "name", "full name"],
  firstName: ["prenom", "prenoms", "first name"],
  phone: ["telephone", "tel", "tel.", "numero", "phone", "whatsapp", "portable", "gsm"],
  accessType: ["type", "type d'acces", "type acces", "acces", "categorie", "statut"],
  note: ["note", "notes", "note d'accueil", "note accueil", "remarque", "observation", "observations"],
  table: ["table", "numero de table", "n° table", "no table"],
};

export type GuestImport = {
  guests: GuestInput[];
  /** Lignes sans nom, ou en double dans le fichier. */
  skipped: number;
  error: string;
};

export function readGuestCsv(text: string): GuestImport {
  const rows = parseCsv(text);
  const fail = (error: string): GuestImport => ({ guests: [], skipped: 0, error });
  if (!rows.length) return fail("Le fichier est vide.");

  const header = rows[0].map((cell) => foldText(cell).replace(/’/g, "'"));
  const column = Object.fromEntries(
    Object.entries(HEADERS).map(([field, names]) => [field, header.findIndex((cell) => names.includes(cell))])
  ) as Record<keyof typeof HEADERS, number>;
  if (column.fullName < 0) {
    return fail("La première ligne doit donner le titre des colonnes, avec au moins « Nom ».");
  }
  if (rows.length - 1 > GUEST_IMPORT_MAX) {
    return fail(`Fichier trop long : ${GUEST_IMPORT_MAX} invités maximum à la fois.`);
  }

  const seen = new Set<string>();
  const guests: GuestInput[] = [];
  let skipped = 0;
  for (const row of rows.slice(1)) {
    const cell = (field: keyof typeof HEADERS, max: number) =>
      (column[field] < 0 ? "" : row[column[field]] || "").replace(/\s+/g, " ").trim().slice(0, max);
    const phone = cell("phone", 40);
    const guest: GuestInput = {
      fullName: [cell("firstName", 60), cell("fullName", 120)].filter(Boolean).join(" "),
      phone: digitsOnly(phone).length >= 6 ? phone : "",
      accessType: cell("accessType", 40),
      note: cell("note", 300),
      table: cell("table", 60),
    };
    if (!cell("fullName", 120) || seen.has(guestKey(guest))) {
      skipped += 1;
      continue;
    }
    seen.add(guestKey(guest));
    guests.push(guest);
  }
  return guests.length ? { guests, skipped, error: "" } : fail("Aucun nom trouvé dans le fichier.");
}

/** « Table 2 » avant « Table 10 ». */
export function sortTables<T extends { name: string; sortOrder: number }>(tables: T[]) {
  return [...tables].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "fr", { numeric: true })
  );
}

export function tableTitle(table: { name: string; label: string } | null | undefined) {
  if (!table) return "";
  return table.label ? `${table.name} · ${table.label}` : table.name;
}

export type TableOption = { id: string; title: string; seats: number; taken: number };

export function tableOptionLabel(table: TableOption) {
  return table.seats ? `${table.title} (${table.taken}/${table.seats})` : `${table.title} (${table.taken})`;
}
