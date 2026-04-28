import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/db";

export type Role = Profile["role"];

export async function getSessionUser() {
  const sb = await createClient();
  const {
    data: { user },
  } = await sb.auth.getUser();
  return user;
}

export async function getProfile(): Promise<Profile | null> {
  const sb = await createClient();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return null;
  const { data, error } = await sb
    .from("profiles")
    .select("user_id, email, display_name, role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw new Error(`getProfile: ${error.message}`);
  return (data as Profile) ?? null;
}

const RANK: Record<Role, number> = { viewer: 0, editor: 1, admin: 2 };

/**
 * Server-side guard: redirects to /login (or /403) when the caller cannot meet `min`.
 * Pass the path the user is on so /login can bounce them back after auth.
 */
export async function requireRole(min: Role, redirectFrom: string): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) {
    redirect(`/login?next=${encodeURIComponent(redirectFrom)}`);
  }
  if (RANK[profile.role] < RANK[min]) {
    redirect("/403");
  }
  return profile;
}
