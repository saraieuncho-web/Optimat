/**
 * Quick sanity check that schema 0001 is applied.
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
  const tables = ["categories", "brands", "suppliers", "projects", "units", "materials", "boq_items"];
  for (const t of tables) {
    const { count, error } = await sb.from(t).select("*", { count: "exact", head: true });
    if (error) {
      console.log(`✕ ${t.padEnd(12)} ERROR: ${error.message}`);
    } else {
      console.log(`✓ ${t.padEnd(12)} ${count} rows`);
    }
  }
})();
