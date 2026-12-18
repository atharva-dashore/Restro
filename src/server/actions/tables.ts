"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { systemDb } from "@/db/client";
import { fieldErrors, type FormState } from "@/lib/validation/restaurant";
import { addTablesSchema, MAX_TABLES, tableSchema } from "@/lib/validation/tables";
import * as tables from "@/server/services/tables";
import { authorize } from "@/server/session";
import { announceReload } from "@/server/live/hub";
import { sectionChanged } from "@/server/live/sections";
import { tablesTag } from "@/server/tags";
import { formValues } from "./form-values";

const DENIED: FormState = { message: "Only owners and managers can change tables." };
const uuid = z.uuid();

async function staffFor(slug: string) {
  const ctx = await authorize(slug, "tables.edit");
  return ctx ? { restaurantId: ctx.restaurant.id, userId: ctx.user.id } : null;
}
async function done(restaurantId: string) {
  updateTag(tablesTag(restaurantId)); // guest QR resolution reads this
  await announceReload(restaurantId); // table names and order on the live board
  await sectionChanged("tables", restaurantId);
  refresh();
}

export async function addTablesAction(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const a = await staffFor(slug);
  if (!a) return DENIED;
  const values = formValues(fd);
  const parsed = addTablesSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const r = await tables.addTables(systemDb, a, parsed.data.prefix, parsed.data.count);
  if (!r.ok) return { message: `A restaurant can have up to ${MAX_TABLES} tables.`, values };
  await done(a.restaurantId);
  return { ok: true, message: `Added ${r.created.map((c) => c.label).join(", ")}.` };
}

export async function updateTableAction(slug: string, id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const a = await staffFor(slug);
  if (!a || !uuid.safeParse(id).success) return DENIED;
  const values = formValues(fd);
  const parsed = tableSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const r = await tables.updateTable(systemDb, a, id, parsed.data);
  if (!r.ok) return r.reason === "label_taken" ? { errors: { label: "Another table already has this name." }, values } : DENIED;
  await done(a.restaurantId);
  return { ok: true };
}

export async function setTableActiveAction(slug: string, id: string, isActive: boolean) {
  const a = await staffFor(slug);
  if (!a || !uuid.safeParse(id).success) return;
  await tables.updateTable(systemDb, a, id, { isActive: isActive === true });
  await done(a.restaurantId);
}

export async function rotateTableTokenAction(slug: string, id: string) {
  const a = await staffFor(slug);
  if (!a || !uuid.safeParse(id).success) return;
  await tables.rotateTableToken(systemDb, a, id);
  await done(a.restaurantId);
}

export async function deleteTableAction(slug: string, id: string) {
  const a = await staffFor(slug);
  if (!a || !uuid.safeParse(id).success) return;
  await tables.deleteTable(systemDb, a, id);
  await done(a.restaurantId);
}
