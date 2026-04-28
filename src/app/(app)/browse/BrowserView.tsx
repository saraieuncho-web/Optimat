"use client";

import { useMemo, useState } from "react";
import type { BoqItemRow, Category, MaterialRow } from "@/types/db";

interface Props {
  materials: MaterialRow[];
  categories: Category[];
  boqItems: BoqItemRow[];
}

const formatVND = (v: number | null | undefined) =>
  v == null ? "—" : new Intl.NumberFormat("en-US").format(v);

const formatNum = (v: number | null | undefined) =>
  v == null
    ? "—"
    : new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(v);

export function BrowserView({ materials, categories, boqItems }: Props) {
  const [selectedCat, setSelectedCat] = useState<string>("all");
  const [selectedBrand, setSelectedBrand] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [maxPrice, setMaxPrice] = useState<number>(Number.MAX_SAFE_INTEGER);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const brands = useMemo(() => {
    const set = new Set<string>();
    for (const m of materials) {
      if (m.brand_name) set.add(m.brand_name);
    }
    return [...set].sort();
  }, [materials]);

  const priceCeiling = useMemo(() => {
    let max = 0;
    for (const m of materials) {
      if (m.default_unit_price_vnd && m.default_unit_price_vnd > max) {
        max = m.default_unit_price_vnd;
      }
    }
    return Math.ceil(max / 1_000_000) * 1_000_000 || 50_000_000;
  }, [materials]);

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return materials.filter((m) => {
      if (selectedCat !== "all" && m.category_code !== selectedCat) return false;
      if (selectedBrand !== "all" && m.brand_name !== selectedBrand) return false;
      if (m.default_unit_price_vnd != null && m.default_unit_price_vnd > maxPrice) return false;
      if (q) {
        const hay =
          `${m.catalog_uid} ${m.code ?? ""} ${m.brand_name ?? ""} ${m.description ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [materials, selectedCat, selectedBrand, maxPrice, search]);

  const selected = selectedId
    ? materials.find((m) => m.id === selectedId) ?? null
    : null;
  const selectedBoqs = selected ? boqByMaterial.get(selected.id) ?? [] : [];

  // Categories with at least one material
  const catCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of materials) m.set(x.category_code, (m.get(x.category_code) ?? 0) + 1);
    return m;
  }, [materials]);

  return (
    <div className="grid grid-cols-[240px_1fr_400px] flex-1 min-w-0">
      {/* ========== FILTERS ========== */}
      <aside className="bg-concrete-1 border-r border-line-2 p-4 overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs text-text-2 font-medium">Filters</span>
          <button
            onClick={() => {
              setSelectedCat("all");
              setSelectedBrand("all");
              setSearch("");
              setMaxPrice(Number.MAX_SAFE_INTEGER);
            }}
            className="text-[10px] font-mono text-text-3 hover:text-hivis"
          >
            Reset all
          </button>
        </div>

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

        <FilterGroup title="Brand" count={brands.length}>
          <Chip
            active={selectedBrand === "all"}
            onClick={() => setSelectedBrand("all")}
            label="All"
          />
          {brands.map((b) => (
            <Chip
              key={b}
              active={selectedBrand === b}
              onClick={() => setSelectedBrand(b)}
              label={b}
            />
          ))}
        </FilterGroup>

        <div className="mb-4">
          <div className="text-[10px] text-text-4 uppercase tracking-widest mb-1.5 font-medium flex items-center gap-2">
            Max Price
            <span className="text-text-3 normal-case tracking-normal font-mono">VND</span>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <input
              type="range"
              min={0}
              max={priceCeiling}
              step={Math.max(100_000, Math.round(priceCeiling / 100))}
              value={maxPrice === Number.MAX_SAFE_INTEGER ? priceCeiling : maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="flex-1 h-0.5 bg-concrete-3 outline-none accent-hivis"
            />
            <span className="font-mono text-[11px] text-text-2 min-w-[60px] text-right">
              {formatVND(maxPrice === Number.MAX_SAFE_INTEGER ? priceCeiling : maxPrice)}
            </span>
          </div>
        </div>
      </aside>

      {/* ========== BROWSE ========== */}
      <section className="flex flex-col min-w-0">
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

        <div className="flex-1 overflow-y-auto p-4">
          {filtered.length === 0 ? (
            <div className="text-text-3 text-sm text-center mt-20">
              No materials match the current filters.
            </div>
          ) : (
            <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
              {filtered.map((m) => (
                <Card
                  key={m.id}
                  m={m}
                  active={selectedId === m.id}
                  onClick={() => setSelectedId(m.id)}
                  boqCount={(boqByMaterial.get(m.id) ?? []).length}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ========== DETAIL ========== */}
      <aside className="bg-concrete-1 border-l border-line-2 overflow-y-auto">
        {selected ? <DetailPane m={selected} boqs={selectedBoqs} /> : <DetailEmpty />}
      </aside>
    </div>
  );
}

// ============================================================
// Subcomponents
// ============================================================

function FilterGroup({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-4">
      <div className="text-[10px] text-text-4 uppercase tracking-widest mb-1.5 font-medium flex items-center gap-2">
        {title}
        {count != null && (
          <span className="text-text-3 normal-case tracking-normal font-mono">{count}</span>
        )}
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

function Card({
  m,
  active,
  onClick,
  boqCount,
}: {
  m: MaterialRow;
  active: boolean;
  onClick: () => void;
  boqCount: number;
}) {
  const props = m.properties as Record<string, unknown>;
  const size = typeof props.size_mm === "string" ? props.size_mm : null;
  const material = typeof props.material === "string" ? props.material : null;

  return (
    <button
      onClick={onClick}
      className={[
        "text-left p-3 border bg-concrete-1 hover:bg-concrete-2 transition-colors flex flex-col gap-2",
        active ? "border-hivis ring-1 ring-hivis" : "border-line-2",
      ].join(" ")}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] text-hivis tracking-widest font-bold">
          {m.catalog_uid}
        </span>
        <span className="text-[9px] font-mono text-text-3 px-1.5 py-0.5 border border-line-2 uppercase">
          {m.category_name_en}
        </span>
      </div>

      <div className="h-20 bg-concrete-3 border border-line-2 grid place-items-center relative">
        <span className="font-display text-3xl text-text-3 font-bold">
          {m.category_code}
        </span>
        {boqCount > 0 && (
          <span
            className="absolute top-1 right-1 text-[9px] font-mono text-caution px-1 border border-caution/40 bg-caution-soft"
            title={`Used in ${boqCount} BOQ entr${boqCount === 1 ? "y" : "ies"}`}
          >
            {boqCount}× BOQ
          </span>
        )}
      </div>

      <div className="text-xs text-text-1 leading-tight line-clamp-2">
        {m.description ?? "(no description)"}
      </div>

      {(size || material) && (
        <div className="text-[10px] font-mono text-text-3 flex gap-2">
          {size && <span>{size}</span>}
          {material && <span>{material}</span>}
        </div>
      )}

      <div className="flex items-baseline justify-between mt-auto pt-1 border-t border-line-2">
        <span className="text-[10px] font-mono text-text-3 truncate">
          {m.brand_name ?? "—"}
        </span>
        <span className="font-mono text-xs text-text-0 whitespace-nowrap">
          {formatVND(m.default_unit_price_vnd)}
          <span className="text-text-3 ml-1">{m.default_unit_display ?? ""}</span>
        </span>
      </div>
    </button>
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

  return (
    <div className="p-5">
      {/* Header */}
      <div className="font-mono text-[11px] text-hivis tracking-widest mb-1">
        {m.catalog_uid}
      </div>
      <div className="font-display text-xl text-text-0 leading-tight mb-1">
        {m.description ?? "(no description)"}
      </div>
      <div className="text-xs text-text-2 mb-5">
        {m.category_name_en}
        {m.category_name_ko ? ` · ${m.category_name_ko}` : ""}
        {m.brand_name ? ` · ${m.brand_name}` : ""}
      </div>

      {/* Catalog block */}
      <Section title="Catalog">
        <KV k="Category" v={`${m.category_code} · ${m.category_name_en}`} />
        <KV k="Serial" v={m.serial} />
        <KV k="Brand" v={m.brand_name ?? "—"} />
        <KV k="Code" v={m.code ?? "—"} />
        <KV k="Grade" v={m.default_grade ?? "—"} />
        <KV k="Version" v={m.version} />
        <KV
          k="Default Unit"
          v={m.default_unit_display ? `${m.default_unit_display} (${m.default_unit_code})` : "—"}
        />
        <KV
          k="Default Price"
          v={
            m.default_unit_price_vnd != null
              ? `${formatVND(m.default_unit_price_vnd)} VND${m.default_unit_display ? ` / ${m.default_unit_display}` : ""}`
              : "—"
          }
        />
      </Section>

      {/* Properties (JSONB — generic key/value) */}
      {propsKeys.length > 0 && (
        <Section title={`Properties (${propsKeys.length})`}>
          {propsKeys.map((k) => (
            <KV key={k} k={k} v={String(props[k])} mono />
          ))}
        </Section>
      )}

      {/* BOQ Usage — every project context this material was used in */}
      <Section title={`BOQ Usage (${boqs.length})`}>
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
      </Section>

      {/* Identity / debug block */}
      <Section title="Identity">
        <div className="text-[10px] font-mono text-text-3 leading-relaxed break-all bg-concrete-0 border border-line-2 p-2">
          cat: {m.category_code}<br />
          serial: {m.serial}<br />
          version: {m.version}<br />
          id: {m.id}
        </div>
      </Section>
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

      {/* Quantity / Unit Price / Line Total */}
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
          <div className="text-hivis text-[8px] uppercase tracking-widest">Line</div>
          <div className="text-text-0 font-bold">
            {lineTotal > 0 ? formatVND(lineTotal) : "—"}
          </div>
        </div>
      </div>

      {/* Optional textual fields — show only if present */}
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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-5">
      <div className="text-[10px] text-text-4 uppercase tracking-widest mb-2 font-medium">
        {title}
      </div>
      {children}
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
