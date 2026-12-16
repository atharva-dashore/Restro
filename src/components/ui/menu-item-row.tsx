"use client";

import { DietMark, type Diet } from "./diet-mark";
import { Price } from "./price";
import { QtyStepper } from "./qty-stepper";
import { VariantPicker, type VariantOption } from "./variant-picker";

export type MenuItemView = {
  id: string;
  name: string;
  description?: string | null;
  diet: Diet | null;
  /** Base price when the item has no variants. */
  pricePaise: number;
  variants: VariantOption[];
  available?: boolean;
};

/**
 * One menu row: diet mark · name, description, size choice · price + Add/stepper.
 * Stateless: the order state (selected variant, quantity) belongs to the caller.
 */
export function MenuItemRow({
  item,
  variantId,
  onVariantChange,
  quantity,
  onQuantityChange,
}: {
  item: MenuItemView;
  variantId?: string;
  onVariantChange?: (id: string) => void;
  quantity: number;
  onQuantityChange: (next: number) => void;
}) {
  const hasVariants = item.variants.length > 0;
  const selected = item.variants.find((v) => v.id === variantId);
  const shownPrice = selected?.pricePaise ?? (hasVariants ? Math.min(...item.variants.map((v) => v.pricePaise)) : item.pricePaise);
  const available = item.available ?? true;
  const label = selected ? `${item.name} (${selected.name})` : item.name;

  return (
    <li className="grid grid-cols-[14px_1fr_auto] items-start gap-x-2.5 border-b border-tone-2 pt-3 pb-3">
      {item.diet ? <DietMark diet={item.diet} className="mt-[5px]" /> : <span aria-hidden />}
      <div className="min-w-0">
        <p className="text-[17px] leading-tight font-semibold text-pretty">{item.name}</p>
        {item.description ? <p className="mt-0.5 text-sm leading-snug text-tone-4 text-pretty">{item.description}</p> : null}
        {hasVariants && onVariantChange ? (
          <VariantPicker
            className="mt-2"
            label={`${item.name} size`}
            options={item.variants}
            value={variantId ?? ""}
            onValueChange={onVariantChange}
          />
        ) : null}
      </div>
      <div className="flex flex-col items-end gap-2">
        <p className="text-right text-[17px] leading-tight">
          <Price paise={shownPrice} from={hasVariants && !selected} />
          {hasVariants && !selected ? <span className="block text-xs font-medium text-tone-4">from</span> : null}
        </p>
        {available ? (
          <QtyStepper itemName={label} value={quantity} onChange={onQuantityChange} />
        ) : (
          <span className="inline-flex h-10 items-center text-sm font-semibold text-tone-4">Sold out</span>
        )}
      </div>
    </li>
  );
}
