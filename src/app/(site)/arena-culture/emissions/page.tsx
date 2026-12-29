import type { Metadata } from "next";
import { ArenaPageIntro } from "@/components/arena/ArenaPageIntro";
import { ArenaShowCard } from "@/components/arena/ArenaShowCard";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { getArenaShowList } from "@/lib/data";
import { firstParam, intParam, listHref, pageParam, type RawParam } from "@/lib/listing";

export const metadata: Metadata = {
  title: "Émissions · Arena Culture",
  description: "Toutes les émissions Arena Culture : invités, photos et vidéos. Recherche par artiste ou par date.",
};

export const dynamic = "force-dynamic";

const BASE = "/arena-culture/emissions";
const PAGE_SIZE = 12;
const MONTHS = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];
const FIELD = "min-h-12 w-full rounded-lg border border-line-strong bg-ink-2 px-4 text-base text-paper";

type Props = { searchParams: Promise<Record<string, RawParam>> };

export default async function ArenaEmissionsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const query = firstParam(sp.q);
  const month = intParam(sp.mois, 1, 12);
  // Un mois choisi sans année vaut pour l'année en cours.
  const year = intParam(sp.annee, 2000, 2100) || (month ? new Date().getUTCFullYear() : null);
  const page = pageParam(sp.page);
  const { shows, total, years } = await getArenaShowList({ query, year, month, page, pageSize: PAGE_SIZE });
  const filtered = Boolean(query || year);

  return (
    <>
      <ArenaPageIntro
        title="Émissions"
        description="Chaque invité, sa date de passage, les photos et la vidéo de l’émission."
      />

      <section className="ac-page">
        {years.length || shows.length || filtered ? (
          <form
            action={BASE}
            role="search"
            className="mb-10 grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,1fr)_11rem_9rem_auto]"
          >
            <input
              type="search"
              name="q"
              defaultValue={query}
              maxLength={80}
              placeholder="Nom de l’artiste"
              aria-label="Rechercher par nom d’artiste"
              className={`${FIELD} col-span-2 lg:col-span-1`}
            />
            <select name="mois" defaultValue={month || ""} aria-label="Mois de diffusion" className={FIELD}>
              <option value="">Tous les mois</option>
              {MONTHS.map((label, index) => (
                <option key={label} value={index + 1}>
                  {label}
                </option>
              ))}
            </select>
            <select name="annee" defaultValue={year || ""} aria-label="Année de diffusion" className={FIELD}>
              <option value="">Année</option>
              {(year && !years.includes(year) ? [year, ...years] : years).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <button type="submit" className="ac-btn ac-btn--primary min-h-12 col-span-2 lg:col-span-1">
              Chercher
            </button>
          </form>
        ) : null}

        {filtered ? (
          <p className="mb-8 text-paper-muted" role="status">
            {total} émission{total > 1 ? "s" : ""}
            {query ? ` pour « ${query} »` : ""}
            {year ? ` · ${month ? `${MONTHS[month - 1].toLowerCase()} ` : ""}${year}` : ""}
          </p>
        ) : null}

        {shows.length ? (
          <div className="grid gap-x-6 gap-y-12 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {shows.map((show) => (
              <ArenaShowCard key={show.id} show={show} />
            ))}
          </div>
        ) : (
          <EmptyState
            title={filtered || page > 1 ? "Aucune émission trouvée" : "Les émissions arrivent bientôt"}
            description={
              filtered || page > 1
                ? "Essayez un autre nom ou une autre date."
                : "Chaque passage sera publié ici, avec ses photos et sa vidéo."
            }
            action={filtered || page > 1 ? <ButtonLink href={BASE}>Toutes les émissions</ButtonLink> : undefined}
          />
        )}

        <Pagination
          page={page}
          pageCount={Math.ceil(total / PAGE_SIZE)}
          label="Pages d’émissions"
          hrefFor={(next) => listHref(BASE, { q: query, annee: year, mois: month, page: next })}
        />
      </section>
    </>
  );
}
