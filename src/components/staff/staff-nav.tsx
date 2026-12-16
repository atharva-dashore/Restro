"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export type NavItem = { href: string; label: string };

/** Section tabs for the staff area. Active tab carries a key-ink underline rule. */
export function StaffNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Restaurant sections" className="scrollbar-none -mb-px flex gap-1 overflow-x-auto">
      {items.map((item, i) => {
        const active = i === 0 ? path === item.href : path.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 border-b-2 px-3 py-3 text-[15px] font-semibold transition-colors duration-150",
              active ? "border-key text-key" : "border-transparent text-tone-4 hover:text-key",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
