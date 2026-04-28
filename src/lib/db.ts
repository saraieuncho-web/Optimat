import { createClient } from "@/lib/supabase/server";
import type { Category, MaterialRow, BoqItemRow, MaterialImage } from "@/types/db";

export interface UnitRow {
  code: string;
  display: string;
  description: string | null;
}

export interface SupplierRow {
  id: string;
  name: string;
  contact: string | null;
  notes: string | null;
}

export interface ProjectRow {
  id: string;
  code: string | null;
  name: string;
  location: string | null;
  status: "active" | "archived";
}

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

export async function getBrands(): Promise<{ id: string; name: string }[]> {
  const sb = await createClient();
  const { data, error } = await sb.from("brands").select("id, name").order("name");
  if (error) throw new Error(`getBrands: ${error.message}`);
  return data ?? [];
}

export async function getUnits(): Promise<UnitRow[]> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("units")
    .select("code, display, description")
    .order("code");
  if (error) throw new Error(`getUnits: ${error.message}`);
  return (data ?? []) as UnitRow[];
}

export async function getSuppliers(): Promise<SupplierRow[]> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("suppliers")
    .select("id, name, contact, notes")
    .order("name");
  if (error) throw new Error(`getSuppliers: ${error.message}`);
  return (data ?? []) as SupplierRow[];
}

export async function getProjects(): Promise<ProjectRow[]> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("projects")
    .select("id, code, name, location, status")
    .order("status")
    .order("name");
  if (error) throw new Error(`getProjects: ${error.message}`);
  return (data ?? []) as ProjectRow[];
}

export async function getMaterialImages(): Promise<MaterialImage[]> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("material_images")
    .select("id, material_id, storage_path, alt_text, sort_order, created_at")
    .order("material_id")
    .order("sort_order");
  if (error) throw new Error(`getMaterialImages: ${error.message}`);
  return (data ?? []) as MaterialImage[];
}
