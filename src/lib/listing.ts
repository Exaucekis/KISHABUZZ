/** Paramètres des listes publiques (articles, émissions) : lecture tolérante et liens propres. */
export type RawParam = string | string[] | undefined;

export function firstParam(value: RawParam, max = 80) {
  return String((Array.isArray(value) ? value[0] : value) || "").trim().slice(0, max);
}

/** Entier compris entre `min` et `max`, sinon `null`. */
export function intParam(value: RawParam, min: number, max: number) {
  const raw = firstParam(value);
  if (!/^\d{1,6}$/.test(raw)) return null;
  const number = Number(raw);
  return number >= min && number <= max ? number : null;
}

export function pageParam(value: RawParam) {
  return intParam(value, 1, 999) || 1;
}

export function listHref(base: string, params: Record<string, string | number | null | undefined>) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") continue;
    if (name === "page" && Number(value) <= 1) continue;
    query.set(name, String(value));
  }
  const search = query.toString();
  return search ? `${base}?${search}` : base;
}
