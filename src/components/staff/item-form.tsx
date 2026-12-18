"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Plus, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DietMark, type Diet } from "@/components/ui/diet-mark";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { SelectField, TextAreaField, TextField, fieldClass } from "@/components/ui/text-field";
import { ConfirmDelete } from "@/components/staff/controls";
import { MAX_VARIANTS } from "@/lib/validation/menu";
import type { FormState } from "@/lib/validation/restaurant";
import { cn } from "@/lib/cn";

export type ItemFormInitial = {
  categoryId: string;
  name: string;
  description: string;
  diet: Diet;
  isAvailable: boolean;
  price: string;
  variants: { id?: string; name: string; price: string }[];
};

const DIET_OPTIONS: { value: Diet; label: string }[] = [
  { value: "veg", label: "Veg" },
  { value: "non_veg", label: "Non-veg" },
  { value: "egg", label: "Egg" },
  { value: "vegan", label: "Vegan" },
];
const PRESETS = [["Large", "Small"], ["Half", "Full"]];

type Row = { key: number; id?: string; name: string; price: string };

/**
 * Add/edit one menu item. Fields are controlled so nothing a cashier typed is
 * lost when the server sends back a validation error (React resets forms on submit).
 */
export function ItemForm({
  action,
  categories,
  initial,
  cancelHref,
  deleteAction,
  seen,
  warning,
}: {
  action: (p: FormState, fd: FormData) => Promise<FormState>;
  categories: { id: string; name: string }[];
  initial: ItemFormInitial;
  cancelHref: string;
  deleteAction?: () => Promise<void>;
  /** Fingerprint of the dish this form was opened with; the server refuses to overwrite a newer one. */
  seen?: string;
  warning?: React.ReactNode;
}) {
  const [state, formAction, saving] = useActionState(action, {});
  const [f, setF] = useState(initial);
  const [hasVariants, setHasVariants] = useState(initial.variants.length > 0);
  const [rows, setRows] = useState<Row[]>(
    initial.variants.length ? initial.variants.map((v, i) => ({ key: i, ...v })) : [{ key: 0, name: "", price: "" }, { key: 1, name: "", price: "" }],
  );
  const [nextKey, setNextKey] = useState(rows.length);
  const e = state.errors ?? {};
  const set = <K extends keyof ItemFormInitial>(k: K, v: ItemFormInitial[K]) => setF((p) => ({ ...p, [k]: v }));
  const setRow = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = (name = "") => {
    setRows((rs) => [...rs, { key: nextKey, name, price: "" }]);
    setNextKey((k) => k + 1);
  };
  const applyPreset = (names: string[]) => {
    setRows(names.map((name, i) => ({ key: nextKey + i, name, price: rows[i]?.price ?? "" })));
    setNextKey((k) => k + names.length);
  };

  return (
    <form action={formAction} className="grid max-w-2xl gap-6">
      <SelectField name="categoryId" label="Category" value={f.categoryId} onChange={(ev) => set("categoryId", ev.target.value)} error={e.categoryId}>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </SelectField>
      <TextField name="name" label="Item name" value={f.name} onChange={(ev) => set("name", ev.target.value)} error={e.name} maxLength={80} required />
      <TextAreaField
        name="description"
        label="Description (optional)"
        value={f.description}
        onChange={(ev) => set("description", ev.target.value)}
        error={e.description}
        hint="One line guests read under the name, e.g. “With mint and lime”."
        maxLength={240}
      />

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Food type</legend>
        <div className="flex flex-wrap gap-2">
          {DIET_OPTIONS.map((d) => (
            <label
              key={d.value}
              className={cn(
                "inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border-[1.5px] px-4 font-semibold transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-key",
                f.diet === d.value ? "border-key bg-key text-stock" : "border-key bg-stock hover:bg-tone-1",
              )}
            >
              <input type="radio" name="diet" value={d.value} checked={f.diet === d.value} onChange={() => set("diet", d.value)} className="sr-only" />
              <span className={cn("grid place-items-center", f.diet === d.value && "rounded-[2px] bg-stock")}>
                <DietMark diet={d.value} />
              </span>
              {d.label}
            </label>
          ))}
        </div>
        {e.diet ? <p className="mt-1.5 text-[13px] font-semibold text-danger">{e.diet}</p> : null}
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm font-semibold">Price</legend>
        <label className="inline-flex items-center gap-2.5 font-semibold">
          <input type="checkbox" name="hasVariants" checked={hasVariants} onChange={(ev) => setHasVariants(ev.target.checked)} className="size-5 accent-spot" />
          Comes in sizes (Large / Small, Half / Full)
        </label>

        {!hasVariants ? (
          <TextField
            name="price"
            label="Price (₹)"
            inputMode="decimal"
            value={f.price}
            onChange={(ev) => set("price", ev.target.value)}
            error={e.price}
            placeholder="160"
            className="max-w-48"
          />
        ) : (
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-tone-4">Quick fill:</span>
              {PRESETS.map((p) => (
                <button key={p.join()} type="button" onClick={() => applyPreset(p)} className="h-9 rounded-full border-[1.5px] border-key px-3 font-semibold hover:bg-tone-1">
                  {p.join(" / ")}
                </button>
              ))}
            </div>
            {rows.map((r, i) => (
              <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_8rem_auto] items-center gap-2">
                <input type="hidden" name="variantId" value={r.id ?? ""} />
                <input
                  name="variantName"
                  aria-label={`Size ${i + 1} name`}
                  placeholder={i === 0 ? "Large" : "Small"}
                  value={r.name}
                  onChange={(ev) => setRow(r.key, { name: ev.target.value })}
                  maxLength={24}
                  className={cn(fieldClass, "h-12")}
                />
                <input
                  name="variantPrice"
                  aria-label={`Size ${i + 1} price in rupees`}
                  placeholder="₹"
                  inputMode="decimal"
                  value={r.price}
                  onChange={(ev) => setRow(r.key, { price: ev.target.value })}
                  className={cn(fieldClass, "h-12")}
                />
                <button
                  type="button"
                  onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                  aria-label={`Remove size ${r.name || i + 1}`}
                  disabled={rows.length <= 2}
                  className="grid size-10 place-items-center rounded-full hover:bg-tone-1 disabled:opacity-30 [&_svg]:size-[18px]"
                >
                  <X aria-hidden />
                </button>
              </div>
            ))}
            {rows.length < MAX_VARIANTS ? (
              <button type="button" onClick={() => addRow()} className="inline-flex items-center gap-1.5 justify-self-start text-sm font-semibold underline">
                <Plus className="size-4" aria-hidden />
                Add a size
              </button>
            ) : null}
            {e.variants ? <p role="alert" className="text-[13px] font-semibold text-danger">{e.variants}</p> : null}
          </div>
        )}
      </fieldset>

      <label className="inline-flex items-center gap-2.5 font-semibold">
        <input type="checkbox" name="isAvailable" checked={f.isAvailable} onChange={(ev) => set("isAvailable", ev.target.checked)} className="size-5 accent-spot" />
        Available now (untick to show it as sold out)
      </label>

      {seen === undefined ? null : <input type="hidden" name="seen" value={state.values?.seen ?? seen} />}
      {warning && !saving && !state.message ? (
        <div role="status" className="border-[1.5px] border-key bg-spot-wash px-4 py-3">
          {warning}
        </div>
      ) : null}
      <FormMessage message={state.message} />
      <div className="flex flex-wrap items-center gap-3 border-t border-tone-2 pt-5">
        <SubmitButton pendingLabel="Saving…">Save item</SubmitButton>
        <Link href={cancelHref} className={buttonVariants({ variant: "ghost" })}>
          Cancel
        </Link>
        {deleteAction ? (
          <span className="ml-auto">
            <ConfirmDelete action={deleteAction} what={initial.name || "this item"} />
          </span>
        ) : null}
      </div>
    </form>
  );
}
