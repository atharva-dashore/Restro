import { typographic } from "@/lib/text";
import { LabelFrame } from "./label-frame";

/** The guest masthead: restaurant name left (wraps, never shrinks below 38px), table number right in spot ink. */
export function Masthead({ name, locality, table }: { name: string; locality?: string; table: string }) {
  return (
    <header className="pt-safe">
      <LabelFrame className="mx-3.5 mt-3.5" innerClassName="flex items-end justify-between gap-4 px-3.5 py-3">
        <div className="min-w-0">
          <h1 className="font-display-tight text-[2.375rem] text-balance break-words">{typographic(name)}</h1>
          {locality ? <p className="mt-1.5 text-[13px] font-medium text-tone-4">{locality}</p> : null}
        </div>
        <p className="shrink-0 text-right">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.12em]">Table</span>
          <span className="font-display-tight block text-[2.75rem] text-spot">{table}</span>
        </p>
      </LabelFrame>
    </header>
  );
}
