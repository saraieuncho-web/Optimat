"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import type { MaterialStatus } from "@/types/db";

export interface MaterialPatch {
  brand_id?: string | null;
  code?: string | null;
  description?: string | null;
  default_unit_code?: string | null;
  internal_price_vnd?: number | null;
  markup_percent?: number;
  default_grade?: "H" | "M" | "S" | "V" | null;
  version?: string;
  is_negotiable?: boolean;
  properties?: Record<string, unknown>;
  status?: MaterialStatus;
}

async function nextSerial(category_code: string): Promise<string> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("materials")
    .select("serial")
    .eq("category_code", category_code)
    .order("serial", { ascending: false })
    .limit(1);
  if (error) throw new Error(`nextSerial: ${error.message}`);
  const last = data?.[0]?.serial ?? "000";
  const n = parseInt(last, 10);
  if (Number.isNaN(n)) throw new Error(`Invalid serial: ${last}`);
  return (n + 1).toString().padStart(3, "0");
}

export async function createMaterial(
  category_code: string,
  status: MaterialStatus = "catalog",
) {
  await requireRole("editor", "/admin/materials");
  const sb = await createClient();
  const serial = await nextSerial(category_code);
  const { data, error } = await sb
    .from("materials")
    .insert({
      category_code,
      serial,
      description: "",
      version: "V1",
      properties: {},
      status,
    })
    .select("id")
    .single();
  if (error) throw new Error(`createMaterial: ${error.message}`);
  revalidatePath("/admin/materials");
  revalidatePath("/browse");
  return data.id as string;
}

export async function updateMaterial(id: string, patch: MaterialPatch) {
  await requireRole("editor", "/admin/materials");
  const sb = await createClient();
  const { error } = await sb.from("materials").update(patch).eq("id", id);
  if (error) throw new Error(`updateMaterial: ${error.message}`);
  revalidatePath("/admin/materials");
  revalidatePath("/browse");
  revalidatePath("/compare");
}

export async function deleteMaterial(id: string) {
  await requireRole("editor", "/admin/materials");
  const sb = await createClient();
  const { error } = await sb.from("materials").delete().eq("id", id);
  if (error) throw new Error(`deleteMaterial: ${error.message}`);
  revalidatePath("/admin/materials");
  revalidatePath("/browse");
}

// ---- images ----------------------------------------------------------------

export async function registerMaterialImage(input: {
  material_id: string;
  storage_path: string;
  alt_text?: string | null;
}) {
  await requireRole("editor", "/admin/materials");
  const sb = await createClient();

  // Find the next sort_order.
  const { data: max } = await sb
    .from("material_images")
    .select("sort_order")
    .eq("material_id", input.material_id)
    .order("sort_order", { ascending: false })
    .limit(1);
  const sort_order = (max?.[0]?.sort_order ?? -1) + 1;

  const { data, error } = await sb
    .from("material_images")
    .insert({
      material_id: input.material_id,
      storage_path: input.storage_path,
      alt_text: input.alt_text ?? null,
      sort_order,
    })
    .select("id, material_id, storage_path, alt_text, sort_order, created_at")
    .single();
  if (error) throw new Error(`registerMaterialImage: ${error.message}`);

  // If this is the first image, mark it as main.
  if (sort_order === 0) {
    await sb.from("materials").update({ main_image_id: data.id }).eq("id", input.material_id);
  }

  revalidatePath("/admin/materials");
  revalidatePath("/browse");
  return data;
}

export async function setMainImage(material_id: string, image_id: string | null) {
  await requireRole("editor", "/admin/materials");
  const sb = await createClient();
  const { error } = await sb
    .from("materials")
    .update({ main_image_id: image_id })
    .eq("id", material_id);
  if (error) throw new Error(`setMainImage: ${error.message}`);
  revalidatePath("/admin/materials");
  revalidatePath("/browse");
}

export async function deleteMaterialImage(image_id: string) {
  await requireRole("editor", "/admin/materials");
  const sb = await createClient();

  // Look up storage path before deleting the row, so we can clean Storage.
  const { data: img, error: getErr } = await sb
    .from("material_images")
    .select("id, material_id, storage_path")
    .eq("id", image_id)
    .single();
  if (getErr) throw new Error(`deleteMaterialImage(lookup): ${getErr.message}`);

  const { error } = await sb.from("material_images").delete().eq("id", image_id);
  if (error) throw new Error(`deleteMaterialImage: ${error.message}`);

  // Best-effort: remove the underlying object too. RLS may forbid; ignore failures.
  await sb.storage.from("material-images").remove([img.storage_path]);

  revalidatePath("/admin/materials");
  revalidatePath("/browse");
}
