import { getCategories, getMaterials } from "@/lib/db";
import { BrowserView } from "./BrowserView";

export const dynamic = "force-dynamic"; // always fresh during Phase 2 dev

export default async function BrowsePage() {
  const [materials, categories] = await Promise.all([
    getMaterials(),
    getCategories(),
  ]);

  return (
    <>
      <header className="h-14 border-b border-line-2 px-5 flex items-center bg-concrete-0">
        <div>
          <div className="text-[10px] text-text-4 uppercase tracking-widest font-medium">
            Material Control Center
          </div>
          <div className="font-display text-base text-text-0 leading-tight">
            Browse Materials
          </div>
        </div>
        <div className="ml-auto flex gap-6">
          <Stat k="Total" v={String(materials.length)} />
          <Stat k="Categories" v={String(new Set(materials.map((m) => m.category_code)).size)} />
          <Stat k="Brands" v={String(new Set(materials.map((m) => m.brand_name).filter(Boolean)).size)} />
        </div>
      </header>

      <BrowserView materials={materials} categories={categories} />
    </>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <div className="text-[9px] text-text-4 uppercase tracking-widest font-medium leading-tight">
        {k}
      </div>
      <div className="font-mono text-sm text-text-0 font-medium">{v}</div>
    </div>
  );
}
