import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Headers identical to scripts/import-sheet.ts so the file can be re-imported
// after manual edits (양방향).
const TILE_HEADERS = [
  "UID - CAT",
  "UID -SERIAL",
  "UID -PJ",
  "Brand / Thương hiệu",
  "Code / Mã vật tư",
  "Description / Diễn giải",
  "Material / Chất liệu",
  "Size (mm) / Kích thước",
  "Q'ty / Số lượng",
  "Unit / Đơn vị",
  "Unit Price / Đơn giá (VND)",
  "Markup %",
  "Public Price (VND)",
  "Supplier / Nhà cung cấp",
  "Application / Vị trí thi công",
  "Remarks / Ghi chú",
  "Status",
  "Created",
] as const;

const SANITARY_HEADERS = [
  "UID - CAT",
  "UID -SERIAL",
  "UID -PJ",
  "Brand / Thương hiệu",
  "Code / Mã vật tư",
  "Description / Diễn giải",
  "Q'ty / Số lượng",
  "Unit / Đơn vị",
  "Unit Price / Đơn giá (VND)",
  "Markup %",
  "Public Price (VND)",
  "Supplier / Nhà cung cấp",
  "Status",
  "Created",
] as const;

interface MView {
  id: string;
  category_code: string;
  serial: string;
  brand_name: string | null;
  code: string | null;
  description: string | null;
  properties: Record<string, unknown>;
  internal_price_vnd: number | null;
  markup_percent: number;
  public_price_vnd: number | null;
  default_unit_code: string | null;
  default_unit_display: string | null;
  status: string;
  created_at: string;
}

interface BoqAgg {
  material_id: string;
  quantity_total: number;
  supplier_name: string | null;
  application: string | null;
  remarks: string | null;
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  }

  const sb = await createClient();

  const { data: matsRaw, error: matsErr } = await sb
    .from("materials_with_uid")
    .select(
      "id, category_code, serial, brand_name, code, description, properties, internal_price_vnd, markup_percent, public_price_vnd, default_unit_code, default_unit_display, status, created_at",
    )
    .order("category_code")
    .order("serial");
  if (matsErr) {
    return NextResponse.json({ error: matsErr.message }, { status: 500 });
  }

  // BOQ aggregate (per material): pick the most-used supplier/application/remark
  // and total quantity. Good enough for sheet round-trip.
  const { data: boqsRaw } = await sb
    .from("boq_items_with_uid")
    .select(
      "material_id, quantity, supplier_name, application, remarks, project_name",
    );

  const boqByMat = new Map<string, BoqAgg>();
  for (const b of (boqsRaw ?? []) as Array<{
    material_id: string;
    quantity: number | null;
    supplier_name: string | null;
    application: string | null;
    remarks: string | null;
    project_name: string;
  }>) {
    const cur = boqByMat.get(b.material_id) ?? {
      material_id: b.material_id,
      quantity_total: 0,
      supplier_name: null,
      application: null,
      remarks: null,
    };
    cur.quantity_total += Number(b.quantity ?? 0);
    if (!cur.supplier_name && b.supplier_name) cur.supplier_name = b.supplier_name;
    if (!cur.application && b.application) cur.application = b.application;
    if (!cur.remarks && b.remarks) cur.remarks = b.remarks;
    boqByMat.set(b.material_id, cur);
  }

  const fmtDate = (s: string | null) => (s ? s.slice(0, 10) : "");
  const propStr = (m: MView, key: string): string => {
    const v = m.properties?.[key];
    return v == null ? "" : String(v);
  };

  const tileRows = (matsRaw as MView[])
    .filter((m) => m.category_code === "TL")
    .map((m) => {
      const a = boqByMat.get(m.id);
      return {
        "UID - CAT": m.category_code,
        "UID -SERIAL": m.serial,
        "UID -PJ": "ALL",
        "Brand / Thương hiệu": m.brand_name ?? "",
        "Code / Mã vật tư": m.code ?? "",
        "Description / Diễn giải": m.description ?? "",
        "Material / Chất liệu": propStr(m, "material"),
        "Size (mm) / Kích thước": propStr(m, "size_mm"),
        "Q'ty / Số lượng": a?.quantity_total ?? 0,
        "Unit / Đơn vị": m.default_unit_display ?? m.default_unit_code ?? "",
        "Unit Price / Đơn giá (VND)": m.internal_price_vnd ?? 0,
        "Markup %": m.markup_percent ?? 0,
        "Public Price (VND)": m.public_price_vnd ?? 0,
        "Supplier / Nhà cung cấp": a?.supplier_name ?? "",
        "Application / Vị trí thi công": a?.application ?? "",
        "Remarks / Ghi chú": a?.remarks ?? "",
        Status: m.status,
        Created: fmtDate(m.created_at),
      };
    });

  const sanitaryRows = (matsRaw as MView[])
    .filter((m) => m.category_code === "SN")
    .map((m) => {
      const a = boqByMat.get(m.id);
      return {
        "UID - CAT": m.category_code,
        "UID -SERIAL": m.serial,
        "UID -PJ": "ALL",
        "Brand / Thương hiệu": m.brand_name ?? "",
        "Code / Mã vật tư": m.code ?? "",
        "Description / Diễn giải": m.description ?? "",
        "Q'ty / Số lượng": a?.quantity_total ?? 0,
        "Unit / Đơn vị": m.default_unit_display ?? m.default_unit_code ?? "",
        "Unit Price / Đơn giá (VND)": m.internal_price_vnd ?? 0,
        "Markup %": m.markup_percent ?? 0,
        "Public Price (VND)": m.public_price_vnd ?? 0,
        "Supplier / Nhà cung cấp": a?.supplier_name ?? "",
        Status: m.status,
        Created: fmtDate(m.created_at),
      };
    });

  const wb = XLSX.utils.book_new();

  // Tile sheet
  const tileWs = XLSX.utils.json_to_sheet(tileRows, {
    header: TILE_HEADERS as unknown as string[],
  });
  tileWs["!cols"] = TILE_HEADERS.map((h) => ({ wch: Math.max(12, h.length + 2) }));
  XLSX.utils.book_append_sheet(wb, tileWs, "Tile");

  // Sanitary sheet
  const sanitaryWs = XLSX.utils.json_to_sheet(sanitaryRows, {
    header: SANITARY_HEADERS as unknown as string[],
  });
  sanitaryWs["!cols"] = SANITARY_HEADERS.map((h) => ({
    wch: Math.max(12, h.length + 2),
  }));
  XLSX.utils.book_append_sheet(wb, sanitaryWs, "Sanitary");

  const buf = XLSX.write(wb, { bookType: "xlsx", type: "buffer" }) as Buffer;
  const blob = new Blob([new Uint8Array(buf)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `OPTIMAT_Materials_${stamp}.xlsx`;

  return new NextResponse(blob, {
    status: 200,
    headers: {
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
