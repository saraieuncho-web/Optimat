import { createClient } from "@/lib/supabase/server";
import type { Category, MaterialRow, BoqItemRow } from "@/types/db";

export async function getCategories(): Promise<Category[]> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("categories")
    .select("code, name_en, name_vi, name_ko, display_order")
    .order("display_order");
  if (error) throw new Error(`getCategories: ${error.message}`);
  return (data ?? []) as Category[];
}

export async function getMaterials(): Promise<MaterialRow[]> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("materials_with_uid")
    .select("*")
    .order("category_code")
    .order("serial");
  if (error) throw new Error(`getMaterials: ${error.message}`);
  return (data ?? []) as MaterialRow[];
}

export async function getMaterialBoqItems(materialId: string): Promise<BoqItemRow[]> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("boq_items_with_uid")
    .select("*")
    .eq("material_id", materialId);
  if (error) throw new Error(`getMaterialBoqItems: ${error.message}`);
  return (data ?? []) as BoqItemRow[];
}

export async function getAllBoqItems(): Promise<BoqItemRow[]> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("boq_items_with_uid")
    .select("*")
    .order("project_name")
    .order("catalog_uid");
  if (error) throw new Error(`getAllBoqItems: ${error.message}`);
  return (data ?? []) as BoqItemRow[];
}

export async function getBrandsInUse(): Promise<{ id: string; name: string }[]> {
  const sb = await createClient();
  // Only brands that are actually referenced by some material.
  const { data, error } = await sb
    .from("brands")
    .select("id, name")
    .order("name");
  if (error) throw new Error(`getBrandsInUse: ${error.message}`);
  return data ?? [];
}
