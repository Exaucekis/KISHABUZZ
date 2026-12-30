import type { Metadata } from "next";
import Link from "next/link";
import { assignTable, deleteGuest, renameTicket, saveGuest, undoGuestArrival } from "@/actions/event-guests";
import { ActionForm, TableSelect } from "@/components/organizer/ActionForm";
import { GuestImport } from "@/components/organizer/GuestImport";
import { OrganizerEventHeader } from "@/components/organizer/OrganizerEventHeader";
import { Pagination } from "@/components/ui/Pagination";
import { listTables, SEATED_TICKETS } from "@/lib/event-seating";
import { formatEventClock } from "@/lib/event-schedule";
import { ACCESS_TYPES, tableOptionLabel, tableTitle, type TableOption } from "@/lib/guest-list";
import { requireOrganizerEvent } from "@/lib/organizer-page";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Invités" };
export const dynamic = "force-dynamic";

const PER_PAGE = 40;

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ vue?: string; q?: string; page?: string }>;
};

type GuestValues = {
  id: string;
  fullName: string;
  phone: string;
  accessType: string;
  note: string;
  tableId: string | null;
};

function GuestFields({ guest, tables, suffix }: { guest?: GuestValues; tables: TableOption[]; suffix: string }) {
  return (
    <div className="mb-4 grid gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor={`fullName-${suffix}`}>Nom complet</label>
        <input id={`fullName-${suffix}`} name="fullName" required maxLength={120} defaultValue={guest?.fullName} />
      </div>
      <div>
        <label htmlFor={`phone-${suffix}`}>Téléphone</label>
        <input id={`phone-${suffix}`} name="phone" type="tel" maxLength={40} defaultValue={guest?.phone} />
      </div>
      <div>
        <label htmlFor={`accessType-${suffix}`}>Type d’accès</label>
        <input
          id={`accessType-${suffix}`}
          name="accessType"
          list="types-acces"
          maxLength={40}
          placeholder="VIP, Presse…"
          defaultValue={guest?.accessType}
        />
      </div>
      <div>
        <label htmlFor={`tableId-${suffix}`}>Table</label>
        <select id={`tableId-${suffix}`} name="tableId" defaultValue={guest?.tableId || ""}>
          <option value="">Sans table</option>
          {tables.map((table) => (
            <option key={table.id} value={table.id}>
              {tableOptionLabel(table)}
            </option>
          ))}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`note-${suffix}`}>Note pour l’accueil</label>
        <input
          id={`note-${suffix}`}
          name="note"
          maxLength={300}
          placeholder="Accompagner à sa table"
          defaultValue={guest?.note}
        />
      </div>
    </div>
  );
}

export default async function OrganizerGuestsPage({ params, searchParams }: Props) {
  const { id } = await params;
  const query = await searchParams;
  const { access, event } = await requireOrganizerEvent(id);
  const buyers = query.vue === "acheteurs";
  const q = (query.q || "").trim().slice(0, 80);
  const page = Math.max(1, Number.parseInt(query.page || "1", 10) || 1);
  const paging = { skip: (page - 1) * PER_PAGE, take: PER_PAGE };

  const contains = { contains: q, mode: "insensitive" as const };
  const guestWhere = { eventId: id, ...(q ? { OR: [{ fullName: contains }, { phone: contains }] } : {}) };
  const ticketWhere = {
    eventId: id,
    ...SEATED_TICKETS,
    ...(q ? { OR: [{ holderName: contains }, { publicCode: contains }] } : {}),
  };

  const [tables, guestCount, ticketCount, found, guests, tickets] = await Promise.all([
    listTables(id),
    prisma.eventGuest.count({ where: { eventId: id } }),
    prisma.ticket.count({ where: { eventId: id, ...SEATED_TICKETS } }),
    buyers ? prisma.ticket.count({ where: ticketWhere }) : prisma.eventGuest.count({ where: guestWhere }),
    buyers
      ? []
      : prisma.eventGuest.findMany({
          where: guestWhere,
          include: { table: true },
          orderBy: [{ fullName: "asc" }, { id: "asc" }],
          ...paging,
        }),
    buyers
      ? prisma.ticket.findMany({
          where: ticketWhere,
          include: { ticketType: { select: { name: true } }, order: { select: { buyerName: true } } },
          orderBy: [{ holderName: "asc" }, { id: "asc" }],
          ...paging,
        })
      : [],
  ]);
  const options: TableOption[] = tables.map((table) => ({
    id: table.id,
    title: tableTitle(table),
    seats: table.seats,
    taken: table.taken,
  }));
  const hrefFor = (target: number) => {
    const search = new URLSearchParams();
    if (buyers) search.set("vue", "acheteurs");
    if (q) search.set("q", q);
    if (target > 1) search.set("page", String(target));
    const text = search.toString();
    return `/organisateur/evenements/${id}/invites${text ? `?${text}` : ""}`;
  };

  return (
    <section className="organizer-space mx-auto max-w-5xl px-4 py-28 md:px-6">
      <OrganizerEventHeader event={event} current="invites" owner={access.owner} />
      <datalist id="types-acces">
        {ACCESS_TYPES.map((type) => (
          <option key={type} value={type} />
        ))}
      </datalist>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <details className="admin-card">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">Ajouter un invité</summary>
          <ActionForm action={saveGuest} fields={{ eventId: id }} submit="Ajouter" resetOnSuccess className="mt-4">
            <GuestFields tables={options} suffix="nouveau" />
          </ActionForm>
        </details>
        <details className="admin-card">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">Ajouter depuis Excel (CSV)</summary>
          <div className="mt-4">
            <GuestImport eventId={id} />
          </div>
        </details>
      </div>

      <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/organisateur/evenements/${id}/invites`}
            className={`chip${buyers ? "" : " is-active"}`}
            aria-current={buyers ? undefined : "page"}
          >
            Liste d’invités ({guestCount})
          </Link>
          <Link
            href={`/organisateur/evenements/${id}/invites?vue=acheteurs`}
            className={`chip${buyers ? " is-active" : ""}`}
            aria-current={buyers ? "page" : undefined}
          >
            Porteurs de billet ({ticketCount})
          </Link>
        </div>
        <form className="flex w-full gap-2 sm:w-auto" role="search">
          {buyers ? <input type="hidden" name="vue" value="acheteurs" /> : null}
          <input name="q" type="search" defaultValue={q} placeholder="Chercher un nom" aria-label="Chercher un nom" />
          <button type="submit" className="admin-btn admin-btn-ghost">
            Chercher
          </button>
        </form>
      </div>

      <ul className="mt-6 divide-y divide-line border-y border-line">
        {guests.map((guest) => (
          <li key={guest.id} className="grid gap-3 py-4 md:grid-cols-[1fr_16rem] md:items-start">
            <details className="min-w-0">
              <summary className="min-h-11 cursor-pointer">
                <span className="font-semibold">{guest.fullName}</span>
                <span className="mt-0.5 block text-sm text-paper-muted">
                  {[guest.accessType, guest.phone, guest.note].filter(Boolean).join(" · ") || "Modifier"}
                </span>
                {guest.arrivedAt ? (
                  <span className="mt-0.5 block text-sm font-semibold text-success">
                    Arrivé à {formatEventClock(guest.arrivedAt)}
                  </span>
                ) : null}
              </summary>
              <ActionForm action={saveGuest} fields={{ eventId: id, id: guest.id }} submit="Enregistrer" className="mt-4">
                <GuestFields guest={guest} tables={options} suffix={guest.id} />
              </ActionForm>
              {guest.arrivedAt ? (
                <ActionForm
                  action={undoGuestArrival}
                  fields={{ eventId: id, id: guest.id }}
                  submit="Annuler son arrivée"
                  variant="ghost"
                  className="mt-3"
                />
              ) : (
                <ActionForm
                  action={deleteGuest}
                  fields={{ eventId: id, id: guest.id }}
                  submit="Retirer de la liste"
                  variant="danger"
                  className="mt-3"
                />
              )}
            </details>
            <TableSelect
              action={assignTable}
              fields={{ eventId: id, id: guest.id, kind: "guest" }}
              value={guest.tableId || ""}
              tables={options}
              label={`Table de ${guest.fullName}`}
            />
          </li>
        ))}
        {tickets.map((ticket) => (
          <li key={ticket.id} className="grid gap-3 py-4 md:grid-cols-[1fr_16rem] md:items-start">
            <details className="min-w-0">
              <summary className="min-h-11 cursor-pointer">
                <span className="font-semibold">{ticket.holderName}</span>
                <span className="mt-0.5 block text-sm text-paper-muted">
                  {ticket.ticketType.name} · {ticket.publicCode}
                  {ticket.order.buyerName !== ticket.holderName ? ` · acheté par ${ticket.order.buyerName}` : ""}
                </span>
              </summary>
              <ActionForm
                action={renameTicket}
                fields={{ id: ticket.id }}
                submit="Enregistrer le nom"
                className="mt-4 space-y-4"
              >
                <div>
                  <label htmlFor={`holder-${ticket.id}`}>Nom de la personne qui entrera avec ce billet</label>
                  <input
                    id={`holder-${ticket.id}`}
                    name="holderName"
                    required
                    maxLength={120}
                    defaultValue={ticket.holderName}
                  />
                </div>
              </ActionForm>
            </details>
            <TableSelect
              action={assignTable}
              fields={{ eventId: id, id: ticket.id, kind: "ticket" }}
              value={ticket.tableId || ""}
              tables={options}
              label={`Table de ${ticket.holderName}`}
            />
          </li>
        ))}
        {!guests.length && !tickets.length ? (
          <li className="py-10 text-center text-paper-muted">
            {q
              ? `Personne ne correspond à « ${q} ».`
              : buyers
                ? "Aucun billet délivré pour l’instant."
                : "Aucun invité. Ajoutez-les un par un, ou depuis un fichier Excel enregistré en CSV."}
          </li>
        ) : null}
      </ul>
      <Pagination
        page={page}
        pageCount={Math.ceil(found / PER_PAGE)}
        hrefFor={hrefFor}
        label="Pages de la liste"
        previousLabel="Précédent"
        nextLabel="Suivant"
      />
    </section>
  );
}
