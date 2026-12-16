"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { systemDb } from "@/db/client";
import { createRestaurantSchema, fieldErrors, restaurantProfileSchema, type FormState } from "@/lib/validation/restaurant";
import { createRestaurantForUser, updateRestaurantProfile } from "@/server/services/restaurants";
import { authorize, requireUser } from "@/server/session";
import { restaurantTag } from "@/server/tags";
import { formValues } from "./form-values";

/** Onboarding: validate → create tenant + owner membership → open its dashboard. */
export async function createRestaurant(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser("/onboarding");
  const values = formValues(fd);
  const parsed = createRestaurantSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const result = await createRestaurantForUser(systemDb, user.id, parsed.data);
  if (!result.ok) {
    return result.reason === "limit"
      ? { message: "You've reached the limit of 10 restaurants on one account.", values }
      : { errors: { slug: "That web address is taken. Try adding your area, e.g. “abc-cafe-korba”." }, values };
  }
  redirect(`/dashboard/${result.slug}`);
}

/** Profile edit. The slug is bound by the page; membership and role are re-checked here. */
export async function updateRestaurant(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await authorize(slug, "restaurant.update");
  const values = formValues(fd);
  if (!ctx) return { message: "Only owners and managers can change restaurant details.", values };

  const parsed = restaurantProfileSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  await updateRestaurantProfile(systemDb, ctx.restaurant.id, ctx.user.id, parsed.data);
  updateTag(restaurantTag(ctx.restaurant.id)); // guest pages show the new name/colour at once
  return { ok: true, message: "Saved.", values };
}
