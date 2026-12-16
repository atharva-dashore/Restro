"use client";

import { useActionState, useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { TextField, fieldClass } from "@/components/ui/text-field";
import type { FormState } from "@/lib/validation/restaurant";
import { cn } from "@/lib/cn";

type Action = (p: FormState, fd: FormData) => Promise<FormState>;

export function AddTablesForm({ action }: { action: Action }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <TextField name="count" label="How many" type="number" inputMode="numeric" min={1} max={50} defaultValue={state.values?.count ?? "4"} error={state.errors?.count} className="w-32" />
        <TextField name="prefix" label="Name starts with" defaultValue={state.values?.prefix ?? "T"} error={state.errors?.prefix} hint="T → T1, T2, T3…" maxLength={10} className="w-44" />
        <SubmitButton size="md" variant="outline" pendingLabel="Adding…">
          Add tables
        </SubmitButton>
      </div>
      <FormMessage ok={state.ok} message={state.message} />
    </form>
  );
}

/** Table name + seats, edited in place. */
export function TableLabel({ label, seats, action, canEdit }: { label: string; seats: number | null; action: Action; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const [state, formAction] = useActionState(async (p: FormState, fd: FormData) => {
    const r = await action(p, fd);
    if (r.ok) setEditing(false);
    return r;
  }, {} as FormState);

  if (!editing) {
    return (
      <div className="flex min-w-0 items-center gap-1">
        <span className="font-display-tight text-2xl">{label}</span>
        <span className="ml-1 text-sm text-tone-4">{seats ? `${seats} seats` : ""}</span>
        {canEdit ? (
          <button type="button" onClick={() => setEditing(true)} aria-label={`Rename ${label}`} title="Rename" className="grid size-9 place-items-center rounded-full hover:bg-tone-1 [&_svg]:size-4">
            <Pencil aria-hidden />
          </button>
        ) : null}
      </div>
    );
  }
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input name="label" defaultValue={label} aria-label="Table name" maxLength={20} autoFocus className={cn(fieldClass, "h-10 w-28")} />
      <input name="seats" defaultValue={seats ?? ""} aria-label="Seats" placeholder="Seats" inputMode="numeric" className={cn(fieldClass, "h-10 w-24")} />
      <SubmitButton size="sm" variant="ink" pendingLabel="Saving…">
        Save
      </SubmitButton>
      <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
        Cancel
      </Button>
      {state.errors ? <p className="w-full text-sm font-semibold text-danger">{state.errors.label ?? state.errors.seats}</p> : null}
    </form>
  );
}

/** Print the sheet from the browser (save as PDF works the same way). */
export function PrintButton() {
  return (
    <Button variant="spot" onClick={() => window.print()} className="print:hidden">
      Print or save as PDF
    </Button>
  );
}
