import {
  getBrands,
  getCategories,
  getMaterialImages,
  getMaterials,
  getUnits,
} from "@/lib/db";
import { MaterialsAdmin } from "./MaterialsAdmin";

export const dynamic = "force-dynamic";

export default async function AdminMaterialsPage() {
  const [materials, categories, brands, units, images] = await Promise.all([
    getMaterials(),
    getCategories(),
    getBrands(),
    getUnits(),
    getMaterialImages(),
  ]);

  // Index images by material.
  const imagesByMaterial = new Map<string, typeof images>();
  for (const img of images) {
    const arr = imagesByMaterial.get(img.material_id) ?? [];
    arr.push(img);
    imagesByMaterial.set(img.material_id, arr);
  }

  // Map → plain object so the client can serialise it.
  const imagesIndex: Record<string, typeof images> = {};
  for (const [k, v] of imagesByMaterial) imagesIndex[k] = v;

  return (
    <MaterialsAdmin
      materials={materials}
      categories={categories}
      brands={brands}
      units={units}
      imagesIndex={imagesIndex}
    />
  );
}
