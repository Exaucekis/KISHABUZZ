"use client";

import { startTransition, useActionState, useId } from "react";
import { reviewEvent, reviewOrganizer } from "@/actions/admin/organizers";
import { SubmitButton } from "@/components/admin/SubmitButton";
import type { AdminActionState } from "@/lib/admin";

const initial: AdminActionState = { ok: false, message: "" };

type Choice = { value: string; label: string; variant: "primary" | "ghost" | "danger" };

function DecisionForm({
  action,
  fields,
  hint,
  choices,
}: {
  action: (state: AdminActionState, formData: FormData) => Promise<AdminActionState>;
  fields: Record<string, string>;
  hint: string;
  choices: Choice[];
}) {
  const [state, dispatch, pending] = useActionState(action, initial);
  const noteId = useId();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
        startTransition(() => dispatch(formData));
      }}
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label htmlFor={noteId}>Message</label>
      <textarea id={noteId} name="note" rows={2} maxLength={1000} />
      <p className="admin-hint">{hint}</p>
      {state.message ? (
        <p role={state.ok ? "status" : "alert"} className={`mt-3 text-sm ${state.ok ? "text-emerald-300" : "text-red-300"}`}>
          {state.message}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {choices.map((choice) => (
          <SubmitButton
            key={choice.value}
            name="decision"
            value={choice.value}
            variant={choice.variant}
            busy={pending}
            pendingLabel="Patientez…"
          >
            {choice.label}
          </SubmitButton>
        ))}
      </div>
    </form>
  );
}

const ORGANIZER_CHOICES: Record<string, Choice[]> = {
  PENDING: [
    { value: "APPROVE", label: "Accepter", variant: "primary" },
    { value: "REJECT", label: "Refuser", variant: "danger" },
  ],
  REJECTED: [{ value: "APPROVE", label: "Accepter finalement", variant: "ghost" }],
  APPROVED: [{ value: "SUSPEND", label: "Suspendre", variant: "danger" }],
  SUSPENDED: [{ value: "RESTORE", label: "Rétablir", variant: "primary" }],
};

export function OrganizerDecision({ id, status }: { id: string; status: string }) {
  const choices = ORGANIZER_CHOICES[status];
  if (!choices) return null;
  return (
    <DecisionForm
      action={reviewOrganizer}
      fields={{ id }}
      hint={
        status === "PENDING" || status === "APPROVED"
          ? "Envoyé par e-mail à l’organisateur. Obligatoire pour refuser ou suspendre."
          : "Facultatif : gardé dans la fiche de l’organisateur."
      }
      choices={choices}
    />
  );
}

export function EventDecision({
  id,
  submittedAt,
  creation,
}: {
  id: string;
  submittedAt: string;
  creation: boolean;
}) {
  return (
    <DecisionForm
      action={reviewEvent}
      fields={{ id, submittedAt }}
      hint="Envoyé par e-mail à l’organisateur. Obligatoire pour renvoyer."
      choices={[
        { value: "ACCEPT", label: creation ? "Accepter et publier" : "Accepter le changement", variant: "primary" },
        { value: "RETURN", label: "Renvoyer avec le message", variant: "ghost" },
      ]}
    />
  );
}
