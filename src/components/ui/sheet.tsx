"use client";

import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Bottom sheet (order review, item details). Radix Dialog gives focus trap,
 * Escape and scroll lock; the top edge is the world's double rule. No portal: it must stay
 * inside the TenantScope, or it loses the restaurant's colour.
 */
export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;
export const SheetClose = Dialog.Close;

export function SheetContent({
  title,
  description,
  children,
  footer,
  className,
  animateIn = true,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  /** false when restoring an already-open sheet (e.g. after reload): no entrance motion. */
  animateIn?: boolean;
}) {
  const still = animateIn ? undefined : { animation: "none" };
  return (
    <>
      <Dialog.Overlay style={still} className="fixed inset-0 z-40 bg-key/45 data-[state=closed]:animate-scrim-out data-[state=open]:animate-scrim-in" />
      <Dialog.Content
        style={still}
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88dvh] w-full max-w-lg flex-col bg-stock text-key",
          "border-t-2 border-key shadow-[0_-12px_32px_-12px_rgb(26_25_22/0.35)]",
          "data-[state=closed]:animate-sheet-out data-[state=open]:animate-sheet-in",
          className,
        )}
      >
        <div className="mt-[3px] border-t border-key" aria-hidden />
        <div className="flex items-start justify-between gap-4 px-4 pt-4 pb-3">
          <div>
            <Dialog.Title className="font-display-tight text-[1.75rem]">{title}</Dialog.Title>
            {description ? (
              <Dialog.Description className="mt-1 text-sm text-tone-4">{description}</Dialog.Description>
            ) : (
              <Dialog.Description className="sr-only">{title}</Dialog.Description>
            )}
          </div>
          <Dialog.Close
            aria-label="Close"
            className="grid size-11 shrink-0 place-items-center rounded-full border-[1.5px] border-key transition-transform duration-150 ease-out active:scale-95 hover:bg-tone-1"
          >
            <X className="size-5" aria-hidden />
          </Dialog.Close>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">{children}</div>
        {footer ? <div className="px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]">{footer}</div> : null}
      </Dialog.Content>
    </>
  );
}
