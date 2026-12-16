"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { Masthead } from "@/components/ui/masthead";
import { PoweredBy } from "@/components/ui/powered-by";
import { TextField } from "@/components/ui/text-field";
import type { FormState } from "@/lib/validation/restaurant";

/** First screen after the scan: just a name. No sign-up, no app. */
export function GuestWelcome({
  restaurant,
  table,
  action,
  name,
}: {
  restaurant: { name: string; locality: string | null };
  table: string;
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  /** Already known from an earlier visit. */
  name?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  return (
    <div className="flex min-h-dvh flex-col pb-safe">
      <Masthead name={restaurant.name} locality={restaurant.locality ?? undefined} table={table} />
      <form action={formAction} className="mx-[18px] mt-8 grid gap-4">
        <div>
          <h2 className="font-display-tight text-[1.75rem]">Welcome. What’s your name?</h2>
          <p className="mt-1 text-tone-4">So staff know whose order is whose. No sign-up needed.</p>
        </div>
        <TextField
          name="name"
          label="Your name"
          autoComplete="given-name"
          autoCapitalize="words"
          enterKeyHint="go"
          maxLength={40}
          required
          defaultValue={state.values?.name ?? name}
          error={state.errors?.name}
        />
        <FormMessage message={state.message} />
        <SubmitButton pendingLabel="Opening the menu…" className="w-full">
          See the menu
        </SubmitButton>
      </form>
      <PoweredBy className="mt-auto pt-10 pb-4" />
    </div>
  );
}
