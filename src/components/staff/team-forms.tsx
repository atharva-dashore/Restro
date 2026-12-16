"use client";

import { useActionState, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { SelectField, fieldClass } from "@/components/ui/text-field";
import { ROLE_LABEL, type Role } from "@/lib/permissions";
import type { FormState } from "@/lib/validation/restaurant";
import type { InviteState } from "@/server/actions/team";
import { cn } from "@/lib/cn";

const ROLE_HELP: Record<Role, string> = {
  staff: "Takes orders and answers waiter calls.",
  manager: "Also edits the menu, tables and restaurant details.",
  owner: "Everything, including the team.",
};

export function InviteForm({ action, restaurantName }: { action: (p: InviteState, fd: FormData) => Promise<InviteState>; restaurantName: string }) {
  const [state, formAction] = useActionState(action, {});
  const [role, setRole] = useState<Role>("staff");
  const [copied, setCopied] = useState(false);
  const text = state.link ? `Join ${restaurantName} on Restro as ${ROLE_LABEL[(state.role as Role) ?? "staff"]}: ${state.link}` : "";

  return (
    <div className="grid gap-4">
      <form action={formAction} className="flex flex-wrap items-end gap-3">
        <SelectField name="role" label="Invite as" value={role} onChange={(e) => setRole(e.target.value as Role)} hint={ROLE_HELP[role]} className="w-64">
          <option value="staff">Staff</option>
          <option value="manager">Manager</option>
          <option value="owner">Owner</option>
        </SelectField>
        <SubmitButton size="md" pendingLabel="Creating link…" className="mb-[26px]">
          Create invite link
        </SubmitButton>
      </form>
      <FormMessage message={state.ok ? undefined : state.message} />
      {state.link ? (
        <div className="grid gap-2 border-[1.5px] border-key bg-spot-wash p-4">
          <p className="font-semibold">Send this link to the person you’re inviting. It works once and expires in 7 days.</p>
          <input readOnly value={state.link} aria-label="Invite link" onFocus={(e) => e.currentTarget.select()} className={cn(fieldClass, "h-11 text-[15px]")} />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="ink"
              onClick={async () => {
                await navigator.clipboard.writeText(state.link!);
                setCopied(true);
              }}
            >
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? "Copied" : "Copy link"}
            </Button>
            <a className="inline-flex h-9 items-center gap-2 rounded-full border-[1.5px] border-key px-4 text-sm font-bold hover:bg-tone-1" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
              <Share2 className="size-4" aria-hidden />
              Share on WhatsApp
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function RoleSelect({ action, role, name }: { action: (p: FormState, fd: FormData) => Promise<FormState>; role: Role; name: string }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <select
        name="role"
        defaultValue={role}
        aria-label={`Role for ${name}`}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className={cn(fieldClass, "h-10 w-36 text-[15px]")}
      >
        <option value="staff">Staff</option>
        <option value="manager">Manager</option>
        <option value="owner">Owner</option>
      </select>
      {state.message && !state.ok ? <span className="text-sm font-semibold text-danger">{state.message}</span> : null}
    </form>
  );
}
