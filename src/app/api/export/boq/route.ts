import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface BoqExportRow {
  full_uid: string;
  catalog_uid: string;
  category_code: string;
  category_name_en: string;
  brand_name: string | null;
  material_description: string | null;
  application: string | null;
  supplier_name: string | null;
  unit_display: string | null;
  unit_code: string | null;
  quantity: number;
  unit_price_vnd: number | null;
  remarks: string | null;
  project_id: string;
  project_name: string;
}

function safeFilename(s: string) {
  return s.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 64);
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "로그인이 필요합니다" },
      { status: 401 },
    );
  }

  const url = new URL(request.url);
  const projectId = url.searchParams.get("project");

  const sb = await createClient();
  let query = sb.from("boq_items_with_uid").select("*").order("category_code").order("catalog_uid");
  if (projectId) query = query.eq("project_id", projectId);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = (data ?? []) as BoqExportRow[];
  if (rows.length === 0) {
    return NextResponse.json(
      { error: "이 조건에 맞는 BOQ 항목이 없습니다." },
      { status: 404 },
    );
  }

  // Header columns — keep aligned with the Google Sheet structure.
  const sheetData = rows.map((r) => ({
    "Full UID": r.full_uid,
    "Catalog UID": r.catalog_uid,
    Category: `${r.category_code} · ${r.category_name_en}`,
    Brand: r.brand_name ?? "",
    Description: r.material_description ?? "",
    Application: r.application ?? "",
    Supplier: r.supplier_name ?? "",
    Unit: r.unit_display ?? r.unit_code ?? "",
    Qty: Number(r.quantity ?? 0),
    "Unit Price (VND)": Number(r.unit_price_vnd ?? 0),
    "Line Total (VND)": Number(r.quantity ?? 0) * Number(r.unit_price_vnd ?? 0),
    Remarks: r.remarks ?? "",
    Project: r.project_name,
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sheetData);

  // Column widths (approx).
  ws["!cols"] = [
    { wch: 26 }, // Full UID
    { wch: 12 }, // Catalog UID
    { wch: 22 }, // Category
    { wch: 16 }, // Brand
    { wch: 36 }, // Description
    { wch: 28 }, // Application
    { wch: 18 }, // Supplier
    { wch: 8 },  // Unit
    { wch: 8 },  // Qty
    { wch: 14 }, // Unit Price
    { wch: 16 }, // Line Total
    { wch: 24 }, // Remarks
    { wch: 18 }, // Project
  ];

  XLSX.utils.book_append_sheet(wb, ws, "BOQ");

  // Summary sheet by project (when exporting all).
  if (!projectId) {
    const byProject = new Map<string, { rows: number; total: number; name: string }>();
    for (const r of rows) {
      const cur = byProject.get(r.project_id) ?? { rows: 0, total: 0, name: r.project_name };
      cur.rows += 1;
      cur.total += Number(r.quantity ?? 0) * Number(r.unit_price_vnd ?? 0);
      byProject.set(r.project_id, cur);
    }
    const summary = [...byProject.values()].map((s) => ({
      Project: s.name,
      "BOQ Rows": s.rows,
      "Total Value (VND)": s.total,
    }));
    const sws = XLSX.utils.json_to_sheet(summary);
    sws["!cols"] = [{ wch: 28 }, { wch: 12 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, sws, "Summary");
  }

  const buf = XLSX.write(wb, { bookType: "xlsx", type: "buffer" }) as Buffer;
  const stamp = new Date().toISOString().slice(0, 10);
  const projName = projectId ? safeFilename(rows[0].project_name) : "ALL";
  const filename = `OPTIMAT_BOQ_${projName}_${stamp}.xlsx`;

  // Wrap Node Buffer in a Blob so it satisfies the Web BodyInit type expected by NextResponse.
  const blob = new Blob([new Uint8Array(buf)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  return new NextResponse(blob, {
    status: 200,
    headers: {
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
