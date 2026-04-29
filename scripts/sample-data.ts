/**
 * Print a few sample rows from the imported data using the convenience views.
 */
import path from "node:path";
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const file = path.join(process.cwd(), ".env.local");
for (const line of fs.readFileSync(file, "utf-8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
}

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } },
);

(async () => {
  console.log("\n--- 5 random tile materials (catalog view) ---");
  const { data: tiles } = await sb
    .from("materials_with_uid")
    .select("catalog_uid, brand_name, code, description, internal_price_vnd, public_price_vnd, default_unit_display, status, properties")
    .eq("category_code", "TL")
    .limit(5);
  console.table(tiles);

  console.log("\n--- 5 BOQ items with full UID ---");
  const { data: boqs } = await sb
    .from("boq_items_with_uid")
    .select("full_uid, project_name, brand_name, material_description, quantity, unit_display, unit_price_vnd, application")
    .limit(5);
  console.table(boqs);

  console.log("\n--- BOQ summary by project ---");
  const { data: projects } = await sb
    .from("projects")
    .select("name, code")
    .order("name");
  for (const p of projects ?? []) {
    const { count } = await sb
      .from("boq_items")
      .select("*", { count: "exact", head: true })
      .eq("project_id", (await sb.from("projects").select("id").eq("name", p.name).single()).data!.id);
    console.log(`  ${p.name.padEnd(28)} ${count} BOQ items`);
  }

  console.log("\n--- BOQ value (sum) by project ---");
  const { data: byProject } = await sb.rpc("noop", {}).then(async () => {
    // No RPC — use raw select
    const { data } = await sb
      .from("boq_items_with_uid")
      .select("project_name, quantity, unit_price_vnd");
    return { data };
  });
  const totals = new Map<string, number>();
  for (const row of byProject ?? []) {
    if (row.quantity != null && row.unit_price_vnd != null) {
      const t = (totals.get(row.project_name) ?? 0) + row.quantity * row.unit_price_vnd;
      totals.set(row.project_name, t);
    }
  }
  for (const [name, total] of [...totals.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${name.padEnd(28)} ${total.toLocaleString("en")} VND`);
  }
})();
