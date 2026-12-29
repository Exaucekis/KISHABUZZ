import type { Metadata } from "next";
import Link from "next/link";
import { ArticleCard } from "@/components/content/ArticleCard";
import { MostRead } from "@/components/content/MostRead";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { articlePublicPath } from "@/lib/article-paths";
import { getArticleCategories, getArticleList, getMostReadArticles } from "@/lib/data";
import { firstParam, listHref, pageParam, type RawParam } from "@/lib/listing";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Articles",
  description: "Actualités, culture, société : tous les articles et chroniques de KISHA BUZZ.",
};

const BASE = "/publications";
const PAGE_SIZE = 12;

type Props = {
  searchParams: Promise<Record<string, RawParam>>;
};

export default async function ArticlesPage({ searchParams }: Props) {
  const sp = await searchParams;
  const query = firstParam(sp.q);
  const categorySlug = firstParam(sp.categorie);
  const contentType = firstParam(sp.type);
  const page = pageParam(sp.page);

  const [{ articles, total }, categories, mostRead] = await Promise.all([
    getArticleList({ query, categorySlug, contentType, page, pageSize: PAGE_SIZE }),
    getArticleCategories(),
    getMostReadArticles(),
  ]);
  const filtered = Boolean(query || categorySlug || contentType);

  return (
    <>
      <section className="page-head">
        <div className="mx-auto max-w-7xl px-4 md:px-6">
          <SectionHeading
            as="h1"
            eyebrow="Média"
            title="Articles"
            description="Actualités, culture, société : tout ce que publie KISHA BUZZ, chroniques comprises."
          />
          <form action={BASE} className="mt-8 flex max-w-2xl gap-2" role="search">
            {categorySlug ? <input type="hidden" name="categorie" value={categorySlug} /> : null}
            {contentType ? <input type="hidden" name="type" value={contentType} /> : null}
            <input
              type="search"
              name="q"
              defaultValue={query}
              maxLength={80}
              placeholder="Un sujet, un nom, un mot…"
              className="min-h-12 w-full min-w-0 rounded-lg border border-line-strong bg-ink px-4 text-base text-paper"
              aria-label="Rechercher un article"
            />
            <button
              type="submit"
              className="min-h-12 shrink-0 rounded-md bg-ember px-5 text-sm font-semibold text-on-ember hover:bg-ember-hot focus-ring"
            >
              Chercher
            </button>
          </form>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-10 md:px-6">
        <nav className="flex flex-wrap gap-2" aria-label="Catégories d’articles">
          <Link
            href={listHref(BASE, { q: query })}
            className={cn("chip", !categorySlug && !contentType && "is-active")}
          >
            Tous
          </Link>
          {categories.map((category) => (
            <Link
              key={category.id}
              href={listHref(BASE, { q: query, categorie: category.slug })}
              className={cn("chip", categorySlug === category.slug && "is-active")}
            >
              {category.name}
            </Link>
          ))}
          <Link
            href={listHref(BASE, { q: query, type: "CHRONIQUE" })}
            className={cn("chip", contentType === "CHRONIQUE" && "is-active")}
          >
            Chroniques
          </Link>
        </nav>
        {query ? (
          <p className="mt-6 text-paper-muted" role="status">
            {total} article{total > 1 ? "s" : ""} pour « {query} »
          </p>
        ) : null}
      </section>

      <section
        className={cn(
          "mx-auto grid max-w-7xl gap-14 px-4 py-10 md:px-6 md:pb-20",
          mostRead.length > 0 && "lg:grid-cols-[minmax(0,1fr)_19rem]"
        )}
      >
        <div className="min-w-0">
          {articles.length ? (
            <div className={cn("grid gap-10 sm:grid-cols-2", !mostRead.length && "lg:grid-cols-3")}>
              {articles.map((article) => (
                <ArticleCard
                  key={article.id}
                  href={articlePublicPath(article.contentType, article.slug)}
                  title={article.title}
                  excerpt={article.excerpt}
                  coverImage={article.coverImage}
                  coverAlt={article.coverAlt}
                  coverFocus={article.coverFocus}
                  category={article.category?.name}
                  date={article.publishedAt}
                  author={article.authorName}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title={filtered || page > 1 ? "Aucun article trouvé" : "Aucun article pour le moment"}
              description={
                filtered || page > 1
                  ? "Essayez un autre mot ou une autre catégorie."
                  : "Les articles seront listés ici dès leur mise en ligne."
              }
              action={
                filtered || page > 1 ? (
                  <ButtonLink href={BASE}>Voir tous les articles</ButtonLink>
                ) : (
                  <ButtonLink href="/contact">Proposer un contenu</ButtonLink>
                )
              }
            />
          )}
          <Pagination
            page={page}
            pageCount={Math.ceil(total / PAGE_SIZE)}
            label="Pages d’articles"
            hrefFor={(next) =>
              listHref(BASE, { q: query, categorie: categorySlug, type: contentType, page: next })
            }
          />
        </div>
        <MostRead articles={mostRead} />
      </section>
    </>
  );
}
