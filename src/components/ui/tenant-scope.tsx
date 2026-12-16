import { spotVars } from "@/lib/theme/accent";
import { cn } from "@/lib/cn";

/** Applies a restaurant's accent as the spot ink for everything inside. Server-safe. */
export function TenantScope({
  accent,
  className,
  children,
}: {
  accent?: string | null;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div style={spotVars(accent) as React.CSSProperties} className={cn("contents", className)}>
      {children}
    </div>
  );
}
