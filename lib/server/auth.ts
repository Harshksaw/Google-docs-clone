import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase";
import { unauthorized } from "./errors";

export type CurrentUser = { id: string; name: string; email: string };

/**
 * The signed-in user, or null. Identity comes from getClaims(), which verifies
 * the session token; getSession() would trust whatever the cookie says.
 * Cached so a page and its components share one lookup per request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || !userId) return null;

  const { data: profile } = await supabase.from("profiles").select("id, name, email").eq("id", userId).maybeSingle();
  return profile ?? null;
});

/** The signed-in user; anyone else is sent to the sign-in page. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return user;
}

/** For API routes: the signed-in user and their Supabase client, or a 401. */
export async function requireApiUser() {
  const user = await getCurrentUser();
  if (!user) throw unauthorized();
  return { user, supabase: await createClient() };
}
