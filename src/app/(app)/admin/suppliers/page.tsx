import { getAllBoqItems, getSuppliers } from "@/lib/db";
import { SuppliersAdmin } from "./SuppliersAdmin";

export const dynamic = "force-dynamic";

export default async function AdminSuppliersPage() {
  const [suppliers, boqs] = await Promise.all([getSuppliers(), getAllBoqItems()]);
  const usage = new Map<string, number>();
  for (const b of boqs) {
    if (b.supplier_id) usage.set(b.supplier_id, (usage.get(b.supplier_id) ?? 0) + 1);
  }
  const rows = suppliers.map((s) => ({ ...s, boqCount: usage.get(s.id) ?? 0 }));
  return <SuppliersAdmin rows={rows} />;
}
