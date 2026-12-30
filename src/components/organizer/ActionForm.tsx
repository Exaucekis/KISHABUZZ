"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { SubmitButton } from "@/components/admin/SubmitButton";
import type { AdminActionState } from "@/lib/admin";
import { tableOptionLabel, type TableOption } from "@/lib/guest-list";

type Action = (state: AdminActionState, formData: FormData) => Promise<AdminActionState>;

const initial: AdminActionState = { ok: false, message: "" };

/** Formulaire court : garde la saisie en cas de refus et affiche la réponse à côté du bouton. */
export function ActionForm({
  action,
  fields = {},
  submit,
  variant = "primary",
  resetOnSuccess = false,
  className = "",
  children,
}: {
  action: Action;
  fields?: Record<string, string>;
  submit: string;
  variant?: "primary" | "ghost" | "danger";
  resetOnSuccess?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const [state, dispatch, pending] = useActionState(action, initial);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => dispatch(formData));
      }}
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton variant={variant} busy={pending} pendingLabel="Patientez…">
          {submit}
        </SubmitButton>
        {state.message ? (
          <p role={state.ok ? "status" : "alert"} className={`text-sm ${state.ok ? "text-success" : "text-danger"}`}>
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}

/** Choix de la table, enregistré dès la sélection. */
export function TableSelect({
  action,
  fields,
  value,
  tables,
  label,
}: {
  action: Action;
  fields: Record<string, string>;
  value: string;
  tables: TableOption[];
  label: string;
}) {
  const [state, dispatch, pending] = useActionState(action, initial);
  return (
    <div className="min-w-0">
      <select
        key={value}
        aria-label={label}
        defaultValue={value}
        disabled={pending}
        onChange={(event) => {
          const formData = new FormData();
          for (const [name, field] of Object.entries(fields)) formData.set(name, field);
          formData.set("tableId", event.target.value);
          startTransition(() => dispatch(formData));
        }}
      >
        <option value="">Sans table</option>
        {tables.map((table) => (
          <option key={table.id} value={table.id}>
            {tableOptionLabel(table)}
          </option>
        ))}
      </select>
      {state.message && (!state.ok || state.message.includes("Attention")) ? (
        <p role="alert" className="mt-1 text-sm text-danger">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
