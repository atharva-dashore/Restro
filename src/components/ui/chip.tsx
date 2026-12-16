import { cn } from "@/lib/cn";

/**
 * Horizontal, snap-scrolling rail for category chips. The trailing edge fades
 * out, so a cut-off chip always signals "more this way" whatever the names' widths;
 * the wide end padding lets the last chip scroll clear of the fade.
 */
export function ChipRail({ className, ...props }: React.ComponentProps<"nav">) {
  return (
    <nav
      className={cn(
        "scrollbar-none flex snap-x gap-1.5 overflow-x-auto overscroll-x-contain py-1 pr-12 pl-3.5 [scroll-padding-inline:0.875rem]",
        "mask-r-from-[calc(100%-2.5rem)]",
        className,
      )}
      {...props}
    />
  );
}

/** Pill chip outlined in key ink; selected prints solid key. */
export function Chip({
  selected,
  className,
  ...props
}: React.ComponentProps<"button"> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "h-9 shrink-0 snap-start rounded-full border-[1.5px] border-key px-3.5 text-[15px] font-semibold",
        "transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97]",
        selected ? "bg-key text-stock" : "bg-stock text-key hover:bg-tone-1",
        className,
      )}
      {...props}
    />
  );
}
