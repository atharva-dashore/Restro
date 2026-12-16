import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus } from "lucide-react";
import { systemDb } from "@/db/client";
import { buttonVariants } from "@/components/ui/button";
import { DietMark } from "@/components/ui/diet-mark";
import { AddCategoryForm, CategoryName } from "@/components/staff/category-forms";
import { ConfirmDelete, RowAction, SwitchAction } from "@/components/staff/controls";
import { formatPaise } from "@/lib/money";
import { can } from "@/lib/permissions";
import * as act from "@/server/actions/menu";
import { getMenu } from "@/server/services/menu";
import { requireStaff } from "@/server/session";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Menu" };

async function MenuEditor({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { restaurant, role } = await requireStaff(slug);
  const edit = can(role, "menu.edit");
  const categories = await getMenu(systemDb, restaurant.id);
  const base = `/dashboard/${restaurant.slug}/menu`;
  const itemCount = categories.reduce((n, c) => n + c.items.length, 0);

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
                    <RowAction action={act.setCategoryVisibleAction.bind(null, slug, c.id, !c.isActive)} label={c.isActive ? `Hide ${c.name} from guests` : `Show ${c.name} to guests`}>
                      {c.isActive ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
                    </RowAction>
                    {ci > 0 ? (
                      <RowAction action={act.moveCategoryAction.bind(null, slug, c.id, "up")} label={`Move ${c.name} up`}>
                        <ArrowUp aria-hidden />
                      </RowAction>
                    ) : null}
                    {ci < categories.length - 1 ? (
                      <RowAction action={act.moveCategoryAction.bind(null, slug, c.id, "down")} label={`Move ${c.name} down`}>
                        <ArrowDown aria-hidden />
                      </RowAction>
                    ) : null}
                    <span className="rounded-full bg-stock [&_button]:text-danger!">
                      <ConfirmDelete
                        action={act.deleteCategoryAction.bind(null, slug, c.id)}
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
                            action={act.setItemAvailableAction.bind(null, slug, item.id, !item.isAvailable)}
                            checked={item.isAvailable}
                            label={`${item.name} available`}
                          />
                          {ii > 0 ? (
                            <RowAction action={act.moveItemAction.bind(null, slug, item.id, "up")} label={`Move ${item.name} up`}>
                              <ArrowUp aria-hidden />
                            </RowAction>
                          ) : (
                            <span className="size-10" aria-hidden />
                          )}
                          {ii < c.items.length - 1 ? (
                            <RowAction action={act.moveItemAction.bind(null, slug, item.id, "down")} label={`Move ${item.name} down`}>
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

export default function Page({ params }: PageProps<"/dashboard/[slug]/menu">) {
  return (
    <Suspense fallback={<p className="text-tone-4">Loading menu…</p>}>
      <MenuEditor params={params} />
    </Suspense>
  );
}
