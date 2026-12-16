import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { systemDb } from "@/db/client";
import { ItemForm } from "@/components/staff/item-form";
import { can } from "@/lib/permissions";
import { saveItemAction } from "@/server/actions/menu";
import { getMenu } from "@/server/services/menu";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "Add item" };

async function NewItem({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ category?: string }> }) {
  const [{ slug }, { category }] = await Promise.all([params, searchParams]);
  const { restaurant, role } = await requireStaff(slug);
  const back = `/dashboard/${restaurant.slug}/menu`;
  if (!can(role, "menu.edit")) redirect(back);
  const cats = (await getMenu(systemDb, restaurant.id)).map((c) => ({ id: c.id, name: c.name }));
  if (!cats.length) redirect(back);
  const categoryId = cats.some((c) => c.id === category) ? category! : cats[0].id;
  return (
    <>
      <h1 className="font-display-tight mb-6 text-[2.25rem]">Add item</h1>
      <ItemForm
        action={saveItemAction.bind(null, slug, null)}
        categories={cats}
        cancelHref={back}
        initial={{ categoryId, name: "", description: "", diet: "veg", isAvailable: true, price: "", variants: [] }}
      />
    </>
  );
}

export default function Page({ params, searchParams }: PageProps<"/dashboard/[slug]/menu/items/new">) {
  return (
    <Suspense fallback={<p className="text-tone-4">Loading…</p>}>
      <NewItem params={params} searchParams={searchParams as Promise<{ category?: string }>} />
    </Suspense>
  );
}
