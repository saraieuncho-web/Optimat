/**
 * OPTIMAT — Phase 1 / Sheet → Supabase Importer
 *
 * Reads `data/sheet.xlsx` (downloaded from the project's Google Sheet)
 * and populates Supabase tables: brands, suppliers, projects, materials, boq_items.
 *
 * Usage:
 *   pnpm tsx scripts/import-sheet.ts             # dry-run (default)
 *   pnpm tsx scripts/import-sheet.ts --apply     # actually write to DB
 *
 * Requires `.env.local` with:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY     (bypasses RLS — local-only secret)
 */
import * as XLSX from "xlsx";
import path from "node:path";
import fs from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// ---------- Env loader (dotenv-free) ----------
function loadEnvLocal() {
  const file = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf-8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!m) continue;
    const [, k, vRaw] = m;
    const v = vRaw.replace(/^['"]|['"]$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}
loadEnvLocal();

const APPLY = process.argv.includes("--apply");
const RESET = process.argv.includes("--reset");
const FILE  = path.join(process.cwd(), "data", "sheet.xlsx");

// ---------- Supabase client ----------
function getClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// ---------- Row types ----------
type RawRow = Record<string, unknown>;

type StatusValue = "draft" | "catalog" | "archived";

interface ParsedRow {
  /** UID parts */
  category_code: string;          // "TL", "SN"
  serial: string;                 // "001"
  project_name: string;           // "Dragon Castle"
  /** Material identity */
  brand_name: string | null;      // "Catalan", null
  vendor_code: string | null;     // "37110", "BC-01S"
  description: string | null;
  /** Material specs (category-specific → JSONB) */
  properties: Record<string, unknown>;
  /** BOQ */
  quantity: number | null;
  unit_code: string | null;       // "m2", "set", ...
  unit_price_vnd: number | null;  // → materials.internal_price_vnd
  markup_percent: number;         // optional column from sheet, default 0
  status: StatusValue;            // optional column from sheet, default 'catalog'
  supplier_name: string | null;
  application: string | null;
  remarks: string | null;
  /** Provenance for error reporting */
  _sheet: string;
  _row: number;
}

function parseStatus(v: unknown): StatusValue {
  const t = (typeof v === "string" ? v : "").trim().toLowerCase();
  if (t === "draft" || t === "archived") return t;
  return "catalog";
}
function parseMarkup(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  const num = typeof v === "number" ? v : Number(String(v).replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(num) ? num : 0;
}

// ---------- Helpers ----------
function s(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const t = String(v).trim();
  if (t === "" || t === "-") return null;
  return t;
}
function n(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const num = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
  return Number.isFinite(num) ? num : null;
}
function pad3(v: unknown): string | null {
  const raw = s(v);
  if (!raw) return null;
  // Accept "1", "001", "  3  " etc.
  const num = Number(raw);
  if (Number.isFinite(num)) return String(num).padStart(3, "0");
  return raw;
}
function normUnit(v: unknown): string | null {
  const raw = s(v);
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower === "m²" || lower === "m2" || lower === "㎡") return "m2";
  if (lower === "set") return "set";
  if (lower === "ea" || lower === "each" || lower === "unit") return "ea";
  if (lower === "m" || lower === "lm" || lower === "mt" || lower === "md") return "m";
  if (lower === "kg") return "kg";
  if (lower === "l" || lower === "liter") return "l";
  if (lower === "roll") return "roll";
  if (lower === "box") return "box";
  return lower; // pass through; will FK-fail loudly if unknown
}

// ---------- Sheet → ParsedRow[] ----------
function parseTileSheet(rows: RawRow[], sheetName: string): ParsedRow[] {
  return rows.map((r, idx) => ({
    _sheet: sheetName,
    _row: idx + 2, // +1 for 0-index, +1 for header
    category_code: s(r["UID - CAT"]) ?? "",
    serial: pad3(r["UID -SERIAL"]) ?? "",
    project_name: s(r["UID -PJ"]) ?? "",
    brand_name: s(r["Brand / Thương hiệu"]),
    vendor_code: s(r["Code / Mã vật tư"]),
    description: s(r["Description / Diễn giải"]),
    properties: {
      ...(s(r["Material / Chất liệu"]) ? { material: s(r["Material / Chất liệu"]) } : {}),
      ...(s(r["Size (mm) / Kích thước"]) ? { size_mm: s(r["Size (mm) / Kích thước"]) } : {}),
    },
    quantity: n(r["Q'ty / Số lượng"]),
    unit_code: normUnit(r["Unit / Đơn vị"]),
    unit_price_vnd: n(r["Unit Price / Đơn giá (VND)"]),
    markup_percent: parseMarkup(r["Markup %"]),
    status: parseStatus(r["Status"]),
    supplier_name: s(r["Supplier / Nhà cung cấp"]),
    application: s(r["Application / Vị trí thi công"]),
    remarks: s(r["Remarks / Ghi chú"]),
  }));
}

function parseSanitarySheet(rows: RawRow[], sheetName: string): ParsedRow[] {
  return rows.map((r, idx) => ({
    _sheet: sheetName,
    _row: idx + 2,
    category_code: s(r["UID - CAT"]) ?? "",
    serial: pad3(r["UID -SERIAL"]) ?? "",
    project_name: s(r["UID -PJ"]) ?? "",
    brand_name: s(r["Brand / Thương hiệu"]),
    vendor_code: s(r["Code / Mã vật tư"]),
    description: s(r["Description / Diễn giải"]),
    properties: {},
    quantity: n(r["Q'ty / Số lượng"]),
    unit_code: normUnit(r["Unit / Đơn vị"]),
    unit_price_vnd: n(r["Unit Price / Đơn giá (VND)"]),
    markup_percent: parseMarkup(r["Markup %"]),
    status: parseStatus(r["Status"]),
    supplier_name: s(r["Supplier / Nhà cung cấp"]),
    application: null,
    remarks: null,
  }));
}

function loadAllRows(): ParsedRow[] {
  const wb = XLSX.readFile(FILE);
  const all: ParsedRow[] = [];

  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<RawRow>(ws, {
      defval: null,
      blankrows: false,
    });
    if (rows.length === 0) continue;

    if (name.toLowerCase().includes("tile")) {
      all.push(...parseTileSheet(rows, name));
    } else if (name.toLowerCase().includes("sanitary")) {
      all.push(...parseSanitarySheet(rows, name));
    }
    // (other categories will be wired up here as their tabs arrive)
  }

  // Drop rows with no UID (header artifacts, blanks)
  return all.filter((r) => r.category_code && r.serial && r.project_name);
}

// ---------- Validators ----------
const VALID_CAT_CODES = new Set([
  "TL","ST","ED","WD","ID","FN","WF","AL","PT","SS","LT","SN","FC","HR",
]);

function validate(rows: ParsedRow[]): { ok: ParsedRow[]; errors: string[] } {
  const errors: string[] = [];
  const ok: ParsedRow[] = [];
  const seen = new Set<string>();

  for (const r of rows) {
    const ctx = `${r._sheet}:row ${r._row}`;

    if (!VALID_CAT_CODES.has(r.category_code)) {
      errors.push(`${ctx} unknown category "${r.category_code}"`);
      continue;
    }
    if (!/^\d{3}$/.test(r.serial)) {
      errors.push(`${ctx} serial "${r.serial}" is not 3 digits`);
      continue;
    }
    if (r.quantity !== null && r.quantity < 0) {
      errors.push(`${ctx} negative quantity ${r.quantity}`);
      continue;
    }
    if (r.unit_price_vnd !== null && r.unit_price_vnd < 0) {
      errors.push(`${ctx} negative unit_price_vnd ${r.unit_price_vnd}`);
      continue;
    }

    const dupKey = `${r.category_code}-${r.serial}`;
    if (seen.has(dupKey)) {
      // Multiple BOQ entries for same material is OK in theory (different applications),
      // but warn so we can review.
      console.warn(`[warn] ${ctx} duplicate catalog UID ${dupKey} (will create separate BOQ items)`);
    }
    seen.add(dupKey);
    ok.push(r);
  }

  return { ok, errors };
}

// ---------- Importer ----------
async function getOrCreate<T extends Record<string, unknown>>(
  sb: SupabaseClient,
  table: string,
  match: T,
): Promise<string> {
  const { data: existing, error: selErr } = await sb
    .from(table)
    .select("id")
    .match(match as Record<string, unknown>)
    .maybeSingle();
  if (selErr) throw new Error(`select ${table} ${JSON.stringify(match)}: ${selErr.message}`);
  if (existing?.id) return existing.id as string;

  const { data: inserted, error: insErr } = await sb
    .from(table)
    .insert(match as Record<string, unknown>)
    .select("id")
    .single();
  if (insErr) throw new Error(`insert ${table} ${JSON.stringify(match)}: ${insErr.message}`);
  return inserted.id as string;
}

async function resetDataTables(sb: SupabaseClient) {
  // Order matters: BOQ items reference materials/projects/suppliers; materials reference brands.
  // Categories and units are seed data — leave alone.
  const tables = ["boq_items", "materials", "brands", "suppliers", "projects"];
  for (const t of tables) {
    const { error } = await sb.from(t).delete().gt("created_at", "1900-01-01");
    if (error) throw new Error(`reset ${t}: ${error.message}`);
    console.log(`  cleared ${t}`);
  }
}

async function importToDb(rows: ParsedRow[]) {
  const sb = getClient();

  if (RESET) {
    console.log("Resetting data tables (keeping categories + units)…");
    await resetDataTables(sb);
  }

  // Caches to avoid round-trips
  const brandCache    = new Map<string, string>();
  const supplierCache = new Map<string, string>();
  const projectCache  = new Map<string, string>();
  const materialCache = new Map<string, string>(); // catalog_uid → material_id

  let materialsInserted = 0;
  let materialsUpdated  = 0;
  let boqItemsInserted  = 0;

  for (const r of rows) {
    // 1) project (by name)
    let project_id = projectCache.get(r.project_name);
    if (!project_id) {
      project_id = await getOrCreate(sb, "projects", { name: r.project_name });
      projectCache.set(r.project_name, project_id);
    }

    // 2) brand (optional)
    let brand_id: string | null = null;
    if (r.brand_name) {
      brand_id = brandCache.get(r.brand_name) ?? null;
      if (!brand_id) {
        brand_id = await getOrCreate(sb, "brands", { name: r.brand_name });
        brandCache.set(r.brand_name, brand_id);
      }
    }

    // 3) supplier (optional)
    let supplier_id: string | null = null;
    if (r.supplier_name) {
      supplier_id = supplierCache.get(r.supplier_name) ?? null;
      if (!supplier_id) {
        supplier_id = await getOrCreate(sb, "suppliers", { name: r.supplier_name });
        supplierCache.set(r.supplier_name, supplier_id);
      }
    }

    // 4) material — upsert by (category_code, serial)
    const catalogUid = `${r.category_code}-${r.serial}`;
    let material_id = materialCache.get(catalogUid);
    if (!material_id) {
      // Try select first
      const { data: existing, error: selErr } = await sb
        .from("materials")
        .select("id")
        .eq("category_code", r.category_code)
        .eq("serial", r.serial)
        .maybeSingle();
      if (selErr) throw new Error(`select material ${catalogUid}: ${selErr.message}`);
      if (existing?.id) {
        material_id = existing.id as string;
        // Patch fields if they were missing
        const { error: updErr } = await sb
          .from("materials")
          .update({
            brand_id,
            code: r.vendor_code,
            description: r.description,
            default_unit_code: r.unit_code,
            internal_price_vnd: r.unit_price_vnd,
            markup_percent: r.markup_percent,
            status: r.status,
            properties: r.properties,
          })
          .eq("id", material_id);
        if (updErr) throw new Error(`update material ${catalogUid}: ${updErr.message}`);
        materialsUpdated++;
      } else {
        const { data: ins, error: insErr } = await sb
          .from("materials")
          .insert({
            category_code: r.category_code,
            serial: r.serial,
            brand_id,
            code: r.vendor_code,
            description: r.description,
            default_unit_code: r.unit_code,
            internal_price_vnd: r.unit_price_vnd,
            markup_percent: r.markup_percent,
            status: r.status,
            properties: r.properties,
          })
          .select("id")
          .single();
        if (insErr) throw new Error(`insert material ${catalogUid}: ${insErr.message}`);
        material_id = ins.id as string;
        materialsInserted++;
      }
      materialCache.set(catalogUid, material_id);
    }

    // 5) BOQ item — always create (each row in sheet = one BOQ entry)
    const { error: boqErr } = await sb
      .from("boq_items")
      .insert({
        project_id,
        material_id,
        supplier_id,
        quantity: r.quantity,
        unit_code: r.unit_code,
        unit_price_vnd: r.unit_price_vnd,
        application: r.application,
        remarks: r.remarks,
      });
    if (boqErr) throw new Error(`insert boq_item for ${catalogUid}: ${boqErr.message}`);
    boqItemsInserted++;

    if (boqItemsInserted % 25 === 0) {
      process.stdout.write(`  ${boqItemsInserted} rows imported…\n`);
    }
  }

  return {
    materialsInserted,
    materialsUpdated,
    boqItemsInserted,
    brands:    brandCache.size,
    suppliers: supplierCache.size,
    projects:  projectCache.size,
  };
}

// ---------- main ----------
(async () => {
  console.log(`\nOPTIMAT importer — ${APPLY ? "APPLY (writes to DB)" : "DRY RUN (no writes)"}\n`);

  const rows = loadAllRows();
  console.log(`Loaded ${rows.length} rows from ${FILE}`);

  const { ok, errors } = validate(rows);
  console.log(`Validation: ${ok.length} ok, ${errors.length} errors`);
  if (errors.length > 0) {
    for (const e of errors) console.error("  ✕", e);
    process.exit(1);
  }

  // Summarize by category
  const byCat = new Map<string, number>();
  const byProject = new Map<string, number>();
  const brandSet = new Set<string>();
  const supplierSet = new Set<string>();
  for (const r of ok) {
    byCat.set(r.category_code, (byCat.get(r.category_code) ?? 0) + 1);
    byProject.set(r.project_name, (byProject.get(r.project_name) ?? 0) + 1);
    if (r.brand_name) brandSet.add(r.brand_name);
    if (r.supplier_name) supplierSet.add(r.supplier_name);
  }
  console.log("\nBy category:");
  for (const [k, v] of [...byCat.entries()].sort()) console.log(`  ${k}: ${v} rows`);
  console.log("\nProjects:", [...byProject.entries()].map(([k, v]) => `"${k}" (${v})`).join(", "));
  console.log("Brands:",    brandSet.size, "distinct");
  console.log("Suppliers:", supplierSet.size, "distinct");

  if (!APPLY) {
    console.log("\n(dry-run — pass --apply to write to Supabase)");
    return;
  }

  console.log("\nWriting to Supabase…");
  const stats = await importToDb(ok);
  console.log("\n✓ Import complete:");
  console.log(`  materials inserted : ${stats.materialsInserted}`);
  console.log(`  materials updated  : ${stats.materialsUpdated}`);
  console.log(`  boq_items inserted : ${stats.boqItemsInserted}`);
  console.log(`  brands cached      : ${stats.brands}`);
  console.log(`  suppliers cached   : ${stats.suppliers}`);
  console.log(`  projects cached    : ${stats.projects}`);
})().catch((err) => {
  console.error("\n✕ Fatal:", err.message ?? err);
  process.exit(1);
});
