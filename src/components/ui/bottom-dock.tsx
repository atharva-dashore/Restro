import { ArrowRight, BellRing, Check, LoaderCircle } from "lucide-react";
import { formatPaise } from "@/lib/money";
import { cn } from "@/lib/cn";

/**
 * Bottom of the guest screen. Two layers:
 * - `aside` row (Call waiter) over a stock fade, so list content dissolves
 *   behind it instead of peeking around it; taps pass through the fade.
 * - an opaque stock floor holding the cart bar and the printer's imprint,
 *   padded clear of the home indicator. Nothing scrolls visibly beneath it.
 */
export function BottomDock({
  position = "fixed",
  aside,
  imprint,
  className,
  children,
}: {
  position?: "fixed" | "absolute";
  aside?: React.ReactNode;
  imprint?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn(position, "inset-x-0 bottom-0 z-30 flex flex-col pointer-events-none", className)}>
      {aside ? (
        <div className="flex justify-end bg-linear-to-b from-stock/0 to-stock to-40% px-3.5 pt-8 pb-3 *:pointer-events-auto">
          {aside}
        </div>
      ) : null}
      <div className="pointer-events-auto grid gap-2 bg-stock px-3.5 pb-[calc(env(safe-area-inset-bottom,0px)+0.5rem)]">
        {children}
        {imprint}
      </div>
    </div>
  );
}

/** The spot-ink order bar. Enters by sliding up once something is in the order. */
export function CartBar({
  count,
  totalPaise,
  onOpen,
  label = "View order",
}: {
  count: number;
  totalPaise: number;
  onOpen: () => void;
  label?: string;
}) {
  if (count <= 0) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "rule-double block w-full border-key bg-spot text-left text-stock",
        "transition-[transform,background-color] duration-[380ms] ease-drawer active:scale-[0.985] hover:bg-spot-ink",
        "starting:translate-y-[130%]",
      )}
    >
      <span className="rule-double-inner flex items-center justify-between gap-3 border-stock/60 px-3.5 py-3">
        <span className="font-display-tight text-[1.375rem]">
          {count} {count === 1 ? "item" : "items"} · {formatPaise(totalPaise)}
        </span>
        <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold">
          {label}
          <ArrowRight className="size-4" aria-hidden />
        </span>
      </span>
    </button>
  );
}

/** `sent`: staff have been told. `coming`: someone answered; shown for a moment, then the guest can call again. */
export type CallState = "idle" | "sending" | "sent" | "coming";

/**
 * One-tap waiter call. Double rule (border + inset outline) marks it as a
 * service control, distinct from the order actions.
 */
export function CallWaiterButton({
  state,
  onCall,
  className,
}: {
  state: CallState;
  onCall: () => void;
  className?: string;
}) {
  const sent = state === "sent" || state === "coming";
  return (
    <button
      type="button"
      onClick={onCall}
      disabled={state !== "idle"}
      className={cn(
        "inline-flex h-12 items-center gap-2 rounded-full border-2 border-key px-4.5 text-[15px] font-bold",
        "outline-1 -outline-offset-[5px] transition-[background-color,color,outline-color,transform] duration-200 ease-out active:scale-[0.97]",
        "shadow-[0_6px_16px_-6px_rgb(26_25_22/0.35)]",
        sent ? "bg-spot text-stock outline-stock/60" : "bg-stock text-key outline-key hover:bg-tone-1",
        "disabled:cursor-default",
        className,
      )}
    >
      {state === "sending" ? (
        <LoaderCircle className="size-[18px] animate-spin" aria-hidden />
      ) : sent ? (
        <Check className="size-[18px]" aria-hidden />
      ) : (
        <BellRing className="size-[18px]" aria-hidden />
      )}
      <span aria-live="polite">{state === "sending" ? "Calling…" : state === "sent" ? "Waiter called" : state === "coming" ? "Waiter is on the way" : "Call waiter"}</span>
    </button>
  );
}
