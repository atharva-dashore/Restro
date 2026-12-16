"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";

export const MAX_QTY = 50; // matches the order_items quantity check

/**
 * "Add" until the item is in the order, then the gold stepper. Gold is
 * reserved for "in your order", so the switch is the confirmation.
 * Both states share one footprint, so the row never reflows.
 */
export function QtyStepper({
  value,
  onChange,
  itemName,
  className,
}: {
  value: number;
  onChange: (next: number) => void;
  itemName: string;
  className?: string;
}) {
  // Fade stock → gold only when this stepper replaces "Add", not when it mounts already filled.
  const [prev, setPrev] = useState(value);
  const [fresh, setFresh] = useState(false);
  if (value !== prev) {
    setFresh(prev <= 0 && value > 0);
    setPrev(value);
  }

  const base = "inline-flex h-10 w-[6.5rem] items-center rounded-full border-[1.5px] border-key font-bold";

  if (value <= 0) {
    return (
      <button
        type="button"
        onClick={() => onChange(1)}
        aria-label={`Add ${itemName}`}
        className={cn(
          base,
          "justify-center bg-stock text-[15px] transition-[background-color,transform] duration-150 ease-out hover:bg-tone-1 active:scale-[0.97]",
          className,
        )}
      >
        Add
      </button>
    );
  }

  const step = "grid h-full w-9 place-items-center rounded-full transition-transform duration-150 ease-out active:scale-90 disabled:opacity-40 [&_svg]:size-4";
  return (
    <div
      role="group"
      aria-label={`${itemName} quantity`}
      className={cn(
        base,
        "justify-between bg-gold px-0.5 text-on-gold outline-1 -outline-offset-4 outline-(--gold-rule) transition-colors duration-200",
        fresh && "starting:bg-stock",
        className,
      )}
    >
      <button type="button" className={step} onClick={() => onChange(value - 1)} aria-label={`Remove one ${itemName}`}>
        <Minus strokeWidth={2.5} />
      </button>
      <span
        key={value}
        aria-live="polite"
        className="min-w-5 text-center text-base transition-[transform,opacity] duration-200 ease-out starting:translate-y-1 starting:opacity-0"
      >
        {value}
      </span>
      <button
        type="button"
        className={step}
        onClick={() => onChange(Math.min(MAX_QTY, value + 1))}
        disabled={value >= MAX_QTY}
        aria-label={`Add one more ${itemName}`}
      >
        <Plus strokeWidth={2.5} />
      </button>
    </div>
  );
}
