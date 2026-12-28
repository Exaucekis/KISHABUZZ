import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "left" | "center";
  /** « h1 » pour le titre d'une page, « h2 » pour une section. */
  as?: "h1" | "h2";
  link?: { href: string; label: string };
};

export function SectionHeading({ eyebrow, title, description, align = "left", as: Tag = "h2", link }: Props) {
  const heading = (
    <div className={align === "center" ? "mx-auto max-w-3xl text-center" : "min-w-0 max-w-3xl"}>
      {eyebrow ? <p className="eyebrow mb-3">{eyebrow}</p> : null}
      <Tag
        className={cn(
          "break-words font-display",
          Tag === "h1" ? "page-title" : "text-3xl leading-[1.08] md:text-5xl"
        )}
      >
        {title}
      </Tag>
      {description ? (
        <p className="mt-4 max-w-2xl whitespace-pre-line text-base leading-relaxed text-paper-muted md:text-lg">
          {description}
        </p>
      ) : null}
    </div>
  );

  if (!link) return heading;
  return (
    <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
      {heading}
      <Link
        href={link.href}
        className="group inline-flex min-h-11 shrink-0 items-center gap-2 font-semibold text-ember-text"
      >
        {link.label}
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
      </Link>
    </div>
  );
}
