/**
 * Dump full content of the UID structure sheet (small, 28 rows).
 */
import * as XLSX from "xlsx";
import path from "node:path";

const FILE = path.join(process.cwd(), "data", "sheet.xlsx");
const wb = XLSX.readFile(FILE);

const targetName = wb.SheetNames.find((n) => n.includes("UID")) ?? wb.SheetNames[0];
const ws = wb.Sheets[targetName];
const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
  header: 1,
  blankrows: false,
  defval: null,
});

console.log(`Sheet: "${targetName}"\n`);
rows.forEach((r, i) => {
  const cells = (r as unknown[]).map((c) =>
    c === null ? "" : String(c).replace(/\s+/g, " ").trim(),
  );
  // skip rows that are entirely empty
  if (cells.every((c) => c === "")) return;
  console.log(`Row ${String(i + 1).padStart(2)} | ${cells.join(" | ")}`);
});
