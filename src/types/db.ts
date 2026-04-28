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

export interface MaterialRow {
  id: string;
  category_code: string;
  serial: string;
  brand_id: string | null;
  code: string | null;
  description: string | null;
  default_unit_code: string | null;
  default_unit_price_vnd: number | null;
  default_grade: "H" | "M" | "S" | "V" | null;
  version: string;
  properties: Record<string, unknown>;
  is_negotiable: boolean;
  // joined fields from materials_with_uid view
  catalog_uid: string;
  category_name_en: string;
  category_name_ko: string | null;
  brand_name: string | null;
  default_unit_display: string | null;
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
