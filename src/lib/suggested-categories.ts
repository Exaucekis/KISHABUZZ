import { createSlug } from "@/lib/utils";

/** Rubriques prévues pour les articles. L’administrateur peut les renommer, les retirer ou en créer d’autres. */
export const SUGGESTED_CATEGORIES = [
  "Culture",
  "Santé",
  "Société",
  "Actualités",
  "Éducation",
  "Technologie",
  "Économie",
  "Divertissement",
] as const;

export function missingCategories(existing: { name: string; slug: string }[]) {
  const known = new Set(existing.flatMap((category) => [category.slug, createSlug(category.name)]));
  return SUGGESTED_CATEGORIES.filter((name) => !known.has(createSlug(name)));
}
