"use client";

import { formatPaise } from "@/lib/money";
import { QtyStepper } from "./qty-stepper";

/** One editable line in the order review: name · size, stepper (0 removes), line total. */
export function OrderLine({
  name,
  variant,
  unitPaise,
  quantity,
  onQuantityChange,
}: {
  name: string;
  variant?: string;
  unitPaise: number;
  quantity: number;
  onQuantityChange: (next: number) => void;
}) {
  const label = variant ? `${name} (${variant})` : name;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto_4.25rem] items-center gap-x-3 border-b border-tone-2 py-3">
      <span className="min-w-0">
        <span className="block font-semibold leading-tight text-pretty">{name}</span>
        <span className="block text-sm text-tone-4">
          {variant ? `${variant} · ` : null}
          {formatPaise(unitPaise)} each
        </span>
      </span>
      <QtyStepper itemName={label} value={quantity} onChange={onQuantityChange} />
      <span className="text-right font-bold">{formatPaise(unitPaise * quantity)}</span>
    </li>
  );
}
