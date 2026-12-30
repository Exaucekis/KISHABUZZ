import type { Metadata } from "next";
import { deleteTable, saveTable } from "@/actions/event-guests";
import { ActionForm } from "@/components/organizer/ActionForm";
import { OrganizerEventHeader } from "@/components/organizer/OrganizerEventHeader";
import { SEATED_TICKETS } from "@/lib/event-seating";
import { sortTables } from "@/lib/guest-list";
import { requireOrganizerEvent } from "@/lib/organizer-page";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Tables" };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

function TableFields({
  table,
  suffix,
}: {
  table?: { name: string; label: string; seats: number };
  suffix: string;
}) {
  return (
    <div className="mb-4 grid gap-4 sm:grid-cols-[1fr_1fr_7rem]">
      <div>
        <label htmlFor={`name-${suffix}`}>Nom</label>
        <input id={`name-${suffix}`} name="name" required maxLength={60} defaultValue={table?.name || "Table"} />
      </div>
      <div>
        <label htmlFor={`label-${suffix}`}>Zone ou groupe</label>
        <input
          id={`label-${suffix}`}
          name="label"
          maxLength={60}
          placeholder="Invités VIP"
          defaultValue={table?.label}
        />
      </div>
      <div>
        <label htmlFor={`seats-${suffix}`}>Places</label>
        <input id={`seats-${suffix}`} name="seats" type="number" min={0} max={1000} defaultValue={table?.seats ?? 10} />
      </div>
    </div>
  );
}

export default async function OrganizerTablesPage({ params }: Props) {
  const { id } = await params;
  const { access, event } = await requireOrganizerEvent(id);
  const tables = sortTables(
    await prisma.eventTable.findMany({
      where: { eventId: id },
      include: {
        guests: { select: { id: true, fullName: true, arrivedAt: true }, orderBy: { fullName: "asc" } },
        tickets: {
          where: SEATED_TICKETS,
          select: { id: true, holderName: true },
          orderBy: { holderName: "asc" },
        },
      },
    })
  );
  const seats = tables.reduce((sum, table) => sum + table.seats, 0);
  const taken = tables.reduce((sum, table) => sum + table.guests.length + table.tickets.length, 0);

  return (
    <section className="organizer-space mx-auto max-w-5xl px-4 py-28 md:px-6">
      <OrganizerEventHeader event={event} current="tables" owner={access.owner} />

      <div className="admin-card mt-8">
        <h2 className="font-display text-xl">Ajouter des tables</h2>
        <ActionForm action={saveTable} fields={{ eventId: id }} submit="Ajouter" className="mt-4">
          <TableFields suffix="nouvelle" />
          <div className="mb-4 max-w-40">
            <label htmlFor="count">Combien de tables ?</label>
            <input id="count" name="count" type="number" min={1} max={100} defaultValue={1} />
          </div>
          <p className="admin-hint mb-4">
            À partir de 2, elles sont numérotées : Table 01, Table 02… Mettez 0 place pour ne pas fixer de limite.
          </p>
        </ActionForm>
      </div>

      {tables.length ? (
        <p className="mt-10 text-paper-muted">
          {tables.length} table{tables.length > 1 ? "s" : ""} · {taken} personne{taken > 1 ? "s" : ""} placée
          {taken > 1 ? "s" : ""}
          {seats ? ` pour ${seats} place${seats > 1 ? "s" : ""}` : ""}. On place une personne depuis la rubrique « Invités ».
        </p>
      ) : (
        <p className="mt-10 text-paper-muted">
          Aucune table. Si votre événement est debout ou en placement libre, vous n’en avez pas besoin.
        </p>
      )}
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {tables.map((table) => {
          const count = table.guests.length + table.tickets.length;
          const over = table.seats > 0 && count > table.seats;
          return (
            <li key={table.id} className="admin-card">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display text-xl">{table.name}</h3>
                  {table.label ? <p className="text-sm text-paper-muted">{table.label}</p> : null}
                </div>
                <p className={`whitespace-nowrap font-semibold tabular-nums ${over ? "text-danger" : ""}`}>
                  {count}
                  {table.seats ? ` / ${table.seats}` : ""}
                  {over ? " · trop plein" : table.seats && count === table.seats ? " · pleine" : ""}
                </p>
              </div>
              {count ? (
                <p className="mt-3 text-sm text-paper-muted">
                  {[...table.guests.map((guest) => guest.fullName), ...table.tickets.map((ticket) => ticket.holderName)].join(
                    ", "
                  )}
                </p>
              ) : null}
              <details className="mt-3">
                <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-ember-text">
                  Modifier
                </summary>
                <ActionForm
                  action={saveTable}
                  fields={{ eventId: id, id: table.id }}
                  submit="Enregistrer"
                  className="mt-3"
                >
                  <TableFields table={table} suffix={table.id} />
                </ActionForm>
                <ActionForm
                  action={deleteTable}
                  fields={{ eventId: id, id: table.id }}
                  submit="Supprimer la table"
                  variant="danger"
                  className="mt-3"
                >
                  {count ? <p className="admin-hint mb-3">Les personnes placées ici resteront sur la liste, sans table.</p> : null}
                </ActionForm>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
