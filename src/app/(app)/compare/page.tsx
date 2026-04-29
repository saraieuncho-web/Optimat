import Link from "next/link";
import { getAllBoqItems, getMaterials } from "@/lib/db";
import { getProfile } from "@/lib/auth";
import { CompareGrid } from "./CompareGrid";

export const dynamic = "force-dynamic";

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  const params = await searchParams;
  const ids = (params.ids ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const [allMaterials, allBoqs, profile] = await Promise.all([
    getMaterials(),
    getAllBoqItems(),
    getProfile(),
  ]);

  // Preserve the order user picked in the tray.
  const materials = ids
    .map((id) => allMaterials.find((m) => m.id === id))
    .filter((m): m is NonNullable<typeof m> => Boolean(m));

  // Index BOQ items per material.
  const boqByMaterial = new Map<string, typeof allBoqs>();
  for (const b of allBoqs) {
    const arr = boqByMaterial.get(b.material_id) ?? [];
    arr.push(b);
    boqByMaterial.set(b.material_id, arr);
  }

  return (
    <>
      <header
        className="h-14 border-b border-line-2 px-5 flex items-center bg-concrete-0"
        data-print-hide
      >
        <div>
          <div className="text-[10px] text-text-4 uppercase tracking-widest font-medium">
            Material Control Center
          </div>
          <div className="font-display text-base text-text-0 leading-tight">
            Compare Materials
          </div>
        </div>
        <div className="ml-auto flex items-center gap-4">
          <span className="font-mono text-[11px] text-text-2">
            <span className="text-text-0 font-bold">{materials.length}</span>
            <span className="text-text-3"> / 4</span> selected
          </span>
          <Link
            href="/browse"
            className="text-[11px] font-mono text-text-2 hover:text-hivis border border-line-2 px-3 py-1.5"
          >
            ← Back to Browse
          </Link>
        </div>
      </header>

      {materials.length === 0 ? (
        <EmptyState />
      ) : (
        <CompareGrid
          materials={materials}
          boqByMaterial={boqByMaterial}
          profile={profile}
        />
      )}
    </>
  );
}

function EmptyState() {
  return (
    <div className="flex-1 grid place-items-center px-6">
      <div className="text-center max-w-md">
        <div className="font-display text-3xl text-text-0 mb-3">
          No materials selected
        </div>
        <p className="text-text-2 text-sm mb-6">
          Open the browse view, click the <span className="font-mono text-caution">+</span>{" "}
          button on up to 4 materials to add them to the compare bay, then click
          <span className="text-hivis font-mono"> COMPARE NOW</span>.
        </p>
        <Link
          href="/browse"
          className="inline-block bg-hivis text-concrete-0 font-mono text-xs font-bold tracking-widest px-4 py-2.5 hover:brightness-110"
        >
          GO TO BROWSE →
        </Link>
      </div>
    </div>
  );
}
