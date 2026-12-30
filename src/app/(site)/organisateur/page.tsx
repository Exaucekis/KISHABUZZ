import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { auth } from "@/lib/auth";
import { eventPlace, eventStatusLabel, formatMoney, remainingSeats } from "@/lib/events";
import { canAccessOrganizerHome, canCreateOrganizerEvent, listManagedEvents } from "@/lib/organizer";
import { formatFillPercent } from "@/lib/organizer-stats";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function OrganizerHomePage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/connexion?callbackUrl=/organisateur");
  if (!(await canAccessOrganizerHome(session.user.id, session.user.role))) {
    redirect("/organisateur/demande");
  }

  const [events, canCreate] = await Promise.all([
    listManagedEvents(session.user.id, session.user.role),
    canCreateOrganizerEvent(session.user.id, session.user.role),
  ]);

  return (
    <section className="mx-auto max-w-5xl px-4 py-28 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <h1 className="font-display text-4xl md:text-5xl">Espace organisateur</h1>
        {canCreate ? <ButtonLink href="/organisateur/evenements/nouveau">Nouvel événement</ButtonLink> : null}
      </div>
      <p className="mt-4 max-w-2xl text-paper-muted">
        Vos événements, du brouillon à l’accueil : fiche, billets, invités, tables et rapports.
      </p>

      {!events.length ? (
        <div className="mt-10">
          <EmptyState
            title="Aucun événement"
            description={
              canCreate
                ? "Préparez votre premier événement en brouillon, puis envoyez-le à KISHA BUZZ."
                : "Un organisateur doit vous confier un événement."
            }
          />
        </div>
      ) : (
        <ul className="mt-10 space-y-4">
          {events.map((event) => {
            const sold = event.ticketTypes.reduce((sum, type) => sum + type.soldCount, 0);
            const remaining = event.ticketTypes.reduce((sum, type) => sum + remainingSeats(type), 0);
            const stock = event.ticketTypes.reduce((sum, type) => sum + type.quantity, 0);
            const revenue = event.orders.reduce((sum, order) => sum + order.amount, 0);
            const fill = formatFillPercent(sold, event.capacity > 0 ? event.capacity : stock);
            return (
              <li key={event.id}>
                <Link
                  href={`/organisateur/evenements/${event.id}`}
                  className="block rounded-lg border border-line bg-ink-2 p-5 hover:border-ember"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-2xl">{event.title}</p>
                      <p className="mt-1 text-sm text-paper-muted">
                        {formatDate(event.startsAt, "EEEE d MMMM yyyy · HH:mm")}
                        {eventPlace(event) ? ` · ${eventPlace(event)}` : ""}
                      </p>
                    </div>
                    <p className="text-sm font-semibold text-ember-text">
                      {eventStatusLabel(event.status)}
                      {event.pendingJson ? " · changement à valider" : ""}
                    </p>
                  </div>
                  <p className="mt-4 text-sm text-paper-muted">
                    {sold} vendus · {remaining} restants · {fill} plein · {formatMoney(revenue, event.currency)}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
