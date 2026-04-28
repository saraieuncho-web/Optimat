"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";

export async function createBrand(name: string) {
  await requireRole("editor", "/admin/brands");
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Brand name is required");
  const sb = await createClient();
  const { error } = await sb.from("brands").insert({ name: trimmed });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/brands");
  revalidatePath("/admin/materials");
  revalidatePath("/browse");
}

export async function updateBrand(id: string, name: string) {
  await requireRole("editor", "/admin/brands");
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Brand name is required");
  const sb = await createClient();
  const { error } = await sb.from("brands").update({ name: trimmed }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/brands");
  revalidatePath("/admin/materials");
  revalidatePath("/browse");
}

export async function deleteBrand(id: string) {
  await requireRole("editor", "/admin/brands");
  const sb = await createClient();
  const { error } = await sb.from("brands").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/brands");
}
