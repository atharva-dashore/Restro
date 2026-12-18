"use server";

import { redirect } from "next/navigation";
import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { systemDb } from "@/db/client";
import { categorySchema, itemSchema, MAX_CATEGORIES, MAX_ITEMS } from "@/lib/validation/menu";
import { fieldErrors, type FormState } from "@/lib/validation/restaurant";
import * as menu from "@/server/services/menu";
import { authorize } from "@/server/session";
import { sectionChanged } from "@/server/live/sections";
import { menuTag } from "@/server/tags";
import { formValues } from "./form-values";

/**
 * Menu Server Actions. Each one: re-authorizes (membership + "menu.edit"),
 * validates, runs the tenant-scoped service, then refreshes the editor and
 * invalidates the guest menu cache. Ids from the client only act inside RLS.
 */
const DENIED: FormState = { message: "Only owners and managers can edit the menu." };
const uuid = z.uuid();

async function staffFor(slug: string) {
  const ctx = await authorize(slug, "menu.edit");
  return ctx ? { ctx, actor: { restaurantId: ctx.restaurant.id, userId: ctx.user.id } } : null;
}

async function done(restaurantId: string) {
  updateTag(menuTag(restaurantId)); // guest menu and setup checklist
  await sectionChanged("menu", restaurantId); // every open dashboard
  refresh();
}

export async function createCategoryAction(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const s = await staffFor(slug);
  if (!s) return DENIED;
  const parsed = categorySchema.safeParse(formValues(fd));
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(fd) };
  if (!(await menu.createCategory(systemDb, s.actor, parsed.data.name))) return { message: `A menu can have up to ${MAX_CATEGORIES} categories.`, values: formValues(fd) };
  await done(s.actor.restaurantId);
  return { ok: true };
}

export async function renameCategoryAction(slug: string, id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const s = await staffFor(slug);
  if (!s || !uuid.safeParse(id).success) return DENIED;
  const parsed = categorySchema.safeParse(formValues(fd));
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(fd) };
  await menu.updateCategory(systemDb, s.actor, id, { name: parsed.data.name });
  await done(s.actor.restaurantId);
  return { ok: true };
}

export async function setCategoryVisibleAction(slug: string, id: string, isActive: boolean) {
  const s = await staffFor(slug);
  if (!s || !uuid.safeParse(id).success) return;
  await menu.updateCategory(systemDb, s.actor, id, { isActive: isActive === true });
  await done(s.actor.restaurantId);
}

export async function moveCategoryAction(slug: string, id: string, direction: "up" | "down") {
  const s = await staffFor(slug);
  if (!s || !uuid.safeParse(id).success) return;
  await menu.moveCategory(systemDb, s.actor, id, direction === "up" ? "up" : "down");
  await done(s.actor.restaurantId);
}

export async function deleteCategoryAction(slug: string, id: string) {
  const s = await staffFor(slug);
  if (!s || !uuid.safeParse(id).success) return;
  await menu.deleteCategory(systemDb, s.actor, id);
  await done(s.actor.restaurantId);
}

export async function setItemAvailableAction(slug: string, id: string, isAvailable: boolean) {
  const s = await staffFor(slug);
  if (!s || !uuid.safeParse(id).success) return;
  await menu.setItemAvailability(systemDb, s.actor, id, isAvailable === true);
  await done(s.actor.restaurantId);
}

export async function moveItemAction(slug: string, id: string, direction: "up" | "down") {
  const s = await staffFor(slug);
  if (!s || !uuid.safeParse(id).success) return;
  await menu.moveItem(systemDb, s.actor, id, direction === "up" ? "up" : "down");
  await done(s.actor.restaurantId);
}

export async function deleteItemAction(slug: string, id: string) {
  const s = await staffFor(slug);
  if (!s || !uuid.safeParse(id).success) return;
  await menu.deleteItem(systemDb, s.actor, id);
  await done(s.actor.restaurantId);
  redirect(`/dashboard/${slug}/menu`);
}

/** Reads the item form: repeated variant rows arrive as parallel arrays. */
function readItemForm(fd: FormData) {
  const all = (k: string) => fd.getAll(k).map(String);
  const names = all("variantName");
  const prices = all("variantPrice");
  const ids = all("variantId");
  return {
    categoryId: String(fd.get("categoryId") ?? ""),
    name: String(fd.get("name") ?? ""),
    description: String(fd.get("description") ?? ""),
    diet: String(fd.get("diet") ?? ""),
    isAvailable: fd.get("isAvailable") === "on",
    hasVariants: fd.get("hasVariants") === "on",
    price: String(fd.get("price") ?? ""),
    variants: names
      .map((name, i) => ({ id: ids[i] || undefined, name, priceMinor: prices[i] ?? "" }))
      .filter((v) => v.name.trim() || v.priceMinor.trim()),
  };
}

export async function saveItemAction(slug: string, itemId: string | null, _prev: FormState, fd: FormData): Promise<FormState> {
  const s = await staffFor(slug);
  if (!s) return DENIED;
  if (itemId && !uuid.safeParse(itemId).success) return DENIED;
  const raw = readItemForm(fd);
  const parsed = itemSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(fd) };

  const seen = fd.get("seen");
  let saved: Awaited<ReturnType<typeof menu.saveItem>>;
  try {
    saved = await menu.saveItem(systemDb, s.actor, parsed.data, itemId ?? undefined, typeof seen === "string" && seen ? seen : undefined);
  } catch {
    // Composite FK: the category isn't this restaurant's (stale page or tampering).
    return { message: "That category no longer exists. Reload the page and try again.", values: formValues(fd) };
  }
  if (typeof saved === "object" && saved) {
    return {
      message: "Someone else changed this dish while you were editing. Save again to replace their version with yours.",
      values: { ...formValues(fd), seen: saved.changedTo }, // a second save goes through
    };
  }
  const id = saved;
  if (id === menu.MENU_FULL) return { message: `A menu can have up to ${MAX_ITEMS} items.`, values: formValues(fd) };
  if (!id) return { message: "This item no longer exists.", values: formValues(fd) };
  await done(s.actor.restaurantId);
  redirect(`/dashboard/${slug}/menu#item-${id}`);
}
