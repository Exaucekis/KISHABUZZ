import Link from "next/link";
import { notFound } from "next/navigation";
import { OrganizerKpis } from "@/components/events/OrganizerKpis";
import { RefundOrderForm } from "@/components/events/RefundOrderForm";
import { OrganizerEventHeader } from "@/components/organizer/OrganizerEventHeader";
import { REPORTS } from "@/lib/event-reports";
import { formatEventClock } from "@/lib/event-schedule";
import { formatMoney, orderStatusLabel, ticketStatusLabel } from "@/lib/events";
import { formatFillPercent } from "@/lib/organizer-stats";
import { getEventDashboard } from "@/lib/organizer";
import { requireOrganizerEvent } from "@/lib/organizer-page";
import { scanResultLabel } from "@/lib/ticket-scan-core";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function OrganizerEventPage({ params }: Props) {
  const { id } = await params;
  const { access } = await requireOrganizerEvent(id);
  const data = await getEventDashboard(id);
  if (!data) notFound();
  const { event, stats, ticketCount, paidOrders, pendingOrders, refundedOrders } = data;

  return (
    <section className="organizer-space mx-auto max-w-5xl px-4 py-28 md:px-6">
      <OrganizerEventHeader event={event} current="ventes" owner={access.owner} />

      <div className="mt-8">
        <OrganizerKpis
          capacity={stats.capacity}
          sold={stats.sold}
          reserved={stats.reserved}
          remaining={stats.remaining}
          fillLabel={formatFillPercent(stats.sold, stats.capacity)}
          scanned={stats.scanned}
          scanRate={stats.scanRate}
          revenue={stats.revenue}
          currency={event.currency}
        />
      </div>
      {pendingOrders.length ? (
        <p className="mt-3 text-sm text-paper-muted">
          {pendingOrders.length} commande{pendingOrders.length > 1 ? "s" : ""} encore en attente de paiement.
        </p>
      ) : null}

      <h2 className="mt-12 font-display text-2xl">Rapports</h2>
      <p className="mt-2 text-paper-muted">Des fichiers à ouvrir dans Excel. Les arrivées comptent invités et billets.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {Object.entries(REPORTS).map(([kind, label]) => (
          <a
            key={kind}
            href={`/api/organisateur/evenements/${event.id}/export?rapport=${kind}`}
            className="admin-btn admin-btn-ghost"
            download
          >
            {label}
          </a>
        ))}
      </div>

      <h2 className="mt-12 font-display text-2xl">Tarifs</h2>
      <ul className="mt-4 space-y-4">
        {stats.types.map((type) => (
          <li key={type.id} className="rounded-lg border border-line bg-ink-2 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-semibold">{type.name}</p>
              <p className="text-sm text-paper-muted">
                {type.soldCount} / {type.quantity} · {formatMoney(type.revenue, event.currency)}
              </p>
            </div>
            <div className="mt-3 h-2 bg-ink-3">
              <div className="h-2 bg-ember" style={{ width: `${type.share}%` }} />
            </div>
            <p className="mt-2 text-sm font-semibold text-paper-muted">
              {type.remaining} restant{type.remaining > 1 ? "s" : ""} · {type.share} % des ventes
            </p>
          </li>
        ))}
        {!stats.types.length ? <li className="text-sm text-paper-muted">Aucun tarif.</li> : null}
      </ul>

      <h2 className="mt-12 font-display text-2xl">Derniers billets</h2>
      <p className="mt-2 text-paper-muted">
        {ticketCount} billet{ticketCount > 1 ? "s" : ""} au total ·{" "}
        <Link href={`/organisateur/evenements/${event.id}/invites?vue=acheteurs`} className="font-semibold text-ember-text">
          voir et placer tous les porteurs
        </Link>
      </p>
      <div className="mt-4 overflow-x-auto border border-line">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="bg-ink-2 text-sm font-semibold text-paper-muted">
            <tr>
              <th className="px-3 py-3">Titulaire</th>
              <th className="px-3 py-3">Tarif</th>
              <th className="px-3 py-3">Code</th>
              <th className="px-3 py-3">Statut</th>
            </tr>
          </thead>
          <tbody>
            {event.tickets.map((ticket) => (
              <tr key={ticket.id} className="border-t border-line">
                <td className="px-3 py-3">{ticket.holderName}</td>
                <td className="px-3 py-3 text-paper-muted">{ticket.ticketType.name}</td>
                <td className="px-3 py-3 font-mono text-ember-text">{ticket.publicCode}</td>
                <td className="px-3 py-3 text-paper-muted">{ticketStatusLabel(ticket.status)}</td>
              </tr>
            ))}
            {!event.tickets.length ? (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-paper-muted">
                  Aucun billet délivré pour l’instant.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <h2 className="mt-12 font-display text-2xl">Paiements</h2>
      <div className="mt-4 overflow-x-auto border border-line">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="bg-ink-2 text-sm font-semibold text-paper-muted">
            <tr>
              <th className="px-3 py-3">Commande</th>
              <th className="px-3 py-3">Acheteur</th>
              <th className="px-3 py-3">Montant</th>
              <th className="px-3 py-3">Moyen</th>
              <th className="px-3 py-3">Statut</th>
              <th className="px-3 py-3">Remboursement</th>
            </tr>
          </thead>
          <tbody>
            {paidOrders.map((order) => (
              <tr key={order.id} className="border-t border-line">
                <td className="px-3 py-3 font-mono text-xs">{order.orderNumber}</td>
                <td className="px-3 py-3">
                  {order.buyerName}
                  <span className="mt-0.5 block text-xs text-paper-muted">{order.buyerEmail}</span>
                </td>
                <td className="px-3 py-3 tabular-nums">{formatMoney(order.amount, order.currency)}</td>
                <td className="px-3 py-3 text-paper-muted">{order.payment?.paymentMethod || "—"}</td>
                <td className="px-3 py-3 text-paper-muted">{orderStatusLabel(order.status)}</td>
                <td className="px-3 py-3 align-top">
                  <RefundOrderForm orderId={order.id} amount={order.amount} currency={order.currency} />
                </td>
              </tr>
            ))}
            {!paidOrders.length ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-paper-muted">
                  Aucun paiement encaissé.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {refundedOrders.length ? (
        <>
          <h2 className="mt-12 font-display text-2xl">Remboursés</h2>
          <ul className="mt-4 space-y-2">
            {refundedOrders.map((order) => (
              <li key={order.id} className="rounded-lg border border-line bg-ink-2 px-4 py-3 text-sm">
                <span className="font-mono text-xs">{order.orderNumber}</span>
                {" · "}
                {order.buyerName}
                {" · "}
                {formatMoney(order.amount, order.currency)}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h2 className="mt-12 font-display text-2xl">Derniers scans</h2>
      <ul className="mt-4 divide-y divide-line border border-line">
        {event.scans.map((scan) => (
          <li key={scan.id} className="flex flex-wrap justify-between gap-3 px-3 py-3 text-sm">
            <span>
              {scan.ticket.publicCode}
              <span className="mt-0.5 block text-xs text-paper-muted">
                {scan.ticket.holderName}
                {scan.staff?.name ? ` · ${scan.staff.name}` : ""}
              </span>
            </span>
            <span className="text-right text-paper-muted">
              {scanResultLabel(scan.result)}
              <span className="mt-0.5 block text-xs">{formatDate(scan.scannedAt, "d MMM")} · {formatEventClock(scan.scannedAt)}</span>
            </span>
          </li>
        ))}
        {!event.scans.length ? (
          <li className="px-3 py-8 text-center text-sm text-paper-muted">Aucun scan pour le moment.</li>
        ) : null}
      </ul>
    </section>
  );
}
