// Domain types matching public schema (subset used by views).

export interface Category {
  code: string;
  name_en: string;
  name_vi: string | null;
  name_ko: string | null;
  display_order: number;
}

export interface Brand {
  id: string;
  name: string;
}

export type MaterialStatus = "draft" | "catalog" | "archived";

export interface MaterialRow {
  id: string;
  category_code: string;
  serial: string;
  brand_id: string | null;
  code: string | null;
  description: string | null;
  default_unit_code: string | null;
  internal_price_vnd: number | null;
  markup_percent: number;
  public_price_vnd: number | null;   // computed in materials_with_uid view
  default_grade: "H" | "M" | "S" | "V" | null;
  version: string;
  properties: Record<string, unknown>;
  is_negotiable: boolean;
  status: MaterialStatus;
  main_image_id: string | null;
  created_at: string;
  updated_at: string;
  // joined fields from materials_with_uid view
  catalog_uid: string;
  category_name_en: string;
  category_name_ko: string | null;
  brand_name: string | null;
  default_unit_display: string | null;
  main_image_path: string | null;
}

export interface MaterialImage {
  id: string;
  material_id: string;
  storage_path: string;
  alt_text: string | null;
  sort_order: number;
  created_at: string;
}

export interface Profile {
  user_id: string;
  email: string;
  display_name: string | null;
  role: "admin" | "editor" | "viewer";
}

export interface BoqItemRow {
  id: string;
  project_id: string;
  material_id: string;
  supplier_id: string | null;
  quantity: number;
  unit_code: string | null;
  unit_price_vnd: number | null;
  application: string | null;
  remarks: string | null;
  contract_date: string | null;
  // joined
  full_uid: string;
  catalog_uid: string;
  material_description: string | null;
  brand_name: string | null;
  category_code: string;
  category_name_en: string;
  project_name: string;
  supplier_name: string | null;
  unit_display: string | null;
}
