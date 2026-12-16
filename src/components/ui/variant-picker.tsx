"use client";

import { RadioGroup } from "radix-ui";
import { formatPaise } from "@/lib/money";
import { cn } from "@/lib/cn";

export type VariantOption = { id: string; name: string; pricePaise: number };

/** Size/portion choice (Large / Small, Half / Full) as a real radio group. */
export function VariantPicker({
  options,
  value,
  onValueChange,
  label,
  className,
}: {
  options: VariantOption[];
  value: string;
  onValueChange: (id: string) => void;
  label: string;
  className?: string;
}) {
  return (
    <RadioGroup.Root
      aria-label={label}
      value={value}
      onValueChange={onValueChange}
      orientation="horizontal"
      className={cn("flex flex-wrap gap-1.5", className)}
    >
      {options.map((o) => (
        <RadioGroup.Item
          key={o.id}
          value={o.id}
          className={cn(
            "h-8 rounded-[4px] border border-tone-3 px-2.5 text-[13px] font-semibold text-tone-4",
            "transition-[border-color,color,box-shadow] duration-150 ease-out active:scale-[0.97]",
            "data-[state=checked]:border-key data-[state=checked]:text-key data-[state=checked]:shadow-[inset_0_0_0_1px_var(--key)]",
          )}
        >
          {o.name} {formatPaise(o.pricePaise)}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
