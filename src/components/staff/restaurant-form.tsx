"use client";

import { useActionState, useState } from "react";
import { ColorField } from "@/components/ui/color-field";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { Masthead } from "@/components/ui/masthead";
import { TenantScope } from "@/components/ui/tenant-scope";
import { TextAreaField, TextField } from "@/components/ui/text-field";
import { slugify } from "@/lib/slug";
import type { FormState } from "@/lib/validation/restaurant";

export type RestaurantFormValues = {
  name: string;
  slug?: string;
  locality: string;
  address: string;
  phone: string;
  accentColor: string;
};

/**
 * Create (onboarding) and edit (settings) share this form. The live masthead
 * shows exactly what guests will see for *this* restaurant: nothing is fixed.
 */
export function RestaurantForm({
  mode,
  action,
  initial,
  readOnly = false,
  seen,
  warning,
}: {
  mode: "create" | "edit";
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  initial: RestaurantFormValues;
  readOnly?: boolean;
  /** Fingerprint of the details this form was opened with; the server refuses to overwrite newer ones. */
  seen?: string;
  warning?: React.ReactNode;
}) {
  const [state, formAction, saving] = useActionState(action, {});
  const [name, setName] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(false);
  const [locality, setLocality] = useState(initial.locality);
  const [accent, setAccent] = useState(initial.accentColor);
  const e = state.errors ?? {};
  const v = state.values;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
      <form action={formAction} className="grid gap-5">
        <fieldset disabled={readOnly} className="grid gap-5 disabled:opacity-100">
          <TextField
            name="name"
            label="Restaurant name"
            value={name}
            onChange={(ev) => {
              setName(ev.target.value);
              if (mode === "create" && !slugTouched) setSlug(slugify(ev.target.value));
            }}
            error={e.name}
            required
            maxLength={60}
            autoComplete="organization"
          />
          {mode === "create" ? (
            <TextField
              name="slug"
              label="Web address"
              value={slug}
              onChange={(ev) => {
                setSlugTouched(true);
                setSlug(ev.target.value.toLowerCase());
              }}
              error={e.slug}
              hint={`Your menu link: /r/${slug || "your-restaurant"}. It's printed in your QR codes, so it can't change later.`}
              required
              autoCapitalize="none"
              spellCheck={false}
              maxLength={40}
            />
          ) : null}
          <TextField
            name="locality"
            label="Area"
            value={locality}
            onChange={(ev) => setLocality(ev.target.value)}
            error={e.locality}
            hint="Shown under your name on the menu, e.g. “Transport Nagar, Korba”."
            maxLength={80}
          />
          <TextField name="phone" label="Phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={v?.phone ?? initial.phone} error={e.phone} maxLength={20} />
          <TextAreaField name="address" label="Full address" autoComplete="street-address" defaultValue={v?.address ?? initial.address} error={e.address} maxLength={300} />
          <ColorField name="accentColor" label="Brand colour" value={accent} onChange={setAccent} error={e.accentColor} />
        </fieldset>
        {seen === undefined ? null : <input type="hidden" name="seen" value={state.values?.seen ?? seen} />}
        {warning && !saving && !state.message ? (
          <div role="status" className="border-[1.5px] border-key bg-spot-wash px-4 py-3">
            {warning}
          </div>
        ) : null}
        <FormMessage ok={state.ok} message={state.message} />
        {readOnly ? (
          <p className="text-sm text-tone-4">Only owners and managers can change these details.</p>
        ) : (
          <SubmitButton className="justify-self-start" pendingLabel={mode === "create" ? "Creating…" : "Saving…"}>
            {mode === "create" ? "Create restaurant" : "Save changes"}
          </SubmitButton>
        )}
      </form>

      <aside aria-label="Guest preview" className="lg:sticky lg:top-6">
        <p className="mb-2 text-sm font-semibold">What guests see</p>
        <div className="border-[1.5px] border-tone-2 bg-stock pb-4">
          <TenantScope accent={accent || null}>
            <Masthead name={name.trim() || "Your restaurant"} locality={locality.trim() || undefined} table="04" />
          </TenantScope>
        </div>
      </aside>
    </div>
  );
}
