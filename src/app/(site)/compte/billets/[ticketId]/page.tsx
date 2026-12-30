import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Download } from "lucide-react";
import { renameTicket } from "@/actions/event-guests";
import { ActionForm } from "@/components/organizer/ActionForm";
import { TicketQrCard } from "@/components/events/TicketQrCard";
import { auth } from "@/lib/auth";
import { eventPlace, ticketStatusLabel } from "@/lib/events";
import { formatSessionsSummary, formatTicketValidity, sessionsForTicketType } from "@/lib/event-schedule";
import { tableTitle } from "@/lib/guest-list";
import { ticketQrDataUrl } from "@/lib/ticket-qr";
import { getOwnedTicket } from "@/lib/tickets";

type Props = { params: Promise<{ ticketId: string }> };

export const metadata: Metadata = { title: "Billet", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function TicketDetailPage({ params }: Props) {
  const { ticketId } = await params;
  const session = await auth();
  if (!session?.user?.id) {
    redirect(`/connexion?callbackUrl=/compte/billets/${ticketId}`);
  }

  const ticket = await getOwnedTicket(ticketId, session.user.id);
  if (!ticket) notFound();

  const validity = formatTicketValidity(
    sessionsForTicketType(
      ticket.event.sessions,
      ticket.ticketType.sessions.map((row) => row.sessionId)
    )
  );
  const qr = ticket.status === "VALID" ? await ticketQrDataUrl(ticket.publicCode, 420) : "";
  const place = eventPlace(ticket.event);
  const inactive = ticket.status !== "VALID";

  return (
    <section className="organizer-space mx-auto max-w-xl px-4 py-28 md:px-6">
      <p className="eyebrow">
        {ticketStatusLabel(ticket.status)}
      </p>
      <h1 className="mt-3 font-display text-4xl uppercase">{ticket.event.title}</h1>
      <p className="mt-4 text-paper-muted">
        {formatSessionsSummary(ticket.event.sessions, ticket.event.startsAt, ticket.event.endsAt)}
        {place ? ` · ${place}` : ""}
      </p>
      <p className="mt-1 text-sm text-paper-muted">
        {ticket.ticketType.name}
        {validity ? ` · ${validity}` : ""} · {ticket.holderName} · {ticket.order.orderNumber}
      </p>

      {inactive ? (
        <p className="mt-8 border border-line bg-ink-2 px-4 py-4 text-sm text-paper-muted">
          Ce billet n’est plus valable à l’entrée
          {ticket.status === "REFUNDED" || ticket.order.status === "REFUNDED"
            ? " (remboursé)"
            : ticket.status === "CANCELLED"
              ? " (événement annulé)"
              : ticket.status === "USED"
                ? " (déjà scanné)"
                : ""}
          .
        </p>
      ) : (
        <div className="mt-8">
          <TicketQrCard dataUrl={qr} code={ticket.publicCode} />
        </div>
      )}

      {ticket.table ? (
        <p className="mt-6 rounded-lg border border-line bg-ink-2 px-4 py-4 font-semibold">{tableTitle(ticket.table)}</p>
      ) : null}
      {!inactive && !ticket.scans.length ? (
        <details className="mt-6">
          <summary className="min-h-11 cursor-pointer content-center font-semibold text-ember-text">
            Ce billet est pour quelqu’un d’autre ?
          </summary>
          <ActionForm action={renameTicket} fields={{ id: ticket.id }} submit="Enregistrer" className="mt-3 space-y-4">
            <div>
              <label htmlFor="holderName">Nom de la personne qui entrera avec ce billet</label>
              <input id="holderName" name="holderName" required maxLength={120} defaultValue={ticket.holderName} />
            </div>
          </ActionForm>
        </details>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-3">
        <a
          href={`/compte/billets/${ticket.id}/pdf`}
          className="inline-flex items-center gap-2 rounded-md bg-ember px-5 py-3 text-sm font-bold text-on-ember hover:bg-ember-hot"
        >
          <Download className="h-4 w-4" aria-hidden />
          Télécharger le PDF
        </a>
        <Link href="/compte/billets" className="rounded-md border border-line px-5 py-3 text-sm">
          Tous mes billets
        </Link>
      </div>
    </section>
  );
}
