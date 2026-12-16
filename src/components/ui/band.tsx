import { cn } from "@/lib/cn";

/** Full-width spot band that opens a menu category. */
export function Band({
  title,
  meta,
  className,
  id,
  titleId,
}: {
  title: string;
  meta?: React.ReactNode;
  className?: string;
  id?: string;
  titleId?: string;
}) {
  return (
    <div id={id} className={cn("flex scroll-mt-20 items-baseline justify-between gap-3 bg-spot px-3 pt-2 pb-1.5 text-stock", className)}>
      <h2 id={titleId} className="font-display-tight text-2xl tracking-[0.01em]">{title}</h2>
      {meta ? <span className="text-[13px] text-stock/90">{meta}</span> : null}
    </div>
  );
}
