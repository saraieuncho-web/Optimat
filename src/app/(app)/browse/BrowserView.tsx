"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type {
  BoqItemRow,
  Category,
  MaterialRow,
  MaterialStatus,
  Profile,
} from "@/types/db";
import { publicImageUrl } from "@/lib/storage";
import { createCandidate } from "./actions";

const COMPARE_LIMIT = 4;
const PAGE_SIZE = 12;

interface Props {
  materials: MaterialRow[];
  categories: Category[];
  boqItems: BoqItemRow[];
  profile: Profile | null;
}

// Snake_case → human label, with manual overrides.
const KEY_LABELS: Record<string, string> = {
  size_mm: "Size (mm)",
  material: "Material",
  _brand: "Brand",
};
const humanizeKey = (k: string): string =>
  KEY_LABELS[k] ??
  k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

interface SubFilter {
  key: string;        // JSONB key, or "_brand" for brand fallback
  label: string;
  values: string[];   // distinct, sorted
}

const formatVND = (v: number | null | undefined) =>
  v == null ? "—" : new Intl.NumberFormat("en-US").format(v);

const formatNum = (v: number | null | undefined) =>
  v == null
    ? "—"
    : new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(v);

export function BrowserView({ materials, categories, boqItems, profile }: Props) {
  const router = useRouter();
  const [selectedCat, setSelectedCat] = useState<string>("all");
  const [selections, setSelections] = useState<Record<string, Set<string>>>({});
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tray, setTray] = useState<string[]>([]);
  const [includeDrafts, setIncludeDrafts] = useState(false);
  const [candidateError, setCandidateError] = useState<string | null>(null);
  const canCreateCandidate =
    profile?.role === "admin" || profile?.role === "editor";

  async function handleCreateCandidate(category_code: string) {
    setCandidateError(null);
    const r = await createCandidate(category_code);
    if ("error" in r) {
      setCandidateError(r.error);
      return;
    }
    // Show the freshly minted draft and add it to the compare tray.
    setIncludeDrafts(true);
    setSelectedCat(category_code);
    setSelectedId(r.id);
    setTray((prev) =>
      prev.includes(r.id) || prev.length >= COMPARE_LIMIT ? prev : [...prev, r.id],
    );
    router.refresh();
  }

  function toggleTray(id: string) {
    setTray((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= COMPARE_LIMIT) return prev;
      return [...prev, id];
    });
  }
  function clearTray() {
    setTray([]);
  }
  function compareNow() {
    if (tray.length < 1) return;
    router.push(`/compare?ids=${tray.join(",")}`);
  }

  // Index BOQ items by material for O(1) lookup.
  const boqByMaterial = useMemo(() => {
    const map = new Map<string, BoqItemRow[]>();
    for (const b of boqItems) {
      const arr = map.get(b.material_id) ?? [];
      arr.push(b);
      map.set(b.material_id, arr);
    }
    return map;
  }, [boqItems]);

  // Apply status filter first — by default the public-facing browse only shows
  // 'catalog' status. Editors can opt into seeing 'draft' candidates via toggle.
  const statusVisible = useMemo(() => {
    return materials.filter((m) => {
      if (m.status === "archived") return false;
      if (m.status === "draft" && !includeDrafts) return false;
      return true;
    });
  }, [materials, includeDrafts]);

  // Materials in the currently selected category (cheap pre-filter).
  const inCategory = useMemo(
    () =>
      selectedCat === "all"
        ? statusVisible
        : statusVisible.filter((m) => m.category_code === selectedCat),
    [statusVisible, selectedCat],
  );

  // Counts for the status toggle label.
  const draftCount = useMemo(
    () =>
      materials.filter(
        (m) =>
          m.status === "draft" &&
          (selectedCat === "all" || m.category_code === selectedCat),
      ).length,
    [materials, selectedCat],
  );

  // ─────────────────────────────────────────────────────────────────
  // Adaptive sub-filters: scan JSONB property keys with variety,
  // and fall back to brand if no JSONB property is useful.
  // Only shown when a specific category is selected.
  // ─────────────────────────────────────────────────────────────────
  const subFilters: SubFilter[] = useMemo(() => {
    if (selectedCat === "all" || inCategory.length === 0) return [];

    const candidates: SubFilter[] = [];

    // 1) JSONB property keys with ≥ 2 distinct non-empty values
    const propKeys = new Set<string>();
    for (const m of inCategory) {
      for (const k of Object.keys(m.properties as Record<string, unknown>)) {
        propKeys.add(k);
      }
    }
    for (const key of [...propKeys].sort()) {
      const values = new Set<string>();
      for (const m of inCategory) {
        const v = (m.properties as Record<string, unknown>)[key];
        if (v != null && String(v).trim() !== "") values.add(String(v));
      }
      if (values.size >= 2) {
        candidates.push({
          key,
          label: humanizeKey(key),
          values: [...values].sort(),
        });
      }
    }

    // 2) Brand fallback when nothing above qualified.
    if (candidates.length === 0) {
      const brandValues = new Set<string>();
      for (const m of inCategory) {
        if (m.brand_name) brandValues.add(m.brand_name);
      }
      if (brandValues.size >= 2) {
        candidates.push({
          key: "_brand",
          label: "Brand",
          values: [...brandValues].sort(),
        });
      }
    }

    return candidates;
  }, [inCategory, selectedCat]);

  // Reset sub-filter selections whenever category or available filters change.
  useEffect(() => {
    setSelections({});
  }, [selectedCat]);

  // Pagination — reset to first page whenever the result set changes.
  const [page, setPage] = useState(1);

  // Apply category + sub-filters + search.
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inCategory.filter((m) => {
      // Sub-filter checks (multi-select within group → OR; across groups → AND)
      for (const [key, selectedSet] of Object.entries(selections)) {
        if (selectedSet.size === 0) continue;
        const value =
          key === "_brand"
            ? m.brand_name
            : (() => {
                const v = (m.properties as Record<string, unknown>)[key];
                return v == null || v === "" ? null : String(v);
              })();
        if (!value || !selectedSet.has(value)) return false;
      }

      if (q) {
        const hay =
          `${m.catalog_uid} ${m.code ?? ""} ${m.brand_name ?? ""} ${m.description ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [inCategory, selections, search]);

  const selected = selectedId
    ? materials.find((m) => m.id === selectedId) ?? null
    : null;
  const selectedBoqs = selected ? boqByMaterial.get(selected.id) ?? [] : [];

  const catCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of statusVisible)
      m.set(x.category_code, (m.get(x.category_code) ?? 0) + 1);
    return m;
  }, [statusVisible]);

  function toggleValue(key: string, value: string) {
    setSelections((prev) => {
      const cur = new Set(prev[key] ?? []);
      if (cur.has(value)) cur.delete(value);
      else cur.add(value);
      return { ...prev, [key]: cur };
    });
  }

  function clearGroup(key: string) {
    setSelections((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  // ─────────────────────────────────────────────────────────────────
  // Summary metrics for the bottom-of-sidebar panel.
  // ─────────────────────────────────────────────────────────────────
  const activeFilterCount =
    (selectedCat !== "all" ? 1 : 0) +
    (search.trim() ? 1 : 0) +
    (includeDrafts ? 1 : 0) +
    Object.values(selections).reduce((acc, set) => acc + set.size, 0);

  const priceRange = useMemo(() => {
    const xs = filtered
      .map((m) => m.public_price_vnd)
      .filter((v): v is number => v != null && Number(v) > 0);
    if (xs.length === 0) return null;
    return { min: Math.min(...xs), max: Math.max(...xs) };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  useEffect(() => {
    // If filters narrow the list and the current page no longer exists, jump back.
    if (safePage !== page) setPage(safePage);
  }, [safePage, page]);
  // Reset to page 1 whenever the visible set or its length changes.
  useEffect(() => {
    setPage(1);
  }, [selectedCat, search, includeDrafts, selections]);

  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageEnd = pageStart + PAGE_SIZE;
  const pageRows = filtered.slice(pageStart, pageEnd);

  return (
    <div className="grid grid-cols-[240px_1fr_400px] flex-1 min-w-0 h-[calc(100vh-3.5rem)] overflow-hidden">
      {/* ========== FILTERS ========== */}
      <aside className="bg-concrete-1 border-r border-line-2 overflow-y-auto min-h-0">
        <div className="p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs text-text-2 font-medium">Filters</span>
          <button
            onClick={() => {
              setSelectedCat("all");
              setSelections({});
              setSearch("");
              setIncludeDrafts(false);
            }}
            className="text-[10px] font-mono text-text-3 hover:text-hivis"
          >
            Reset all
          </button>
        </div>

        {canCreateCandidate && (
          <div className="mb-4 border border-line-2 bg-concrete-0 p-2.5">
            <div className="text-[10px] text-text-4 uppercase tracking-widest font-medium mb-2">
              새 후보 자재 등록
            </div>
            <div className="flex flex-wrap gap-1">
              {categories.map((c) => (
                <button
                  key={c.code}
                  onClick={() => handleCreateCandidate(c.code)}
                  title={`${c.name_en} 카테고리에 빈 draft 추가`}
                  className="text-[10px] font-mono px-1.5 py-0.5 border border-line-2 text-text-2 hover:text-hivis hover:border-hivis-border"
                >
                  + {c.code}
                </button>
              ))}
            </div>
            {candidateError && (
              <div className="mt-2 text-[10px] font-mono text-alert break-words">
                {candidateError}
              </div>
            )}
            <p className="mt-2 text-[9px] font-mono text-text-4 leading-snug">
              draft 으로 즉시 생성 → 우측에서 입력 → 비교 가능
            </p>
          </div>
        )}

        {(canCreateCandidate || draftCount > 0) && (
          <FilterGroup title="Status">
            <Chip
              active={!includeDrafts}
              onClick={() => setIncludeDrafts(false)}
              label="catalog only"
            />
            <Chip
              active={includeDrafts}
              onClick={() => setIncludeDrafts(true)}
              label={`+ drafts ${draftCount}`}
            />
          </FilterGroup>
        )}

        <FilterGroup title="Category" count={categories.length}>
          <Chip
            active={selectedCat === "all"}
            onClick={() => setSelectedCat("all")}
            label="All"
          />
          {categories
            .filter((c) => (catCounts.get(c.code) ?? 0) > 0)
            .map((c) => (
              <Chip
                key={c.code}
                active={selectedCat === c.code}
                onClick={() => setSelectedCat(c.code)}
                label={`${c.code} ${catCounts.get(c.code) ?? 0}`}
                title={c.name_en}
              />
            ))}
        </FilterGroup>

        {/* Adaptive sub-filters — JSONB props w/ variety, or brand fallback */}
        {subFilters.map((f) => {
          const selectedSet = selections[f.key] ?? new Set<string>();
          return (
            <FilterGroup
              key={f.key}
              title={f.label}
              count={f.values.length}
              right={
                selectedSet.size > 0 ? (
                  <button
                    onClick={() => clearGroup(f.key)}
                    className="text-[9px] font-mono text-text-3 hover:text-hivis"
                  >
                    clear
                  </button>
                ) : null
              }
            >
              {f.values.map((v) => (
                <Chip
                  key={v}
                  active={selectedSet.has(v)}
                  onClick={() => toggleValue(f.key, v)}
                  label={v}
                />
              ))}
            </FilterGroup>
          );
        })}

        {/* ========== SUMMARY (inline, follows last filter) ========== */}
        <div className="mt-6 pt-3 border-t border-line-2 text-[10px] font-mono space-y-1.5">
          <div className="text-text-4 uppercase tracking-widest text-[9px] font-medium mb-1">
            Summary
          </div>
          <div className="flex justify-between items-center">
            <span className="text-text-3">Active filters</span>
            <span
              className={[
                "px-1.5 border",
                activeFilterCount > 0
                  ? "text-hivis border-hivis-border bg-hivis-soft"
                  : "text-text-3 border-line-2",
              ].join(" ")}
            >
              {activeFilterCount}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-text-3">Results</span>
            <span className="text-text-1">
              <span className="text-text-0 font-bold">{filtered.length}</span>
              <span className="text-text-3"> / {materials.length}</span>
            </span>
          </div>
          <div className="pt-1.5 border-t border-line-1">
            <div className="text-text-3 mb-0.5">Price range</div>
            <div className="text-text-1 leading-tight">
              {priceRange ? (
                <>
                  <span className="text-text-0">{formatVND(priceRange.min)}</span>
                  <span className="text-text-3 mx-1">~</span>
                  <span className="text-text-0">{formatVND(priceRange.max)}</span>
                  <span className="text-text-4 ml-1 text-[9px]">VND</span>
                </>
              ) : (
                <span className="text-text-3">—</span>
              )}
            </div>
          </div>
        </div>
        </div>
      </aside>

      {/* ========== BROWSE ========== */}
      <section className="flex flex-col min-w-0 min-h-0 overflow-hidden">
        <div className="h-12 flex items-center px-4 border-b border-line-2 gap-3 bg-concrete-1">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search UID, code, brand, description..."
            className="flex-1 bg-concrete-0 border border-line-2 px-3 py-1.5 text-xs text-text-1 placeholder:text-text-3 focus:outline-none focus:border-hivis-border"
          />
          <div className="text-[11px] font-mono text-text-2">
            <span className="text-text-0 font-bold">{filtered.length}</span> / {materials.length} results
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="text-text-3 text-sm text-center mt-20">
              No materials match the current filters.
            </div>
          ) : (
            <ul className="divide-y divide-line-1">
              {pageRows.map((m) => (
                <ListRow
                  key={m.id}
                  m={m}
                  active={selectedId === m.id}
                  inTray={tray.includes(m.id)}
                  trayFull={tray.length >= COMPARE_LIMIT}
                  onClick={() => setSelectedId(m.id)}
                  onToggleTray={() => toggleTray(m.id)}
                />
              ))}
            </ul>
          )}
        </div>

        {/* ========== PAGINATION FOOTER ========== */}
        {filtered.length > 0 && (
          <div className="h-11 flex items-center justify-between px-4 border-t border-line-2 bg-concrete-1 font-mono text-[11px] text-text-2">
            <span className="text-text-3">
              showing{" "}
              <span className="text-text-1">
                {pageStart + 1}–{Math.min(pageEnd, filtered.length)}
              </span>{" "}
              of {filtered.length}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage(1)}
                disabled={safePage === 1}
                className="px-2 py-1 border border-line-2 disabled:opacity-30 hover:text-hivis hover:border-hivis-border"
                title="First page"
              >
                «
              </button>
              <button
                onClick={() => setPage(safePage - 1)}
                disabled={safePage === 1}
                className="px-2 py-1 border border-line-2 disabled:opacity-30 hover:text-hivis hover:border-hivis-border"
                title="Previous page"
              >
                ‹
              </button>
              <span className="px-3 text-text-1">
                <span className="text-text-0 font-bold">{safePage}</span>
                <span className="text-text-3"> / {totalPages}</span>
              </span>
              <button
                onClick={() => setPage(safePage + 1)}
                disabled={safePage === totalPages}
                className="px-2 py-1 border border-line-2 disabled:opacity-30 hover:text-hivis hover:border-hivis-border"
                title="Next page"
              >
                ›
              </button>
              <button
                onClick={() => setPage(totalPages)}
                disabled={safePage === totalPages}
                className="px-2 py-1 border border-line-2 disabled:opacity-30 hover:text-hivis hover:border-hivis-border"
                title="Last page"
              >
                »
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ========== DETAIL ==========
          Self-contained scroller so the rail / filter panel / card grid each
          scroll independently. */}
      <aside className="bg-concrete-1 border-l border-line-2 overflow-y-auto min-h-0">
        {selected ? <DetailPane m={selected} boqs={selectedBoqs} /> : <DetailEmpty />}
      </aside>

      {/* ========== COMPARE TRAY (floating bottom bar) ========== */}
      {tray.length > 0 && (
        <CompareTray
          materials={materials}
          ids={tray}
          onRemove={toggleTray}
          onClear={clearTray}
          onCompare={compareNow}
        />
      )}
    </div>
  );
}

// ============================================================
// Subcomponents
// ============================================================

function FilterGroup({
  title,
  count,
  right,
  children,
}: {
  title: string;
  count?: number;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-4">
      <div className="text-[10px] text-text-4 uppercase tracking-widest mb-1.5 font-medium flex items-center gap-2">
        {title}
        {count != null && (
          <span className="text-text-3 normal-case tracking-normal font-mono">{count}</span>
        )}
        {right != null && <span className="ml-auto">{right}</span>}
      </div>
      <div className="flex flex-wrap gap-1">{children}</div>
    </div>
  );
}

function Chip({
  label,
  active,
  onClick,
  title,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={[
        "text-[11px] px-2 py-0.5 border cursor-pointer select-none transition-colors",
        active
          ? "bg-hivis-soft text-hivis border-hivis-border"
          : "bg-concrete-2 border-line-2 text-text-2 hover:bg-concrete-3 hover:text-text-1",
      ].join(" ")}
    >
      {label}
    </button>
  );
}

function ListRow({
  m,
  active,
  inTray,
  trayFull,
  onClick,
  onToggleTray,
}: {
  m: MaterialRow;
  active: boolean;
  inTray: boolean;
  trayFull: boolean;
  onClick: () => void;
  onToggleTray: () => void;
}) {
  const props = m.properties as Record<string, unknown>;
  const size = typeof props.size_mm === "string" ? props.size_mm : null;
  const material = typeof props.material === "string" ? props.material : null;
  const type = typeof props.type === "string" ? props.type : null;

  function handleClick(e: React.MouseEvent<HTMLLIElement>) {
    if ((e.target as HTMLElement).closest("[data-tray-toggle]")) return;
    onClick();
  }
  function handleKey(e: React.KeyboardEvent<HTMLLIElement>) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick();
    }
  }

  const imgUrl = publicImageUrl(m.main_image_path);

  return (
    <li
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={handleKey}
      className={[
        "flex items-center gap-3 px-3 py-2 cursor-pointer transition-colors",
        active
          ? "bg-hivis-soft border-l-2 border-hivis"
          : "border-l-2 border-transparent hover:bg-concrete-1",
        inTray ? "ring-1 ring-caution/40 ring-inset" : "",
      ].join(" ")}
    >
      {/* Thumbnail */}
      <div className="w-12 h-12 shrink-0 bg-concrete-2 border border-line-2 grid place-items-center overflow-hidden">
        {imgUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imgUrl}
            alt={m.description ?? ""}
            className="w-full h-full object-cover"
          />
        ) : (
          <span className="font-display text-xs text-text-3 font-bold">
            {m.category_code}
          </span>
        )}
      </div>

      {/* UID */}
      <div className="w-16 shrink-0">
        <div className="font-mono text-[11px] text-hivis tracking-widest font-bold leading-tight">
          {m.catalog_uid}
        </div>
        {m.status === "draft" && (
          <div className="font-mono text-[8px] text-caution uppercase tracking-widest mt-0.5">
            draft
          </div>
        )}
      </div>

      {/* Description / type */}
      <div className="flex-1 min-w-0">
        <div className="text-[12px] text-text-0 leading-tight truncate">
          {type ?? m.description ?? "(no description)"}
        </div>
        <div className="font-mono text-[10px] text-text-3 leading-tight truncate">
          {[m.brand_name, m.code].filter(Boolean).join(" · ") || "—"}
        </div>
      </div>

      {/* Spec */}
      <div className="hidden md:block w-32 shrink-0 font-mono text-[10px] text-text-2 leading-tight truncate">
        {[size, material].filter(Boolean).join(" · ") || "—"}
      </div>

      {/* Price */}
      <div className="w-32 shrink-0 text-right font-mono text-[12px] whitespace-nowrap">
        <span className="text-text-0">{formatVND(m.public_price_vnd)}</span>
        <span className="text-text-3 ml-1">
          VND{m.default_unit_display ? `/${m.default_unit_display}` : ""}
        </span>
      </div>

      {/* Tray toggle */}
      <button
        type="button"
        data-tray-toggle
        onClick={(e) => {
          e.stopPropagation();
          if (!inTray && trayFull) return;
          onToggleTray();
        }}
        disabled={!inTray && trayFull}
        title={
          inTray
            ? "Remove from compare"
            : trayFull
              ? `Compare bay full (max ${COMPARE_LIMIT})`
              : "Add to compare"
        }
        className={[
          "w-7 h-7 shrink-0 grid place-items-center font-mono text-[13px] leading-none border transition-colors",
          inTray
            ? "bg-caution text-concrete-0 border-caution"
            : trayFull
              ? "bg-concrete-2 border-line-2 text-text-4 cursor-not-allowed"
              : "bg-concrete-2 border-line-2 text-text-2 hover:text-caution hover:border-caution/60",
        ].join(" ")}
      >
        {inTray ? "✓" : "+"}
      </button>
    </li>
  );
}

function DetailPane({ m, boqs }: { m: MaterialRow; boqs: BoqItemRow[] }) {
  const props = m.properties as Record<string, unknown>;
  const propsKeys = Object.keys(props).filter((k) => props[k] !== null && props[k] !== "");

  // Aggregate BOQ totals
  const totalsByUnit = new Map<string, { qty: number; value: number; unit: string }>();
  for (const b of boqs) {
    const unitKey = b.unit_display ?? b.unit_code ?? "—";
    const cur = totalsByUnit.get(unitKey) ?? { qty: 0, value: 0, unit: unitKey };
    cur.qty += Number(b.quantity ?? 0);
    cur.value += Number(b.quantity ?? 0) * Number(b.unit_price_vnd ?? 0);
    totalsByUnit.set(unitKey, cur);
  }

  const heroUrl = publicImageUrl(m.main_image_path);

  return (
    <div className="p-5">
      {/* Unified material card — header + catalog + properties */}
      <div className="bg-concrete-0 border border-line-2 p-4 mb-5">
        {heroUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={heroUrl}
            alt={m.description ?? ""}
            className="w-full aspect-[4/3] object-contain bg-concrete-2 border border-line-2 mb-3"
          />
        )}
        {/* Header */}
        <div className="font-mono text-[11px] text-hivis tracking-widest mb-1">
          {m.catalog_uid}
        </div>
        <div className="font-display text-xl text-text-0 leading-tight mb-1">
          {m.description ?? "(no description)"}
        </div>
        <div className="text-xs text-text-2 pb-3 mb-3 border-b border-line-2">
          {m.category_name_en}
          {m.category_name_ko ? ` · ${m.category_name_ko}` : ""}
          {m.brand_name ? ` · ${m.brand_name}` : ""}
        </div>

        {/* Catalog + properties as one continuous list */}
        <KV k="Category" v={`${m.category_code} · ${m.category_name_en}`} />
        <KV k="Serial" v={m.serial} />
        <KV k="Brand" v={m.brand_name ?? "—"} />
        <KV k="Code" v={m.code ?? "—"} />
        <KV k="Grade" v={m.default_grade ?? "—"} />
        <KV
          k="Default Unit"
          v={m.default_unit_display ? `${m.default_unit_display} (${m.default_unit_code})` : "—"}
        />
        {propsKeys.map((k) => (
          <KV key={k} k={k} v={String(props[k])} mono />
        ))}
      </div>

      {/* Project usage — header label intentionally omitted */}
      {boqs.length === 0 ? (
        <div className="text-[11px] text-text-3 italic">
          Not yet referenced by any project BOQ.
        </div>
      ) : (
        <div className="space-y-2">
          {boqs.map((b) => (
            <BoqCard key={b.id} b={b} />
          ))}
          {boqs.length > 1 && (
            <div className="border-t border-line-2 pt-2 mt-2 space-y-1">
              <div className="text-[9px] text-text-4 uppercase tracking-widest font-medium">
                Totals
              </div>
              {[...totalsByUnit.values()].map((t) => (
                <div key={t.unit} className="flex justify-between text-[11px] font-mono">
                  <span className="text-text-2">
                    Qty {t.unit}
                  </span>
                  <span className="text-text-0">{formatNum(t.qty)}</span>
                </div>
              ))}
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-text-2">Total value</span>
                <span className="text-hivis font-bold">
                  {formatVND(
                    [...totalsByUnit.values()].reduce((a, t) => a + t.value, 0),
                  )} VND
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function BoqCard({ b }: { b: BoqItemRow }) {
  const lineTotal =
    Number(b.quantity ?? 0) * Number(b.unit_price_vnd ?? 0);

  return (
    <div className="border border-line-2 bg-concrete-0 p-2.5 space-y-1.5">
      {/* Project + Full UID */}
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-display text-text-0 text-[13px] leading-tight truncate">
          {b.project_name}
        </span>
        <span className="font-mono text-[9px] text-text-4 truncate">
          {b.full_uid}
        </span>
      </div>

      {/* Quantity / Unit Price / Total Amount */}
      <div className="grid grid-cols-3 gap-1 text-[10px] font-mono">
        <div className="bg-concrete-1 border border-line-2 px-1.5 py-1">
          <div className="text-text-4 text-[8px] uppercase tracking-widest">Qty</div>
          <div className="text-text-1">
            {formatNum(b.quantity)} {b.unit_display ?? b.unit_code ?? ""}
          </div>
        </div>
        <div className="bg-concrete-1 border border-line-2 px-1.5 py-1">
          <div className="text-text-4 text-[8px] uppercase tracking-widest">Price</div>
          <div className="text-text-1">{formatVND(b.unit_price_vnd)}</div>
        </div>
        <div className="bg-hivis-soft border border-hivis-border px-1.5 py-1">
          <div className="text-hivis text-[8px] uppercase tracking-widest">Total</div>
          <div className="text-text-0 font-bold">
            {lineTotal > 0 ? formatVND(lineTotal) : "—"}
          </div>
        </div>
      </div>

      {/* Optional textual fields — show only if present */}
      {b.contract_date && (
        <KVStacked k="Contract Date" v={b.contract_date.slice(0, 10)} />
      )}
      {b.application && (
        <KVStacked k="Application" v={b.application} />
      )}
      {b.supplier_name && (
        <KVStacked k="Supplier" v={b.supplier_name} />
      )}
      {b.remarks && (
        <KVStacked k="Remarks" v={b.remarks} />
      )}
    </div>
  );
}

function KV({
  k,
  v,
  mono = false,
}: {
  k: string;
  v: string;
  mono?: boolean;
}) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-2 py-0.5 text-[11px] border-b border-line-1 last:border-b-0">
      <dt className="text-text-3 font-mono">{k}</dt>
      <dd className={`${mono ? "font-mono " : ""}text-text-1 break-words`}>{v}</dd>
    </div>
  );
}

function KVStacked({ k, v }: { k: string; v: string }) {
  return (
    <div className="text-[10px] leading-snug">
      <div className="text-text-4 uppercase tracking-widest text-[8px] font-medium">
        {k}
      </div>
      <div className="text-text-1">{v}</div>
    </div>
  );
}

function DetailEmpty() {
  return (
    <div className="h-full grid place-items-center text-text-3 text-xs text-center px-6">
      <div>
        Select a card<br />
        to view details
      </div>
    </div>
  );
}

function CompareTray({
  materials,
  ids,
  onRemove,
  onClear,
  onCompare,
}: {
  materials: MaterialRow[];
  ids: string[];
  onRemove: (id: string) => void;
  onClear: () => void;
  onCompare: () => void;
}) {
  const items = ids
    .map((id) => materials.find((m) => m.id === id))
    .filter((m): m is MaterialRow => Boolean(m));

  return (
    <div
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 bg-concrete-1 border border-line-3 shadow-2xl flex items-center gap-3 px-3 py-2"
      style={{ minWidth: 380 }}
    >
      <div className="flex flex-col items-start min-w-[80px]">
        <span className="text-[9px] text-text-4 uppercase tracking-widest font-medium leading-none">
          Compare Bay
        </span>
        <span className="font-mono text-sm text-text-0 font-bold leading-tight">
          {items.length}
          <span className="text-text-3"> / {COMPARE_LIMIT}</span>
        </span>
      </div>

      <div className="flex flex-wrap gap-1 max-w-[400px]">
        {items.map((m) => (
          <span
            key={m.id}
            className="font-mono text-[10px] bg-caution-soft border border-caution/40 text-caution px-1.5 py-0.5 flex items-center gap-1.5"
          >
            {m.catalog_uid}
            <button
              type="button"
              onClick={() => onRemove(m.id)}
              className="text-caution hover:text-text-0 leading-none"
              title="Remove"
            >
              ×
            </button>
          </span>
        ))}
      </div>

      <button
        type="button"
        onClick={onClear}
        className="text-[10px] font-mono text-text-3 hover:text-alert ml-auto px-2"
      >
        Clear
      </button>
      <button
        type="button"
        onClick={onCompare}
        disabled={items.length === 0}
        className="bg-hivis text-concrete-0 font-mono text-[11px] font-bold tracking-widest px-3 py-1.5 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        COMPARE NOW →
      </button>
    </div>
  );
}
