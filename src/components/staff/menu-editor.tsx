"use client";

import { useOptimistic, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DietMark } from "@/components/ui/diet-mark";
import { cn } from "@/lib/cn";
import { formatPaise } from "@/lib/money";
import { can } from "@/lib/permissions";
import * as act from "@/server/actions/menu";
import type { MenuCategory } from "@/server/services/menu";
import { AddCategoryForm, CategoryName } from "./category-forms";
import { ConfirmDelete, RowAction, SwitchAction } from "./controls";
import { useSection, useStaff } from "./staff-live";
import { TabSkeleton } from "./tab-skeleton";

type Tap = { kind: "show"; id: string; on: boolean } | { kind: "category" | "item"; id: string; by: -1 | 1 };

function moved<T extends { id: string }>(list: T[], id: string, by: -1 | 1): T[] {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0 || !list[i + by]) return list;
  const next = [...list];
  [next[i], next[i + by]] = [next[i + by], next[i]];
  return next;
}
/** The menu as it will look once the tap is saved. */
function afterTap(menu: MenuCategory[], t: Tap): MenuCategory[] {
  if (t.kind === "show") return menu.map((c) => (c.id === t.id ? { ...c, isActive: t.on } : c));
  if (t.kind === "category") return moved(menu, t.id, t.by);
  return menu.map((c) => ({ ...c, items: moved(c.items, t.id, t.by) }));
}

/** The Menu tab. Reads the dashboard's live copy of the menu, so it opens without asking the server. */
export function MenuEditor() {
  const { slug, role, base: home } = useStaff();
  const [categories, tap] = useOptimistic(useSection("menu"), afterTap);
  const [problem, setProblem] = useState<string | null>(null);
  const edit = can(role, "menu.edit");
  const base = `${home}/menu`;
  const itemCount = categories.reduce((n, c) => n + c.items.length, 0);

  /** Shows the result at once; if saving fails, the screen goes back and says so. */
  const run = (shown: Tap | null, save: () => Promise<void>) => async () => {
    if (shown) tap(shown);
    try {
      await save();
      setProblem(null);
    } catch {
      setProblem("That didn’t save. Check the connection and try again.");
    }
  };

  return (
    <>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display-tight text-[2.25rem]">Menu</h1>
          <p className="mt-1 text-tone-4">
            {categories.length ? `${itemCount} items in ${categories.length} categories.` : "Start with a category, like Starters or Beverages."}
            {edit ? "" : " You can view the menu; owners and managers can change it."}
          </p>
        </div>
        {edit && categories.length ? (
          <Link href={`${base}/items/new`} className={buttonVariants({ variant: "spot" })}>
            <Plus aria-hidden />
            Add item
          </Link>
        ) : null}
      </header>
      {problem ? (
        <p role="alert" className="mb-6 border-[1.5px] border-danger px-4 py-3 font-semibold text-danger">
          {problem}
        </p>
      ) : null}

      <div className="grid gap-8">
        {categories.map((c, ci) => (
          <section key={c.id} aria-label={c.name} className={cn(!c.isActive && "opacity-70")}>
            <div className="flex flex-wrap items-center justify-between gap-2 bg-spot px-3 py-1.5 text-stock">
              <CategoryName name={c.name} canEdit={edit} action={act.renameCategoryAction.bind(null, slug, c.id)} />
              <div className="flex items-center gap-0.5 [&_button]:text-stock [&_button:hover]:bg-spot-ink">
                <span className="mr-2 text-[13px]">
                  {c.items.length} {c.items.length === 1 ? "item" : "items"}
                  {c.isActive ? "" : " · hidden from guests"}
                </span>
                {edit ? (
                  <>
                    <RowAction action={run({ kind: "show", id: c.id, on: !c.isActive }, () => act.setCategoryVisibleAction(slug, c.id, !c.isActive))} label={c.isActive ? `Hide ${c.name} from guests` : `Show ${c.name} to guests`}>
                      {c.isActive ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
                    </RowAction>
                    {ci > 0 ? (
                      <RowAction action={run({ kind: "category", id: c.id, by: -1 }, () => act.moveCategoryAction(slug, c.id, "up"))} label={`Move ${c.name} up`}>
                        <ArrowUp aria-hidden />
                      </RowAction>
                    ) : null}
                    {ci < categories.length - 1 ? (
                      <RowAction action={run({ kind: "category", id: c.id, by: 1 }, () => act.moveCategoryAction(slug, c.id, "down"))} label={`Move ${c.name} down`}>
                        <ArrowDown aria-hidden />
                      </RowAction>
                    ) : null}
                    <span className="rounded-full bg-stock [&_button]:text-danger!">
                      <ConfirmDelete
                        action={run(null, () => act.deleteCategoryAction(slug, c.id))}
                        what={c.name}
                        detail={c.items.length ? `Delete ${c.name} and its ${c.items.length} items?` : undefined}
                      />
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            {c.items.length === 0 ? (
              <p className="border-b border-tone-2 py-4 text-tone-4">
                No items yet.{" "}
                {edit ? (
                  <Link href={`${base}/items/new?category=${c.id}`} className="font-semibold text-key underline">
                    Add one
                  </Link>
                ) : null}
              </p>
            ) : (
              <ul>
                {c.items.map((item, ii) => (
                  <li key={item.id} id={`item-${item.id}`} className="grid scroll-mt-24 grid-cols-[14px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b border-tone-2 py-2.5 target:bg-spot-wash">
                    {item.diet ? <DietMark diet={item.diet} /> : <span aria-hidden />}
                    <div className="min-w-0">
                      <p className="font-semibold leading-tight">{item.name}</p>
                      <p className="text-sm text-tone-4">
                        {item.variants.length
                          ? item.variants.map((v) => `${v.name} ${formatPaise(v.priceMinor)}`).join(" · ")
                          : formatPaise(item.priceMinor)}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {edit ? (
                        <>
                          <SwitchAction
                            action={run(null, () => act.setItemAvailableAction(slug, item.id, !item.isAvailable))}
                            checked={item.isAvailable}
                            label={`${item.name} available`}
                          />
                          {ii > 0 ? (
                            <RowAction action={run({ kind: "item", id: item.id, by: -1 }, () => act.moveItemAction(slug, item.id, "up"))} label={`Move ${item.name} up`}>
                              <ArrowUp aria-hidden />
                            </RowAction>
                          ) : (
                            <span className="size-10" aria-hidden />
                          )}
                          {ii < c.items.length - 1 ? (
                            <RowAction action={run({ kind: "item", id: item.id, by: 1 }, () => act.moveItemAction(slug, item.id, "down"))} label={`Move ${item.name} down`}>
                              <ArrowDown aria-hidden />
                            </RowAction>
                          ) : (
                            <span className="size-10" aria-hidden />
                          )}
                          <Link
                            href={`${base}/items/${item.id}`}
                            aria-label={`Edit ${item.name}`}
                            title="Edit"
                            className="grid size-10 place-items-center rounded-full hover:bg-tone-1 active:scale-95 [&_svg]:size-[18px]"
                          >
                            <Pencil aria-hidden />
                          </Link>
                        </>
                      ) : (
                        <span className="text-sm font-semibold text-tone-4">{item.isAvailable ? "On menu" : "Sold out"}</span>
                      )}
                    </div>
                  </li>
                ))}
                {edit ? (
                  <li className="py-2">
                    <Link href={`${base}/items/new?category=${c.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold underline">
                      <Plus className="size-4" aria-hidden />
                      Add to {c.name}
                    </Link>
                  </li>
                ) : null}
              </ul>
            )}
          </section>
        ))}

        {edit ? (
          <div className="border-t-2 border-key pt-5">
            <AddCategoryForm action={act.createCategoryAction.bind(null, slug)} first={categories.length === 0} />
          </div>
        ) : null}
      </div>
    </>
  );
}

export const MenuSkeleton = () => <TabSkeleton title="Menu" rows={4} bands={2} />;
