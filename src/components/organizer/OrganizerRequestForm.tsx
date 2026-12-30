"use client";

import { startTransition, useActionState } from "react";
import { confirmOrganizerEmail, requestOrganizer, resendOrganizerCode } from "@/actions/organizer";
import { SubmitButton } from "@/components/admin/SubmitButton";
import type { AdminActionState } from "@/lib/admin";

const initial: AdminActionState = { ok: false, message: "" };

export type OrganizerRequestValues = { name: string; phone: string; city: string; about: string };

function Message({ state }: { state: AdminActionState }) {
  if (!state.message) return null;
  return (
    <p role={state.ok ? "status" : "alert"} className={`text-sm ${state.ok ? "text-success" : "text-danger"}`}>
      {state.message}
    </p>
  );
}

export function OrganizerRequestForm({ values, label }: { values: OrganizerRequestValues; label: string }) {
  const [state, action, pending] = useActionState(requestOrganizer, initial);
  const error = (name: string) =>
    state.fieldErrors?.[name]?.[0] ? (
      <p id={`${name}-error`} className="mt-1 text-sm text-danger">
        {state.fieldErrors[name][0]}
      </p>
    ) : null;
  const invalid = (name: string) =>
    state.fieldErrors?.[name]?.[0] ? { "aria-invalid": true, "aria-describedby": `${name}-error` } : {};

  return (
    <form
      className="admin-card space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => action(formData));
      }}
    >
      <div>
        <label htmlFor="name">Nom de votre structure, ou votre nom</label>
        <input id="name" name="name" required maxLength={120} defaultValue={values.name} {...invalid("name")} />
        {error("name")}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="phone">Téléphone</label>
          <input
            id="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            required
            defaultValue={values.phone}
            {...invalid("phone")}
          />
          {error("phone")}
        </div>
        <div>
          <label htmlFor="city">Ville</label>
          <input id="city" name="city" required maxLength={80} defaultValue={values.city} {...invalid("city")} />
          {error("city")}
        </div>
      </div>
      <div>
        <label htmlFor="about">Quels événements organisez-vous ?</label>
        <textarea
          id="about"
          name="about"
          rows={5}
          required
          maxLength={1000}
          defaultValue={values.about}
          {...invalid("about")}
        />
        {error("about")}
      </div>
      <Message state={state} />
      <SubmitButton busy={pending} pendingLabel="Envoi…">
        {label}
      </SubmitButton>
    </form>
  );
}

export function OrganizerCodeForm({ email }: { email: string }) {
  const [state, action] = useActionState(confirmOrganizerEmail, initial);
  const [sent, resend] = useActionState(resendOrganizerCode, initial);

  return (
    <div className="admin-card space-y-5">
      <h2 className="font-display text-2xl">Confirmez votre e-mail</h2>
      <p className="text-paper-muted">
        Nous avons envoyé un code à six chiffres à <strong className="break-all text-paper">{email}</strong>. Pensez à
        regarder dans les indésirables.
      </p>
      <form action={action} className="space-y-4">
        <div>
          <label htmlFor="code">Code reçu</label>
          <input
            id="code"
            name="code"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            className="max-w-48 font-mono tracking-[0.3em]"
          />
        </div>
        <Message state={state} />
        <SubmitButton pendingLabel="Vérification…">Confirmer</SubmitButton>
      </form>
      <form action={resend} className="space-y-3 border-t border-line pt-5">
        <Message state={sent} />
        <SubmitButton variant="ghost" pendingLabel="Envoi…">
          Renvoyer un code
        </SubmitButton>
      </form>
    </div>
  );
}
