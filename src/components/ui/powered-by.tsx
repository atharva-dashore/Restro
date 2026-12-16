import { cn } from "@/lib/cn";

/** The only place Restro's own name appears on a guest screen: the printer's imprint. */
export function PoweredBy({ className }: { className?: string }) {
  return <p className={cn("text-center text-[11px] leading-none text-tone-4", className)}>Powered by Restro</p>;
}
