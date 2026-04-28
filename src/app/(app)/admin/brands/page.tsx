import { getBrands, getMaterials } from "@/lib/db";
import { BrandsAdmin } from "./BrandsAdmin";

export const dynamic = "force-dynamic";

export default async function AdminBrandsPage() {
  const [brands, materials] = await Promise.all([getBrands(), getMaterials()]);
  const usage = new Map<string, number>();
  for (const m of materials) {
    if (m.brand_id) usage.set(m.brand_id, (usage.get(m.brand_id) ?? 0) + 1);
  }
  const rows = brands.map((b) => ({
    id: b.id,
    name: b.name,
    materialCount: usage.get(b.id) ?? 0,
  }));
  return <BrandsAdmin rows={rows} />;
}
