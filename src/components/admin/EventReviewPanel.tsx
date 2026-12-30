import Link from "next/link";
import { EventDecision } from "@/components/admin/ReviewForms";
import type { ReviewChange } from "@/lib/event-review";
import { formatEventClock } from "@/lib/event-schedule";
import { formatDate } from "@/lib/utils";

type Props = {
  event: { id: string; status: string; submittedAt: Date | null; reviewNote: string };
  organizer: { name: string; email: string } | null;
  /** `null` : le changement enregistré n'est plus lisible. */
  changes: ReviewChange[] | null;
  canReview: boolean;
};

function Value({ label, value }: { label: string; value: string }) {
  if (label === "Affiche" && value) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={value} alt="" className="max-h-56 rounded-md object-contain" />;
  }
  return <span className="whitespace-pre-line break-words">{value || "—"}</span>;
}

export function EventReviewPanel({ event, organizer, changes, canReview }: Props) {
  if (!event.submittedAt) {
    return <p className="admin-card text-sm text-[#9aa3b5]">Aucune demande en attente sur cet événement.</p>;
  }
  const creation = event.status === "PENDING_REVIEW";

  return (
    <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
      <section className="admin-card min-w-0">
        <h2 className="text-lg font-semibold">{creation ? "Nouvel événement" : "Changement demandé"}</h2>
        <p className="mt-1 text-sm text-[#aeb6c5]">
          {organizer ? `${organizer.name} · ${organizer.email} · ` : ""}
          envoyé le {formatDate(event.submittedAt, "d MMMM yyyy")} à {formatEventClock(event.submittedAt)}
        </p>
        {creation ? (
          <p className="mt-4 text-sm">
            Relisez la{" "}
            <Link href={`/admin/evenements/${event.id}?onglet=fiche`} className="underline">
              fiche complète
            </Link>
            . Rien n’est visible du public avant votre accord.
          </p>
        ) : null}
        {changes === null ? (
          <p className="mt-4 text-sm text-red-300">Ce changement n’est plus lisible : renvoyez-le à l’organisateur.</p>
        ) : changes.length ? (
          <div className="mt-5 overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Élément</th>
                  {creation ? null : <th>En ligne</th>}
                  <th>{creation ? "Proposé" : "Demandé"}</th>
                </tr>
              </thead>
              <tbody>
                {changes.map((row) => (
                  <tr key={row.label}>
                    <td className="align-top font-medium">{row.label}</td>
                    {creation ? null : (
                      <td className="align-top text-[#9aa3b5]">
                        <Value label={row.label} value={row.before} />
                      </td>
                    )}
                    <td className="align-top">
                      <Value label={row.label} value={row.after} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : creation ? null : (
          <p className="mt-4 text-sm text-[#9aa3b5]">La demande est identique à la version en ligne.</p>
        )}
      </section>
      <section className="admin-card">
        <h2 className="mb-4 text-lg font-semibold">Votre réponse</h2>
        {canReview ? (
          <EventDecision
            key={event.submittedAt.toISOString()}
            id={event.id}
            submittedAt={event.submittedAt.toISOString()}
            creation={creation}
          />
        ) : (
          <p className="text-sm text-[#9aa3b5]">Seul un administrateur peut répondre.</p>
        )}
      </section>
    </div>
  );
}
