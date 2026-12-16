"use client";

import { useFormStatus } from "react-dom";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Button } from "./button";
import { cn } from "@/lib/cn";

/** Submit button that shows the form's pending state (prevents double submits). */
export function SubmitButton({
  children,
  pendingLabel,
  ...props
}: React.ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="spot" size="lg" loading={pending} {...props}>
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}

/** Form-level result line. Errors are announced; success is polite. */
export function FormMessage({ ok, message, className }: { ok?: boolean; message?: string; className?: string }) {
  if (!message) return null;
  const Icon = ok ? CircleCheck : CircleAlert;
  return (
    <p
      role={ok ? "status" : "alert"}
      className={cn("flex items-start gap-2 text-sm font-semibold", ok ? "text-spot" : "text-danger", className)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      {message}
    </p>
  );
}
