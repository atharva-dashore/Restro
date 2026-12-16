"use client";

import { useActionState, useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { TextField } from "@/components/ui/text-field";
import type { FormState } from "@/lib/validation/restaurant";

/** "Add a category" — resets itself after a successful save. */
export function AddCategoryForm({ action, first }: { action: (p: FormState, fd: FormData) => Promise<FormState>; first: boolean }) {
  const [state, formAction] = useActionState(async (p: FormState, fd: FormData) => {
    const r = await action(p, fd);
    return { ...r, nonce: Date.now() };
  }, {} as FormState & { nonce?: number });
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3" key={state.ok ? state.nonce : "form"}>
      <TextField
        name="name"
        label={first ? "First category" : "New category"}
        placeholder="e.g. Starters, Beverages"
        error={state.errors?.name}
        defaultValue={state.ok ? "" : state.values?.name}
        maxLength={40}
        required
        className="min-w-60 flex-1"
      />
      <SubmitButton size="md" variant="outline" pendingLabel="Adding…">
        Add category
      </SubmitButton>
      <FormMessage message={state.message} className="w-full" />
    </form>
  );
}

/** Category name with an inline rename. */
export function CategoryName({
  name,
  action,
  canEdit,
}: {
  name: string;
  action: (p: FormState, fd: FormData) => Promise<FormState>;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [state, formAction] = useActionState(async (p: FormState, fd: FormData) => {
    const r = await action(p, fd);
    if (r.ok) setEditing(false);
    return r;
  }, {} as FormState);

  if (!editing) {
    return (
      <div className="flex min-w-0 items-center gap-1">
        <h2 className="font-display-tight truncate text-2xl">{name}</h2>
        {canEdit ? (
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label={`Rename ${name}`}
            title="Rename"
            className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-spot-ink active:scale-95 [&_svg]:size-4"
          >
            <Pencil aria-hidden />
          </button>
        ) : null}
      </div>
    );
  }
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2 text-key">
      <input
        name="name"
        defaultValue={name}
        aria-label="Category name"
        maxLength={40}
        autoFocus
        className="h-10 min-w-0 flex-1 border-[1.5px] border-key bg-stock px-3 text-[17px] font-semibold focus-visible:outline-none"
      />
      <SubmitButton size="sm" variant="ink" pendingLabel="Saving…">
        Save
      </SubmitButton>
      <Button size="sm" variant="outline" onClick={() => setEditing(false)}>
        Cancel
      </Button>
      {state.errors?.name ? <p className="w-full text-sm font-semibold text-stock">{state.errors.name}</p> : null}
    </form>
  );
}
