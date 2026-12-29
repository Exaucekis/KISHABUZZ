import Link from "next/link";
import { articlePublicPath } from "@/lib/article-paths";

type Item = {
  id: string;
  slug: string;
  title: string;
  contentType: string;
  category: { name: string } | null;
};

export function MostRead({ articles }: { articles: Item[] }) {
  if (!articles.length) return null;
  return (
    <aside aria-labelledby="plus-lus">
      <h2 id="plus-lus" className="font-display text-2xl">
        Les plus lus
      </h2>
      <ol className="mt-5 divide-y divide-line border-y border-line">
        {articles.map((article, index) => (
          <li key={article.id}>
            <Link
              href={articlePublicPath(article.contentType, article.slug)}
              className="group grid grid-cols-[2rem_1fr] gap-3 py-4 focus-ring"
            >
              <span className="font-display text-2xl leading-none text-ember-text" aria-hidden>
                {index + 1}
              </span>
              <span className="min-w-0">
                <span className="line-clamp-3 break-words font-semibold leading-snug group-hover:text-ember-text">
                  {article.title}
                </span>
                {article.category ? (
                  <span className="mt-1 block text-sm text-paper-muted">{article.category.name}</span>
                ) : null}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </aside>
  );
}
