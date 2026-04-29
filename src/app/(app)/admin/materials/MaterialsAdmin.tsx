"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  Category,
  MaterialImage,
  MaterialRow,
  MaterialStatus,
} from "@/types/db";
import type { UnitRow } from "@/lib/db";
import { createMaterial } from "./actions";
import { MaterialDetailPane } from "./MaterialDetailPane";
import { publicImageUrl } from "@/lib/storage";

type Brand = { id: string; name: string };

interface Props {
  materials: MaterialRow[];
  categories: Category[];
  brands: Brand[];
  units: UnitRow[];
  imagesIndex: Record<string, MaterialImage[]>;
}

const ALL_TAB = "ALL";

const formatVND = (v: number | null | undefined) =>
  v == null ? "—" : new Intl.NumberFormat("en-US").format(v);
const formatDate = (s: string | null | undefined) =>
  !s ? "—" : new Date(s).toISOString().slice(0, 10);

const STATUS_FILTERS: { value: "ALL" | MaterialStatus; label: string }[] = [
  { value: "ALL", label: "ALL" },
  { value: "catalog", label: "CATALOG" },
  { value: "draft", label: "DRAFT" },
  { value: "archived", label: "ARCHIVED" },
];

const KEY_LABELS: Record<string, string> = {
  size_mm: "Size (mm)",
  material: "Material",
};
const humanizeKey = (k: string) =>
  KEY_LABELS[k] ?? k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export function MaterialsAdmin({
  materials,
  categories,
  brands,
  units,
  imagesIndex,
}: Props) {
  const router = useRouter();
  const [selectedCat, setSelectedCat] = useState<string>(ALL_TAB);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<"ALL" | MaterialStatus>("ALL");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ---- filter to current tab ----------------------------------------------
  const visible = useMemo(() => {
    let rows = materials;
    if (selectedCat !== ALL_TAB) {
      rows = rows.filter((m) => m.category_code === selectedCat);
    }
    if (statusFilter !== "ALL") {
      rows = rows.filter((m) => m.status === statusFilter);
    }
    const q = search.trim().toLowerCase();
    if (q) {
      rows = rows.filter((m) => {
        const hay = [
          m.catalog_uid,
          m.brand_name ?? "",
          m.code ?? "",
          m.description ?? "",
          m.category_name_en,
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      });
    }
    return rows;
  }, [materials, selectedCat, statusFilter, search]);

  // Status counts (across the current category tab, regardless of filter).
  const statusCounts = useMemo(() => {
    const m = { catalog: 0, draft: 0, archived: 0 };
    const pool =
      selectedCat === ALL_TAB
        ? materials
        : materials.filter((x) => x.category_code === selectedCat);
    for (const x of pool) m[x.status] = (m[x.status] ?? 0) + 1;
    return m;
  }, [materials, selectedCat]);

  // ---- adaptive JSONB columns for the current tab --------------------------
  const propertyCols = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of visible) {
      for (const k of Object.keys(m.properties as Record<string, unknown>)) {
        const v = (m.properties as Record<string, unknown>)[k];
        if (v == null || v === "") continue;
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
    }
    // Show keys that appear in ≥1 material; sort by frequency desc, then name asc.
    return [...counts.entries()]
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([k]) => k);
  }, [visible]);

  // Stats for header
  const counts = useMemo(() => {
    const byCat = new Map<string, number>();
    for (const m of materials) {
      byCat.set(m.category_code, (byCat.get(m.category_code) ?? 0) + 1);
    }
    return byCat;
  }, [materials]);

  const selected = useMemo(
    () => materials.find((m) => m.id === selectedId) ?? null,
    [materials, selectedId],
  );
  const selectedImages = selectedId ? imagesIndex[selectedId] ?? [] : [];

  async function handleCreate() {
    if (selectedCat === ALL_TAB) {
      setError("새 자재는 카테고리 탭을 먼저 선택하세요.");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const id = await createMaterial(selectedCat);
      router.refresh();
      setSelectedId(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "생성 실패");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Category tab strip */}
      <div className="border-b border-line-2 bg-concrete-1 px-3 flex items-center overflow-x-auto">
        <TabButton
          label={`ALL (${materials.length})`}
          active={selectedCat === ALL_TAB}
          onClick={() => {
            setSelectedCat(ALL_TAB);
            setSelectedId(null);
          }}
        />
        {categories.map((c) => {
          const n = counts.get(c.code) ?? 0;
          return (
            <TabButton
              key={c.code}
              label={`${c.code} · ${c.name_en} (${n})`}
              active={selectedCat === c.code}
              onClick={() => {
                setSelectedCat(c.code);
                setSelectedId(null);
              }}
            />
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="border-b border-line-2 bg-concrete-0 px-3 py-2 flex items-center gap-2 flex-wrap">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="검색 (UID, brand, code, description)…"
          className="flex-1 max-w-sm bg-concrete-1 border border-line-2 focus:border-hivis outline-none px-3 py-1.5 font-mono text-[11px] text-text-0"
        />

        {/* Status filter chips */}
        <div className="flex">
          {STATUS_FILTERS.map((s) => {
            const n =
              s.value === "ALL"
                ? statusCounts.catalog +
                  statusCounts.draft +
                  statusCounts.archived
                : statusCounts[s.value];
            const active = statusFilter === s.value;
            return (
              <button
                key={s.value}
                onClick={() => setStatusFilter(s.value)}
                className={[
                  "font-mono text-[10px] uppercase tracking-widest px-2 py-1 border-y border-r border-line-2 first:border-l whitespace-nowrap",
                  active
                    ? "bg-hivis-soft text-hivis border-hivis-border"
                    : "text-text-3 hover:text-text-1",
                ].join(" ")}
              >
                {s.label} {n}
              </button>
            );
          })}
        </div>

        <span className="font-mono text-[11px] text-text-3">
          {visible.length}/{materials.length}
        </span>
        <div className="flex-1" />
        {error && (
          <span className="font-mono text-[11px] text-alert">{error}</span>
        )}
        <a
          href="/api/export/materials"
          className="font-mono text-[11px] text-hivis hover:underline border border-line-2 px-3 py-1.5"
          title="Materials xlsx (시트 양식 보존)"
        >
          ↓ EXPORT XLSX
        </a>
        <button
          onClick={handleCreate}
          disabled={creating || selectedCat === ALL_TAB}
          className="bg-hivis text-concrete-0 font-mono text-[11px] font-bold tracking-widest px-3 py-1.5 hover:brightness-110 disabled:opacity-40"
          title={
            selectedCat === ALL_TAB
              ? "카테고리 탭을 먼저 선택하세요"
              : `${selectedCat} 카테고리에 새 자재 추가`
          }
        >
          {creating ? "생성 중…" : `+ NEW · ${selectedCat === ALL_TAB ? "?" : selectedCat}`}
        </button>
      </div>

      {/* Body: sheet | detail */}
      <div className="flex-1 grid grid-cols-[1fr_420px] min-h-0">
        {/* Sheet */}
        <div className="overflow-auto bg-concrete-0">
          <table className="w-full text-[11px] font-mono border-collapse">
            <thead className="sticky top-0 bg-concrete-1 border-b border-line-2 z-10">
              <tr>
                <th className="px-3 py-2 text-left text-[10px] uppercase tracking-widest text-text-4 font-medium border-r border-line-2 w-12">
                  IMG
                </th>
                <th className="px-3 py-2 text-left text-[10px] uppercase tracking-widest text-text-4 font-medium border-r border-line-2">
                  UID
                </th>
                <th className="px-3 py-2 text-left text-[10px] uppercase tracking-widest text-text-4 font-medium border-r border-line-2">
                  Brand
                </th>
                <th className="px-3 py-2 text-left text-[10px] uppercase tracking-widest text-text-4 font-medium border-r border-line-2">
                  Code
                </th>
                <th className="px-3 py-2 text-left text-[10px] uppercase tracking-widest text-text-4 font-medium border-r border-line-2">
                  Description
                </th>
                {propertyCols.map((k) => (
                  <th
                    key={k}
                    className="px-3 py-2 text-left text-[10px] uppercase tracking-widest text-text-4 font-medium border-r border-line-2 whitespace-nowrap"
                  >
                    {humanizeKey(k)}
                  </th>
                ))}
                <th className="px-3 py-2 text-left text-[10px] uppercase tracking-widest text-text-4 font-medium border-r border-line-2 whitespace-nowrap">
                  Unit
                </th>
                <th className="px-3 py-2 text-right text-[10px] uppercase tracking-widest text-text-4 font-medium border-r border-line-2 whitespace-nowrap">
                  Internal
                </th>
                <th className="px-3 py-2 text-right text-[10px] uppercase tracking-widest text-text-4 font-medium border-r border-line-2 whitespace-nowrap">
                  +%
                </th>
                <th className="px-3 py-2 text-right text-[10px] uppercase tracking-widest text-text-4 font-medium border-r border-line-2 whitespace-nowrap">
                  Public
                </th>
                <th className="px-3 py-2 text-left text-[10px] uppercase tracking-widest text-text-4 font-medium border-r border-line-2 whitespace-nowrap">
                  Grade
                </th>
                <th className="px-3 py-2 text-left text-[10px] uppercase tracking-widest text-text-4 font-medium border-r border-line-2 whitespace-nowrap">
                  Status
                </th>
                <th className="px-3 py-2 text-left text-[10px] uppercase tracking-widest text-text-4 font-medium whitespace-nowrap">
                  Created
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((m) => {
                const isSel = m.id === selectedId;
                const imgUrl = publicImageUrl(m.main_image_path);
                return (
                  <tr
                    key={m.id}
                    onClick={() => setSelectedId(m.id)}
                    className={[
                      "cursor-pointer border-b border-line-1",
                      isSel
                        ? "bg-concrete-2"
                        : "hover:bg-concrete-1",
                    ].join(" ")}
                  >
                    <td className="px-2 py-1 border-r border-line-1 align-middle">
                      {imgUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={imgUrl}
                          alt=""
                          className="w-8 h-8 object-cover bg-concrete-2"
                        />
                      ) : (
                        <div className="w-8 h-8 bg-concrete-2 border border-line-1" />
                      )}
                    </td>
                    <td className="px-3 py-1 border-r border-line-1 text-hivis">
                      {m.catalog_uid}
                    </td>
                    <td className="px-3 py-1 border-r border-line-1 text-text-1">
                      {m.brand_name ?? "—"}
                    </td>
                    <td className="px-3 py-1 border-r border-line-1 text-text-1">
                      {m.code ?? "—"}
                    </td>
                    <td className="px-3 py-1 border-r border-line-1 text-text-0 max-w-[280px] truncate">
                      {m.description ?? "—"}
                    </td>
                    {propertyCols.map((k) => {
                      const v = (m.properties as Record<string, unknown>)[k];
                      const text = v == null || v === "" ? "—" : String(v);
                      return (
                        <td
                          key={k}
                          className="px-3 py-1 border-r border-line-1 text-text-1 whitespace-nowrap"
                        >
                          {text}
                        </td>
                      );
                    })}
                    <td className="px-3 py-1 border-r border-line-1 text-text-1">
                      {m.default_unit_display ?? m.default_unit_code ?? "—"}
                    </td>
                    <td className="px-3 py-1 border-r border-line-1 text-right text-text-1">
                      {formatVND(m.internal_price_vnd)}
                    </td>
                    <td className="px-3 py-1 border-r border-line-1 text-right text-text-3">
                      {m.markup_percent ? `+${m.markup_percent}` : "—"}
                    </td>
                    <td className="px-3 py-1 border-r border-line-1 text-right text-hivis font-bold">
                      {formatVND(m.public_price_vnd)}
                    </td>
                    <td className="px-3 py-1 border-r border-line-1 text-text-1">
                      {m.default_grade ?? "—"}
                    </td>
                    <td className="px-3 py-1 border-r border-line-1">
                      <span
                        className={[
                          "inline-block text-[9px] uppercase tracking-widest px-1.5 py-0.5 border",
                          m.status === "draft"
                            ? "border-caution/60 text-caution"
                            : m.status === "archived"
                              ? "border-line-3 text-text-3"
                              : "border-ok/40 text-ok",
                        ].join(" ")}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="px-3 py-1 text-text-3 whitespace-nowrap">
                      {formatDate(m.created_at)}
                    </td>
                  </tr>
                );
              })}
              {visible.length === 0 && (
                <tr>
                  <td
                    colSpan={9 + propertyCols.length}
                    className="px-4 py-12 text-center text-text-3"
                  >
                    조건에 맞는 자재가 없습니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Detail pane */}
        <aside className="border-l border-line-2 bg-concrete-1 overflow-y-auto">
          {selected ? (
            <MaterialDetailPane
              key={selected.id}
              material={selected}
              brands={brands}
              units={units}
              images={selectedImages}
            />
          ) : (
            <div className="p-6 text-center">
              <div className="font-mono text-[10px] uppercase tracking-widest text-text-4 mb-2">
                선택된 자재 없음
              </div>
              <p className="text-[11px] text-text-3">
                좌측 시트에서 자재 행을 클릭하면 이곳에서 편집할 수 있습니다.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function TabButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={[
        "font-mono text-[10px] uppercase tracking-widest px-3 py-2 border-b-2 whitespace-nowrap",
        active
          ? "text-text-0 border-hivis"
          : "text-text-3 hover:text-text-1 border-transparent",
      ].join(" ")}
    >
      {label}
    </button>
  );
}

