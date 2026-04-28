/**
 * Print distinct unit values seen in the sheet vs the seeded units table.
 */
import * as XLSX from "xlsx";
import path from "node:path";

const wb = XLSX.readFile(path.join(process.cwd(), "data", "sheet.xlsx"));

const SEEDED = new Set(["m2", "m", "ea", "set", "lm", "kg", "l", "roll", "box"]);
const seenRaw = new Map<string, number>();

for (const name of wb.SheetNames) {
  const ws = wb.Sheets[name];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: null });
  for (const r of rows) {
    const u = r["Unit / Đơn vị"];
    if (u !== null && u !== undefined && String(u).trim() !== "") {
      const key = String(u).trim();
      seenRaw.set(key, (seenRaw.get(key) ?? 0) + 1);
    }
  }
}

console.log("Distinct raw unit values in sheet:");
for (const [k, v] of [...seenRaw.entries()].sort((a, b) => b[1] - a[1])) {
  const lower = k.toLowerCase();
  const norm =
    lower === "m²" || lower === "m2" || lower === "㎡" ? "m2"
    : lower === "set" ? "set"
    : lower === "ea" || lower === "each" || lower === "unit" ? "ea"
    : lower === "m" || lower === "lm" || lower === "mt" ? "m"
    : lower === "kg" ? "kg"
    : lower === "l" || lower === "liter" ? "l"
    : lower === "roll" ? "roll"
    : lower === "box" ? "box"
    : lower;
  const ok = SEEDED.has(norm) ? "✓" : "✕ MISSING";
  console.log(`  ${JSON.stringify(k).padEnd(12)} → ${norm.padEnd(8)} (${v} rows) ${ok}`);
}
