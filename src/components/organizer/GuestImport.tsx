"use client";

import { startTransition, useActionState, useId, useState } from "react";
import { importGuests } from "@/actions/event-guests";
import { SubmitButton } from "@/components/admin/SubmitButton";
import type { AdminActionState } from "@/lib/admin";
import { decodeCsv } from "@/lib/csv";
import { readGuestCsv, type GuestImport as Reading } from "@/lib/guest-list";

const initial: AdminActionState = { ok: false, message: "" };
const FILE_MAX = 2 * 1024 * 1024;

/** Le fichier est lu dans le navigateur pour montrer ce qui sera ajouté avant de l'envoyer. */
export function GuestImport({ eventId }: { eventId: string }) {
  const [state, dispatch, pending] = useActionState(importGuests, initial);
  const [csv, setCsv] = useState("");
  const [read, setRead] = useState<Reading | null>(null);
  const inputId = useId();

  async function open(file: File | undefined) {
    setCsv("");
    setRead(null);
    if (!file) return;
    const fail = (error: string) => setRead({ guests: [], skipped: 0, error });
    if (/\.xlsx?$/i.test(file.name)) {
      fail("Dans Excel, choisissez « Enregistrer sous » puis le format CSV, et envoyez ce nouveau fichier.");
      return;
    }
    if (file.size > FILE_MAX) {
      fail("Fichier trop lourd (2 Mo maximum).");
      return;
    }
    const text = decodeCsv(await file.arrayBuffer());
    setCsv(text);
    setRead(readGuestCsv(text));
  }

  return (
    <div className="space-y-4">
      <p className="text-paper-muted">
        Une ligne par invité. Première ligne : <strong className="text-paper">Nom ; Téléphone ; Type ; Table ; Note</strong>.
        Seul le nom est obligatoire ; les tables qui n’existent pas encore sont créées.
      </p>
      <div>
        <label htmlFor={inputId}>Fichier CSV</label>
        <input
          id={inputId}
          type="file"
          accept=".csv,.txt,.xls,.xlsx,text/csv"
          className="block min-h-11 w-full text-sm"
          onChange={(event) => void open(event.target.files?.[0])}
        />
      </div>
      {read?.error ? (
        <p role="alert" className="text-sm text-danger">
          {read.error}
        </p>
      ) : null}
      {read && !read.error && !state.ok ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-line p-4">
            <p className="font-semibold">
              {read.guests.length} invité{read.guests.length > 1 ? "s" : ""} dans le fichier
              {read.skipped ? `, ${read.skipped} ligne${read.skipped > 1 ? "s" : ""} ignorée${read.skipped > 1 ? "s" : ""}` : ""}
            </p>
            <ul className="mt-2 space-y-1 text-sm text-paper-muted">
              {read.guests.slice(0, 4).map((guest, index) => (
                <li key={index}>
                  {[guest.fullName, guest.phone, guest.accessType, guest.table].filter(Boolean).join(" · ")}
                </li>
              ))}
              {read.guests.length > 4 ? <li>…</li> : null}
            </ul>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData();
              formData.set("eventId", eventId);
              formData.set("csv", csv);
              startTransition(() => dispatch(formData));
            }}
          >
            <SubmitButton busy={pending} pendingLabel="Ajout en cours…">
              Ajouter à la liste
            </SubmitButton>
          </form>
        </div>
      ) : null}
      {state.message ? (
        <p role={state.ok ? "status" : "alert"} className={`text-sm ${state.ok ? "text-success" : "text-danger"}`}>
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
