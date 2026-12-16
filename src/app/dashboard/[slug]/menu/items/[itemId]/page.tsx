import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { systemDb } from "@/db/client";
import { ItemForm } from "@/components/staff/item-form";
import { paiseToInput } from "@/lib/money";
import { can } from "@/lib/permissions";
import { deleteItemAction, saveItemAction } from "@/server/actions/menu";
import { getItem, getMenu } from "@/server/services/menu";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "Edit item" };

async function EditItem({ params }: { params: Promise<{ slug: string; itemId: string }> }) {
  const { slug, itemId } = await params;
  if (!z.uuid().safeParse(itemId).success) notFound();
  const { restaurant, role } = await requireStaff(slug);
  const back = `/dashboard/${restaurant.slug}/menu`;
  if (!can(role, "menu.edit")) redirect(back);
  const [item, menu] = await Promise.all([getItem(systemDb, restaurant.id, itemId), getMenu(systemDb, restaurant.id)]);
  if (!item) notFound();
  return (
    <>
      <h1 className="font-display-tight mb-6 text-[2.25rem]">Edit item</h1>
      <ItemForm
        action={saveItemAction.bind(null, slug, item.id)}
        deleteAction={deleteItemAction.bind(null, slug, item.id)}
        categories={menu.map((c) => ({ id: c.id, name: c.name }))}
        cancelHref={`${back}#item-${item.id}`}
        initial={{
          categoryId: item.categoryId,
          name: item.name,
          description: item.description ?? "",
          diet: item.diet ?? "veg",
          isAvailable: item.isAvailable,
          price: item.variants.length ? "" : paiseToInput(item.priceMinor),
          variants: item.variants.map((v) => ({ id: v.id, name: v.name, price: paiseToInput(v.priceMinor) })),
        }}
      />
    </>
  );
}

export default function Page({ params }: PageProps<"/dashboard/[slug]/menu/items/[itemId]">) {
  return (
    <Suspense fallback={<p className="text-tone-4">Loading…</p>}>
      <EditItem params={params} />
    </Suspense>
  );
}
