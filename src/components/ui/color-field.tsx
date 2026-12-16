"use client";

import { useId } from "react";
import { Check } from "lucide-react";
import { contrast, ensureSpot, STOCK } from "@/lib/theme/accent";
import { cn } from "@/lib/cn";

const PRESETS = ["#12664F", "#0F6E7A", "#2C3E91", "#5B2A6E", "#7A1F2B", "#BC4B29", "#6B4226", "#1A1916"];

/** Brand colour picker: presets + any colour, showing what guests will actually see. */
export function ColorField({
  name,
  label,
  value,
  onChange,
  error,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (hex: string) => void;
  error?: string;
}) {
  const id = useId();
  const shown = ensureSpot(value || null);
  const adjusted = value !== "" && shown.toUpperCase() !== value.toUpperCase();
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <input type="hidden" name={name} value={value} />
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((hex) => {
          const on = value.toUpperCase() === hex;
          return (
            <button
              key={hex}
              type="button"
              aria-label={`Use colour ${hex}`}
              aria-pressed={on}
              onClick={() => onChange(hex)}
              className="grid size-10 place-items-center rounded-full border-[1.5px] border-key text-stock transition-transform duration-150 ease-out active:scale-95"
              style={{ background: hex }}
            >
              {on ? <Check className="size-4" aria-hidden /> : null}
            </button>
          );
        })}
        <label htmlFor={id} className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-key px-3.5 text-sm font-semibold hover:bg-tone-1">
          <span className="size-4 rounded-full border border-key" style={{ background: value || shown }} aria-hidden />
          Custom
          <input
            id={id}
            type="color"
            className="sr-only"
            value={(value || shown).toLowerCase()}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
          />
        </label>
      </div>
      <p className={cn("text-[13px]", error ? "font-semibold text-danger" : "text-tone-4")} role={error ? "alert" : undefined}>
        {error ??
          (adjusted
            ? `Darkened to ${shown} so white text stays readable (${contrast(shown, STOCK).toFixed(1)} : 1).`
            : "Used for your menu headings, table number and order button.")}
      </p>
    </fieldset>
  );
}
