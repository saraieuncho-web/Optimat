/**
 * Inspect the downloaded Google Sheet — list tabs, columns, row counts,
 * and sample values to inform schema design.
 *
 * Usage:  pnpm tsx scripts/inspect-sheet.ts
 */
import * as XLSX from "xlsx";
import path from "node:path";

const FILE = path.join(process.cwd(), "data", "sheet.xlsx");

const wb = XLSX.readFile(FILE);

console.log(`\nWorkbook: ${FILE}`);
console.log(`Sheets (${wb.SheetNames.length}):\n`);

for (const name of wb.SheetNames) {
  const ws = wb.Sheets[name];
  const range = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]) : null;
  const rowCount = range ? range.e.r - range.s.r + 1 : 0;
  const colCount = range ? range.e.c - range.s.c + 1 : 0;

  // Convert to JSON (header: 1 = use first row as array)
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    blankrows: false,
    defval: null,
  });

  const headers = (rows[0] ?? []) as (string | null)[];
  const dataRows = rows.slice(1);
  const nonEmptyDataRows = dataRows.filter(
    (r) => Array.isArray(r) && r.some((c) => c !== null && c !== ""),
  );

  console.log("=".repeat(72));
  console.log(`▌ Sheet: "${name}"`);
  console.log(`   range=${ws["!ref"] ?? "(empty)"}  rows=${rowCount}  cols=${colCount}  data_rows=${nonEmptyDataRows.length}`);
  console.log(`   columns (${headers.length}):`);

  headers.forEach((h, i) => {
    // Sample up to 3 non-null values from this column
    const samples = nonEmptyDataRows
      .map((r) => r[i])
      .filter((v) => v !== null && v !== "")
      .slice(0, 3)
      .map((v) =>
        typeof v === "string" && v.length > 60 ? v.slice(0, 60) + "…" : v,
      );
    const colLetter = XLSX.utils.encode_col(i);
    console.log(`     [${colLetter}] ${JSON.stringify(h)}`);
    if (samples.length > 0) {
      console.log(`         e.g. ${JSON.stringify(samples)}`);
    }
  });
  console.log();
}
