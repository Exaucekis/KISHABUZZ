import type { Metadata } from "next";
import { deleteOrganizerDraft, withdrawOrganizerEvent } from "@/actions/organizer";
import { EventForm } from "@/components/admin/EventForm";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { OrganizerEventHeader } from "@/components/organizer/OrganizerEventHeader";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { eventFormInitial } from "@/lib/event-form-value";
import { reviewJsonToFormData } from "@/lib/event-review";
import { parseEventForm } from "@/lib/event-save";
import { requireOrganizerEvent } from "@/lib/organizer-page";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Fiche de l’événement", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ etat?: string }> };

const DONE: Record<string, string> = {
  envoye: "Votre événement est envoyé. KISHA BUZZ vous répondra par e-mail.",
  changement:
    "Vos textes sont à jour. Les autres changements sont envoyés à KISHA BUZZ ; la version publiée reste en ligne en attendant.",
  enregistre: "Enregistré.",
  repris: "Demande retirée. Vous pouvez de nouveau modifier la fiche.",
};

export default async function OrganizerEventSheetPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { etat } = await searchParams;
  const { access } = await requireOrganizerEvent(id, "owner");
  const [event, visibleCategories] = await Promise.all([
    prisma.event.findUniqueOrThrow({
      where: { id },
      include: {
        ticketTypes: { orderBy: { sortOrder: "asc" }, include: { sessions: true } },
        sessions: { orderBy: { sortOrder: "asc" } },
      },
    }),
    prisma.eventCategory.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }] }),
  ]);
  const categories = visibleCategories.filter((item) => item.visible || item.id === event.categoryId);

  const requestedForm = event.pendingJson ? reviewJsonToFormData(event.pendingJson, event) : null;
  const requested = requestedForm ? parseEventForm(requestedForm, event.status) : null;
  const live = event.status === "PUBLISHED" || event.status === "SOLD_OUT";
  const waiting = event.status === "PENDING_REVIEW";
  const done = etat ? DONE[etat] : "";

  return (
    <section className="organizer-space mx-auto max-w-5xl px-4 py-28 md:px-6">
      <OrganizerEventHeader event={event} current="fiche" owner={access.owner} />
      <div className="mt-8 space-y-6">
        {done ? (
          <p role="status" className="admin-card text-success">
            {done}
          </p>
        ) : null}
        {event.reviewNote && !waiting && !event.pendingJson ? (
          <div className="admin-card">
            <h2 className="font-semibold">Message de KISHA BUZZ</h2>
            <p className="mt-2 whitespace-pre-line text-paper-muted">{event.reviewNote}</p>
          </div>
        ) : null}

        {waiting || event.pendingJson ? (
          <div className="admin-card">
            <h2 className="font-semibold">
              {waiting ? "KISHA BUZZ relit votre événement" : "Un changement attend la réponse de KISHA BUZZ"}
            </h2>
            <p className="mt-2 text-paper-muted">
              {waiting
                ? "Pour le modifier avant la réponse, reprenez-le en brouillon."
                : "Le formulaire montre le changement demandé. Vous pouvez le corriger ou l’abandonner."}
            </p>
            <form action={withdrawOrganizerEvent} className="mt-4">
              <input type="hidden" name="id" value={event.id} />
              <SubmitButton variant="ghost" pendingLabel="Patientez…">
                {waiting ? "Reprendre en brouillon" : "Abandonner le changement"}
              </SubmitButton>
            </form>
          </div>
        ) : null}

        {live ? (
          <div className="flex flex-wrap items-center gap-4">
            <p className="max-w-2xl text-paper-muted">
              Le résumé et la description changent tout de suite. Le reste (titre, affiche, dates, lieu, billets) est
              relu par KISHA BUZZ avant d’être mis en ligne.
            </p>
            <ButtonLink href={`/evenements/${event.slug}`} variant="secondary">
              Voir la page publique
            </ButtonLink>
          </div>
        ) : null}

        {live || event.status === "DRAFT" ? (
          <EventForm
            key={`${event.updatedAt.getTime()}`}
            event={eventFormInitial(event, requested?.ok ? requested.form : null)}
            categories={categories}
            organizers={[]}
            organizerMode
          />
        ) : waiting ? null : (
          <p className="admin-card text-paper-muted">Cet événement est terminé ou annulé : sa fiche ne change plus.</p>
        )}

        {event.status === "DRAFT" ? (
          <details className="admin-card">
            <summary className="cursor-pointer font-semibold">Supprimer ce brouillon</summary>
            <p className="mt-3 text-paper-muted">
              La fiche, les invités et les tables de ce brouillon seront effacés définitivement.
            </p>
            <form action={deleteOrganizerDraft} className="mt-4">
              <input type="hidden" name="id" value={event.id} />
              <SubmitButton variant="danger" pendingLabel="Suppression…">
                Supprimer définitivement
              </SubmitButton>
            </form>
          </details>
        ) : null}
      </div>
    </section>
  );
}
