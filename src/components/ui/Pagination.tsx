import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";

type Props = {
  page: number;
  pageCount: number;
  hrefFor: (page: number) => string;
  label: string;
};

export function Pagination({ page, pageCount, hrefFor, label }: Props) {
  if (pageCount <= 1) return null;
  return (
    <nav className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6" aria-label={label}>
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} rel="prev" className="chip gap-2">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Plus récents
        </Link>
      ) : (
        <span />
      )}
      <p className="text-sm text-paper-muted">
        Page {page} sur {pageCount}
      </p>
      {page < pageCount ? (
        <Link href={hrefFor(page + 1)} rel="next" className="chip gap-2">
          Plus anciens
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
