import { cn } from "@/lib/cn";

/**
 * The double-rule label frame (2px outer, 1px inner). `tone="spot"` prints it
 * in reverse on the spot ink, as the cart bar does.
 */
export function LabelFrame({
  tone = "key",
  className,
  innerClassName,
  children,
  ...props
}: React.ComponentProps<"div"> & { tone?: "key" | "spot"; innerClassName?: string }) {
  return (
    <div
      className={cn(
        "rule-double",
        tone === "key" ? "border-key text-key" : "border-key bg-spot text-stock",
        className,
      )}
      {...props}
    >
      <div className={cn("rule-double-inner", tone === "key" ? "border-key" : "border-stock/60", innerClassName)}>
        {children}
      </div>
    </div>
  );
}
