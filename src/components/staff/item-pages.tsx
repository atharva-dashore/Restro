"use client";

import { useOptimistic, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { itemFingerprint } from "@/lib/fingerprint";
import { paiseToInput } from "@/lib/money";
import { can } from "@/lib/permissions";
import { deleteItemAction, saveItemAction } from "@/server/actions/menu";
import type { MenuCategory, MenuItem } from "@/server/services/menu";
import { ItemForm } from "./item-form";
import { useSection, useStaff } from "./staff-live";

const Title = ({ children }: { children: string }) => <h1 className="font-display-tight mb-6 text-[2.25rem]">{children}</h1>;
const names = (menu: MenuCategory[]) => menu.map((c) => ({ id: c.id, name: c.name }));

function BackToMenu({ why }: { why: string }) {
  const { base } = useStaff();
  return (
    <p className="text-tone-4">
      {why}{" "}
      <Link href={`${base}/menu`} className="font-semibold text-key underline">
        Back to the menu
      </Link>
    </p>
  );
}

export function NewItem() {
  const { slug, role, base } = useStaff();
  const menu = useSection("menu");
  const asked = useSearchParams().get("category");
  const { bfcacheId } = useRouter(); // a new visit starts with an empty form; the back button keeps what was typed
  if (!can(role, "menu.edit")) return <BackToMenu why="Only owners and managers can change the menu." />;
  if (!menu.length) return <BackToMenu why="Add a category first." />;
  return (
    <>
      <Title>Add item</Title>
      <ItemForm
        key={bfcacheId}
        action={saveItemAction.bind(null, slug, null)}
        categories={names(menu)}
        cancelHref={`${base}/menu`}
        initial={{ categoryId: menu.find((c) => c.id === asked)?.id ?? menu[0].id, name: "", description: "", diet: "veg", isAvailable: true, price: "", variants: [] }}
      />
    </>
  );
}

export function EditItem() {
  const { role } = useStaff();
  const menu = useSection("menu");
  const { itemId } = useParams<{ itemId: string }>();
  const { bfcacheId } = useRouter();
  const [reloads, setReloads] = useState(0);
  const item = menu.flatMap((c) => c.items).find((i) => i.id === itemId);
  if (!can(role, "menu.edit")) return <BackToMenu why="Only owners and managers can change the menu." />;
  return (
    <>
      <Title>Edit item</Title>
      <Editing key={`${bfcacheId}.${itemId}.${reloads}`} now={item} menu={menu} startOver={() => setReloads((n) => n + 1)} />
    </>
  );
}

/** Keeps what is being typed, whatever arrives meanwhile; says so when someone else changed the same dish. */
function Editing({ now, menu, startOver }: { now: MenuItem | undefined; menu: MenuCategory[]; startOver: () => void }) {
  const { slug, base } = useStaff();
  const [item] = useState(now);
  const [deleting, setDeleting] = useOptimistic(false);
  if (!item) return <BackToMenu why="This dish isn’t on the menu any more." />;
  const seen = itemFingerprint(item);
  const changed = now !== undefined && itemFingerprint(now) !== seen;
  return (
    <ItemForm
      action={saveItemAction.bind(null, slug, item.id)}
      deleteAction={async () => {
        setDeleting(true);
        await deleteItemAction(slug, item.id);
      }}
      categories={names(menu)}
      cancelHref={`${base}/menu#item-${item.id}`}
      seen={seen}
      warning={
        deleting ? null : !now ? (
          <BackToMenu why="Someone just deleted this dish, so it can’t be saved." />
        ) : changed ? (
          <>
            Someone else just changed this dish.{" "}
            <button type="button" onClick={startOver} className="font-semibold text-key underline">
              Show their version
            </button>{" "}
            (what you typed here will be lost).
          </>
        ) : null
      }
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
  );
}

export function ItemSkeleton({ title }: { title: string }) {
  return (
    <div data-skeleton role="status" aria-label="Opening the form">
      <Title>{title}</Title>
      <div aria-hidden className="grid max-w-2xl gap-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-14 bg-tone-1" />
        ))}
      </div>
    </div>
  );
}
