"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { dropSession } from "@/server/live/hub";
import { getSession } from "@/server/session";

export async function signOut() {
  const session = await getSession();
  await auth.api.signOut({ headers: await headers() });
  if (session) dropSession(session.session.id); // other tabs of this sign-in stop too
  redirect("/sign-in");
}
