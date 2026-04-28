"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";

export interface SupplierPatch {
  name?: string;
  contact?: string | null;
  notes?: string | null;
}

export async function createSupplier(input: {
  name: string;
  contact?: string | null;
  notes?: string | null;
}) {
  await requireRole("editor", "/admin/suppliers");
  const name = input.name.trim();
  if (!name) throw new Error("이름은 필수입니다");
  const sb = await createClient();
  const { error } = await sb.from("suppliers").insert({
    name,
    contact: input.contact?.trim() || null,
    notes: input.notes?.trim() || null,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/suppliers");
}

export async function updateSupplier(id: string, patch: SupplierPatch) {
  await requireRole("editor", "/admin/suppliers");
  const sb = await createClient();
  const clean: SupplierPatch = {};
  if (patch.name !== undefined) {
    const t = patch.name.trim();
    if (!t) throw new Error("이름은 필수입니다");
    clean.name = t;
  }
  if (patch.contact !== undefined) clean.contact = patch.contact?.trim() || null;
  if (patch.notes !== undefined) clean.notes = patch.notes?.trim() || null;
  const { error } = await sb.from("suppliers").update(clean).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/suppliers");
}

export async function deleteSupplier(id: string) {
  await requireRole("editor", "/admin/suppliers");
  const sb = await createClient();
  const { error } = await sb.from("suppliers").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/suppliers");
}
