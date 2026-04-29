/**
 * OPTIMAT — Phase 4 / Sheet → Supabase Importer (v2)
 *
 * Reads `data/sheet-new.xlsx` (downloaded from the project's Google Sheet)
 * and replaces all materials/BOQ data with the contents of two tabs:
 *   - "DB - TL - 29 APR 2026"
 *   - "DB-SN - 29 APR 2026"
 *
 * Also extracts embedded images (xl/drawings/*.xml) and uploads them to
 * Supabase Storage, registering them in material_images + setting main_image_id.
 *
 * Usage:
 *   pnpm tsx scripts/import-new.ts             # dry-run (default)
 *   pnpm tsx scripts/import-new.ts --apply     # actually write to DB
 *   pnpm tsx scripts/import-new.ts --apply --reset   # also wipes existing data first
 */
import * as XLSX from "xlsx";
import path from "node:path";
import fs from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// ---------- Env ----------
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
const FILE = path.join(process.cwd(), "data", "sheet-new.xlsx");
const EXTRACTED = path.join(process.cwd(), "data", "sheet-extracted");
const BUCKET = "material-images";

const TL_SHEET = "DB - TL - 29 APR 2026";
const SN_SHEET = "DB-SN - 29 APR 2026";
// drawingN.xml that contain image anchors for each tab.
const TL_DRAWING = "drawing3.xml";
const SN_DRAWING = "drawing5.xml";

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

// ---------- helpers ----------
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
  if (lower === "ea" || lower === "each" || lower === "unit" || lower === "pcs" || lower === "pc")
    return "ea";
  if (lower === "m" || lower === "lm" || lower === "mt" || lower === "md") return "m";
  if (lower === "kg") return "kg";
  if (lower === "l" || lower === "liter") return "l";
  if (lower === "roll") return "roll";
  if (lower === "box") return "box";
  return lower;
}

// Convert Excel serial date (e.g., 44714) → ISO date string.
function excelDate(v: unknown): string | null {
  if (typeof v !== "number") return s(v);
  const epoch = new Date(Date.UTC(1899, 11, 30));
  const d = new Date(epoch.getTime() + Math.round(v) * 86400000);
  return d.toISOString().slice(0, 10);
}

// ---------- Row types ----------
interface ParsedRow {
  category_code: string;
  serial: string;
  project_name: string;
  brand_name: string | null;
  vendor_code: string | null;
  description: string | null;
  properties: Record<string, unknown>;
  quantity: number | null;
  unit_code: string | null;
  unit_price_vnd: number | null;
  contract_date: string | null;
  supplier_name: string | null;
  application: string | null;
  remarks: string | null;
  _sheet: string;
  _row: number; // 1-based row number in the sheet (for image lookup)
}

function parseTL(rows: Record<string, unknown>[], sheetName: string): ParsedRow[] {
  return rows.map((r, idx) => ({
    _sheet: sheetName,
    _row: idx + 2, // +1 for 1-based, +1 for header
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
    contract_date: excelDate(r["Contract Date / Ngày ký HĐ"]),
    supplier_name: s(r["Supplier / Nhà cung cấp"]),
    application: s(r["Application / Vị trí thi công"]),
    remarks: s(r["Remarks / Ghi chú"]),
  }));
}

function parseSN(rows: Record<string, unknown>[], sheetName: string): ParsedRow[] {
  return rows.map((r, idx) => ({
    _sheet: sheetName,
    _row: idx + 2,
    category_code: s(r["UID - CAT"]) ?? "",
    serial: pad3(r["UID -SERIAL"]) ?? "",
    project_name: s(r["UID -PJ"]) ?? "",
    brand_name: s(r["Brand"]),
    vendor_code: s(r["Code"]),
    description: s(r["Type"]) ?? s(r["Spec"]),
    properties: {
      ...(s(r["Type"]) ? { type: s(r["Type"]) } : {}),
      ...(s(r["Spec"]) ? { spec: s(r["Spec"]) } : {}),
      ...(s(r["Material"]) ? { material: s(r["Material"]) } : {}),
    },
    quantity: n(r["Qty"]),
    unit_code: normUnit(r["Unit"]),
    unit_price_vnd: n(r["Unit_Price"]),
    contract_date: excelDate(r["Contract_Date"]),
    supplier_name: s(r["Supplier"]),
    application: null,
    remarks: null,
  }));
}

// ---------- Image extraction ----------
interface ImageAnchor {
  rowIdx0: number;     // 0-based row (xlsx convention)
  colIdx0: number;     // 0-based col
  filename: string;    // e.g. "image21.png"
  abs: string;         // absolute path on disk
}

function readDrawingAnchors(drawingFile: string): ImageAnchor[] {
  const drawingPath = path.join(EXTRACTED, "xl", "drawings", drawingFile);
  const relsPath = path.join(EXTRACTED, "xl", "drawings", "_rels", `${drawingFile}.rels`);
  if (!fs.existsSync(drawingPath) || !fs.existsSync(relsPath)) {
    console.warn(`[!] missing ${drawingFile} or its rels`);
    return [];
  }
  const drawingXml = fs.readFileSync(drawingPath, "utf-8");
  const relsXml = fs.readFileSync(relsPath, "utf-8");

  // rId → ../media/imageN.png
  const ridToFile = new Map<string, string>();
  const relRe = /<Relationship[^>]*Id="([^"]+)"[^>]*Target="\.\.\/media\/([^"]+)"/g;
  for (const m of relsXml.matchAll(relRe)) {
    ridToFile.set(m[1], m[2]);
  }

  // anchors — both oneCellAnchor and twoCellAnchor; we only read xdr:from (col,row).
  const anchors: ImageAnchor[] = [];
  const anchorRe =
    /<xdr:(?:one|two)CellAnchor[^>]*>([\s\S]*?)<\/xdr:(?:one|two)CellAnchor>/g;
  for (const m of drawingXml.matchAll(anchorRe)) {
    const block = m[1];
    const fromMatch = block.match(/<xdr:from>([\s\S]*?)<\/xdr:from>/);
    if (!fromMatch) continue;
    const colM = fromMatch[1].match(/<xdr:col>(\d+)<\/xdr:col>/);
    const rowM = fromMatch[1].match(/<xdr:row>(\d+)<\/xdr:row>/);
    if (!colM || !rowM) continue;
    const blipM = block.match(/<a:blip[^>]*r:embed="([^"]+)"/);
    if (!blipM) continue;
    const filename = ridToFile.get(blipM[1]);
    if (!filename) continue;
    anchors.push({
      colIdx0: parseInt(colM[1], 10),
      rowIdx0: parseInt(rowM[1], 10),
      filename,
      abs: path.join(EXTRACTED, "xl", "media", filename),
    });
  }
  return anchors;
}

/**
 * Build a row-index → image filepath map.
 * The "Image" column in both tabs is column F (index 5). Anchor rowIdx0 maps
 * directly to the sheet row 1-based by adding 1 (so row 1 in the sheet is index 0).
 * Header is row 1 → data rows start at sheet row 2 = index 1.
 */
function imagesByDataRow(anchors: ImageAnchor[]): Map<number, string> {
  // dataRow (1-based starting at 1 for first data row) = sheetRow - 1 = (rowIdx0 + 1) - 1 = rowIdx0.
  // But experimentation: anchor rowIdx0 typically lands on the data row's 0-index = dataRow - 1 (since header is row 1).
  // If first data row is sheet row 2 (1-based), its 0-index is 1.
  // So dataRow = rowIdx0  (when rowIdx0 = 1 → first data row).
  // We'll provide raw rowIdx0 → filename and let the caller pick.
  const m = new Map<number, string>();
  for (const a of anchors) {
    m.set(a.rowIdx0, a.abs);
  }
  return m;
}

// ---------- DB operations ----------
async function resetData(sb: SupabaseClient) {
  console.log("\nResetting boq_items, materials, brands, suppliers, projects, material_images…");
  // material_images first (FK to materials)
  const tables = [
    "material_images",
    "boq_items",
    "materials",
    "brands",
    "suppliers",
    "projects",
  ];
  for (const t of tables) {
    const { error } = await sb.from(t).delete().gt("created_at", "1900-01-01");
    if (error) throw new Error(`reset ${t}: ${error.message}`);
    console.log(`  cleared ${t}`);
  }
  // Best-effort: clear storage too. RLS allows editor; service_role bypasses.
  const { data: objects, error: listErr } = await sb.storage
    .from(BUCKET)
    .list("", { limit: 1000 });
  if (!listErr && objects) {
    // Recurse into folders (each material id is a folder).
    const allKeys: string[] = [];
    for (const obj of objects) {
      if (obj.id) allKeys.push(obj.name);
    }
    // A flat list at root may not include nested files; do a folder pass.
    // For simplicity, list each folder.
    const folders = objects.filter((o) => !o.id).map((o) => o.name);
    for (const folder of folders) {
      const { data: inner } = await sb.storage.from(BUCKET).list(folder, { limit: 1000 });
      for (const f of inner ?? []) allKeys.push(`${folder}/${f.name}`);
    }
    if (allKeys.length > 0) {
      const { error: rmErr } = await sb.storage.from(BUCKET).remove(allKeys);
      if (rmErr) console.warn(`  storage cleanup: ${rmErr.message}`);
      else console.log(`  cleared ${allKeys.length} storage objects`);
    }
  }
}

async function getOrCreate(
  sb: SupabaseClient,
  table: "brands" | "suppliers" | "projects",
  match: Record<string, unknown>,
): Promise<string> {
  const { data: existing, error: selErr } = await sb
    .from(table)
    .select("id")
    .match(match)
    .maybeSingle();
  if (selErr) throw new Error(`select ${table}: ${selErr.message}`);
  if (existing?.id) return existing.id as string;
  const { data: inserted, error: insErr } = await sb
    .from(table)
    .insert(match)
    .select("id")
    .single();
  if (insErr) throw new Error(`insert ${table} ${JSON.stringify(match)}: ${insErr.message}`);
  return inserted.id as string;
}

// ---------- Main ----------
async function main() {
  console.log(`Mode: ${APPLY ? "APPLY" : "DRY-RUN"}${RESET ? " + RESET" : ""}`);
  console.log(`File: ${FILE}`);
  if (!fs.existsSync(FILE)) throw new Error(`Missing ${FILE}`);
  if (!fs.existsSync(EXTRACTED)) throw new Error(`Missing ${EXTRACTED} — please unzip xlsx first`);

  // 1. parse rows from both tabs
  const wb = XLSX.readFile(FILE);
  const tl = wb.Sheets[TL_SHEET];
  const sn = wb.Sheets[SN_SHEET];
  if (!tl || !sn) throw new Error("Required sheets not found in workbook");

  const tlRows = parseTL(
    XLSX.utils.sheet_to_json<Record<string, unknown>>(tl, { defval: null, blankrows: false }),
    TL_SHEET,
  );
  const snRows = parseSN(
    XLSX.utils.sheet_to_json<Record<string, unknown>>(sn, { defval: null, blankrows: false }),
    SN_SHEET,
  );
  const allRows = [...tlRows, ...snRows].filter(
    (r) => r.category_code && r.serial && r.project_name,
  );
  console.log(`\nParsed: TL=${tlRows.length}  SN=${snRows.length}  total valid=${allRows.length}`);

  // 2. parse images
  const tlAnchors = readDrawingAnchors(TL_DRAWING);
  const snAnchors = readDrawingAnchors(SN_DRAWING);
  const tlImagesBy0Idx = imagesByDataRow(tlAnchors);
  const snImagesBy0Idx = imagesByDataRow(snAnchors);
  console.log(
    `Images: TL drawing=${tlAnchors.length} anchors  SN drawing=${snAnchors.length} anchors`,
  );

  // Build per-row image lookup. Anchor rowIdx0 of the data row in the sheet:
  //   sheet row 2 (first data row) → index 1
  //   sheet row N → index N-1
  // ParsedRow._row is the 1-based sheet row, so the index = _row - 1.
  function imageFor(r: ParsedRow): string | null {
    const map = r._sheet === TL_SHEET ? tlImagesBy0Idx : snImagesBy0Idx;
    const idx = r._row - 1;
    // Also try idx-1 / idx+1 because some anchors are off by half-row.
    return map.get(idx) ?? map.get(idx - 1) ?? map.get(idx + 1) ?? null;
  }

  let imageHits = 0;
  for (const r of allRows) if (imageFor(r)) imageHits++;
  console.log(`Image-cell matches: ${imageHits}/${allRows.length}`);

  if (!APPLY) {
    console.log("\n(dry-run) sample of first 3 rows:");
    for (const r of allRows.slice(0, 3)) {
      console.log({
        uid: `${r.category_code}-${r.serial}`,
        project: r.project_name,
        brand: r.brand_name,
        code: r.vendor_code,
        price: r.unit_price_vnd,
        properties: r.properties,
        image: imageFor(r),
      });
    }
    console.log("\nRe-run with --apply to write to DB.");
    return;
  }

  const sb = getClient();
  if (RESET) await resetData(sb);

  // 3. Insert materials + boq + images
  const projectCache = new Map<string, string>();
  const brandCache = new Map<string, string>();
  const supplierCache = new Map<string, string>();
  const materialCache = new Map<string, string>(); // catalog_uid → id

  let mInserted = 0;
  let bInserted = 0;
  let imgInserted = 0;

  for (const r of allRows) {
    // project
    let project_id = projectCache.get(r.project_name);
    if (!project_id) {
      project_id = await getOrCreate(sb, "projects", { name: r.project_name });
      projectCache.set(r.project_name, project_id);
    }
    // brand
    let brand_id: string | null = null;
    if (r.brand_name) {
      brand_id = brandCache.get(r.brand_name) ?? null;
      if (!brand_id) {
        brand_id = await getOrCreate(sb, "brands", { name: r.brand_name });
        brandCache.set(r.brand_name, brand_id);
      }
    }
    // supplier
    let supplier_id: string | null = null;
    if (r.supplier_name) {
      supplier_id = supplierCache.get(r.supplier_name) ?? null;
      if (!supplier_id) {
        supplier_id = await getOrCreate(sb, "suppliers", { name: r.supplier_name });
        supplierCache.set(r.supplier_name, supplier_id);
      }
    }

    // material — upsert by (category_code, serial)
    const catalogUid = `${r.category_code}-${r.serial}`;
    let material_id = materialCache.get(catalogUid);
    if (!material_id) {
      const { data: existing } = await sb
        .from("materials")
        .select("id")
        .eq("category_code", r.category_code)
        .eq("serial", r.serial)
        .maybeSingle();
      if (existing?.id) {
        material_id = existing.id as string;
        await sb
          .from("materials")
          .update({
            brand_id,
            code: r.vendor_code,
            description: r.description,
            default_unit_code: r.unit_code,
            internal_price_vnd: r.unit_price_vnd,
            properties: r.properties,
            status: "catalog",
          })
          .eq("id", material_id);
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
            properties: r.properties,
            status: "catalog",
          })
          .select("id")
          .single();
        if (insErr) throw new Error(`insert material ${catalogUid}: ${insErr.message}`);
        material_id = ins.id as string;
        mInserted++;
      }
      materialCache.set(catalogUid, material_id);

      // Image — only for the first occurrence of this material (UID is unique).
      const imgPath = imageFor(r);
      if (imgPath && fs.existsSync(imgPath)) {
        const ext = path.extname(imgPath).toLowerCase() || ".png";
        const key = `${material_id}/main-${Date.now()}-${Math.random().toString(36).slice(2, 6)}${ext}`;
        const buf = fs.readFileSync(imgPath);
        const { error: upErr } = await sb.storage
          .from(BUCKET)
          .upload(key, buf, {
            contentType: ext === ".png" ? "image/png" : "image/jpeg",
            upsert: false,
          });
        if (upErr) {
          console.warn(`  storage upload ${catalogUid}: ${upErr.message}`);
        } else {
          const { data: imgRow } = await sb
            .from("material_images")
            .insert({
              material_id,
              storage_path: key,
              alt_text: catalogUid,
              sort_order: 0,
            })
            .select("id")
            .single();
          if (imgRow?.id) {
            await sb
              .from("materials")
              .update({ main_image_id: imgRow.id })
              .eq("id", material_id);
            imgInserted++;
          }
        }
      }
    }

    // BOQ item — every sheet row maps to one BOQ entry
    const { error: boqErr } = await sb.from("boq_items").insert({
      project_id,
      material_id,
      supplier_id,
      quantity: r.quantity,
      unit_code: r.unit_code,
      unit_price_vnd: r.unit_price_vnd,
      application: r.application,
      remarks: r.remarks,
      contract_date: r.contract_date,
    });
    if (boqErr) throw new Error(`insert boq ${catalogUid}: ${boqErr.message}`);
    bInserted++;

    if (bInserted % 25 === 0) {
      process.stdout.write(`  imported ${bInserted} rows…\n`);
    }
  }

  console.log(`\nDone. materials inserted=${mInserted}, boq inserted=${bInserted}, images=${imgInserted}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
