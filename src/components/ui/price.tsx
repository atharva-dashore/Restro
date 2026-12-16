import { formatPaise } from "@/lib/money";
import { cn } from "@/lib/cn";

/** Rupee figure from paise. Tabular numerals come from the body. */
export function Price({ paise, from, className }: { paise: number; from?: boolean; className?: string }) {
  return (
    <span className={cn("font-bold whitespace-nowrap", className)}>
      {from ? <span className="sr-only">from </span> : null}
      {formatPaise(paise)}
    </span>
  );
}
