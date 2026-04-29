import { getAllBoqItems, getCategories, getMaterials } from "@/lib/db";
import { getProfile } from "@/lib/auth";
import { BrowserView } from "./BrowserView";

export const dynamic = "force-dynamic"; // always fresh during Phase 2 dev

export default async function BrowsePage() {
  const [materials, categories, boqItems, profile] = await Promise.all([
    getMaterials(),
    getCategories(),
    getAllBoqItems(),
    getProfile(),
  ]);

  const projectCount = new Set(boqItems.map((b) => b.project_name)).size;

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
          <Stat k="Materials" v={String(materials.length)} />
          <Stat k="Categories" v={String(new Set(materials.map((m) => m.category_code)).size)} />
          <Stat k="Brands" v={String(new Set(materials.map((m) => m.brand_name).filter(Boolean)).size)} />
          <Stat k="BOQ Items" v={String(boqItems.length)} />
          <Stat k="Projects" v={String(projectCount)} />
        </div>
      </header>

      <BrowserView
        materials={materials}
        categories={categories}
        boqItems={boqItems}
        profile={profile}
      />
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
