"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { LiveTabCount, type LiveTabName } from "./shell-board";

/** `live`: a service tab that shows how many are waiting. `after`: a rule after it, between service and setup. */
export type NavItem = { href: string; label: string; live?: LiveTabName; after?: boolean };

/** Section tabs for the staff area. The current tab carries a spot underline. */
export function StaffNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Restaurant sections" className="scrollbar-none -mb-0.5 flex items-stretch gap-0.5 overflow-x-auto overscroll-x-contain max-lg:pr-10 max-lg:[mask-image:linear-gradient(to_right,#000_calc(100%-40px),transparent)]">
      {items.map((item, i) => {
        const active = i === 0 ? path === item.href : path.startsWith(item.href);
        return (
          <span key={item.href} className="flex shrink-0 items-stretch">
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex items-center gap-2 border-b-[3px] px-3 pt-3.5 pb-3 text-[15px] font-semibold transition-colors duration-150",
                active ? "border-spot text-key" : "border-transparent text-tone-4 hover:text-key",
              )}
            >
              {item.label}
              {item.live ? <LiveTabCount tab={item.live} /> : null}
            </Link>
            {item.after ? <span aria-hidden className="mx-2 my-3 w-[1.5px] bg-tone-2" /> : null}
          </span>
        );
      })}
    </nav>
  );
}
