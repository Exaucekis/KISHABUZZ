type Props = {
  title: string;
  description?: string;
  action?: React.ReactNode;
};

export function EmptyState({ title, description, action }: Props) {
  return (
    <div className="rounded-lg bg-ink-3 px-6 py-12 md:px-12 md:py-16">
      <h2 className="max-w-2xl font-display text-2xl leading-tight md:text-4xl">{title}</h2>
      {description ? (
        <p className="mt-4 max-w-xl leading-relaxed text-paper-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-7 flex flex-wrap gap-3">{action}</div> : null}
    </div>
  );
}
