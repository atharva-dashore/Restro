"use client";

import { useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/** Icon-only submit for a one-shot row action (move, hide). Shows a spinner while pending. */
export function IconSubmit({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      aria-label={label}
      title={label}
      aria-busy={pending || undefined}
      className={cn(
        "grid size-10 place-items-center rounded-full text-key transition-[background-color,transform] duration-150 ease-out hover:bg-tone-1 active:scale-95 aria-busy:pointer-events-none [&_svg]:size-[18px]",
        className,
      )}
    >
      {pending ? <LoaderCircle className="animate-spin" aria-hidden /> : children}
    </button>
  );
}

/** Wraps a bound Server Action in a form so a row action works without client state. */
export function RowAction({ action, label, children }: { action: () => Promise<void>; label: string; children: React.ReactNode }) {
  return (
    <form action={action}>
      <IconSubmit label={label}>{children}</IconSubmit>
    </form>
  );
}

/** Two-step delete: no browser dialog, and a slip of the thumb can't destroy data. Not a <form>: it also sits inside the item form. */
export function ConfirmDelete({ action, what, detail }: { action: () => Promise<void>; what: string; detail?: string }) {
  const [asking, setAsking] = useState(false);
  const [deleting, start] = useTransition();
  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        aria-label={`Delete ${what}`}
        title={`Delete ${what}`}
        className="grid size-10 place-items-center rounded-full text-danger transition-[background-color,transform] duration-150 ease-out hover:bg-danger/5 active:scale-95 [&_svg]:size-[18px]"
      >
        <Trash2 aria-hidden />
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Confirm deleting ${what}`}>
      <span className="text-sm font-semibold text-danger">{detail ?? `Delete ${what}?`}</span>
      <Button size="sm" variant="danger" loading={deleting} autoFocus onClick={() => start(action)}>
        Delete
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
        Keep
      </Button>
    </div>
  );
}

/** Availability switch posting to a bound action. role=switch so screen readers announce on/off. */
export function SwitchAction({
  action,
  checked,
  label,
  onText = "On menu",
  offText = "Sold out",
}: {
  action: () => Promise<void>;
  checked: boolean;
  label: string;
  onText?: string;
  offText?: string;
}) {
  return (
    <form action={action}>
      <SwitchButton checked={checked} label={label} onText={onText} offText={offText} />
    </form>
  );
}

function SwitchButton({ checked, label, onText, offText }: { checked: boolean; label: string; onText: string; offText: string }) {
  const { pending } = useFormStatus();
  const on = pending ? !checked : checked; // reflect the tap at once
  return (
    <button
      type="submit"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className="group inline-flex h-10 items-center gap-2 rounded-full px-1 text-sm font-semibold"
    >
      <span
        aria-hidden
        className={cn(
          "relative h-6 w-10 rounded-full border-[1.5px] border-key transition-colors duration-150",
          on ? "bg-spot" : "bg-stock",
        )}
      >
        <span
          className={cn(
            "absolute top-1/2 size-4 -translate-y-1/2 rounded-full transition-[left,background-color] duration-200 ease-out",
            on ? "left-[18px] bg-stock" : "left-[3px] bg-key",
          )}
        />
      </span>
      <span className={on ? "text-key" : "text-tone-4"}>{on ? onText : offText}</span>
    </button>
  );
}
