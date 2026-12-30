import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ScanGate } from "@/components/events/ScanGate";
import { EmptyState } from "@/components/ui/EmptyState";
import { auth } from "@/lib/auth";
import { eventAtTheDoor, eventNow } from "@/lib/event-schedule";
import { canAccessScan, getLiveState, listScannableEvents } from "@/lib/ticket-scan";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Contrôle d’entrée",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ event?: string }> };

export default async function ScanPage({ searchParams }: Props) {
  const session = await auth();
  if (!session?.user?.id) redirect("/connexion?callbackUrl=/scan");
  if (!(await canAccessScan(session.user.id, session.user.role))) {
    redirect("/compte");
  }

  const { event: eventQuery } = await searchParams;
  const events = await listScannableEvents(session.user.id, session.user.role);
  const asked = events.find((event) => event.id === eventQuery);
  const initialEventId = (asked ?? eventAtTheDoor(events, eventNow()))?.id;
  const live = initialEventId ? await getLiveState(initialEventId) : null;

  return (
    <section className="organizer-space mx-auto max-w-lg px-4 py-28 md:px-6">
      <h1 className="font-display text-4xl">Accueil</h1>

      {!initialEventId || !live ? (
        <div className="mt-10">
          <EmptyState
            title="Aucun événement à contrôler"
            description="L’organisateur doit vous ajouter à son équipe, et l’événement doit être publié."
            action={
              <Link href="/compte" className="text-sm font-semibold text-ember-text">
                Retour au compte
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-8">
          <ScanGate
            events={events.map((event) => ({
              id: event.id,
              title: event.title,
              date: formatDate(event.startsAt, "d MMM yyyy"),
            }))}
            initialEventId={initialEventId}
            initialLive={live}
          />
        </div>
      )}
    </section>
  );
}
