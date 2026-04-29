"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { BoqItemRow, MaterialRow, Profile } from "@/types/db";
import { publicImageUrl } from "@/lib/storage";

const formatVND = (v: number | null | undefined) =>
  v == null ? "—" : new Intl.NumberFormat("en-US").format(Math.round(v));
const formatNum = (v: number | null | undefined) =>
  v == null
    ? "—"
    : new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(v);
const formatDate = (s: string | null | undefined) =>
  !s ? "—" : new Date(s).toISOString().slice(0, 10);

const KEY_LABELS: Record<string, string> = {
  size_mm: "Size (mm)",
  material: "Material",
};
const humanizeKey = (k: string): string =>
  KEY_LABELS[k] ?? k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

type PriceMode = "public" | "internal";

interface Props {
  materials: MaterialRow[];
  boqByMaterial: Map<string, BoqItemRow[]>;
  profile: Profile | null;
}

export function CompareGrid({ materials, boqByMaterial, profile }: Props) {
  const canSeeInternal =
    profile?.role === "admin" || profile?.role === "editor";
  const [priceMode, setPriceMode] = useState<PriceMode>("public");
  const effectiveMode: PriceMode = canSeeInternal ? priceMode : "public";

  const priceOf = (m: MaterialRow): number | null =>
    effectiveMode === "internal" ? m.internal_price_vnd : m.public_price_vnd;
  // Union of all JSONB property keys across compared materials.
  const propertyKeys = useMemo(() => {
    const s = new Set<string>();
    for (const m of materials) {
      for (const k of Object.keys(m.properties as Record<string, unknown>)) {
        s.add(k);
      }
    }
    return [...s].sort();
  }, [materials]);

  // Per-material totals (qty by unit, total VND).
  const totals = useMemo(() => {
    return materials.map((m) => {
      const boqs = boqByMaterial.get(m.id) ?? [];
      const qtyByUnit = new Map<string, number>();
      let value = 0;
      for (const b of boqs) {
        const unit = b.unit_display ?? b.unit_code ?? "—";
        qtyByUnit.set(unit, (qtyByUnit.get(unit) ?? 0) + Number(b.quantity ?? 0));
        value += Number(b.quantity ?? 0) * Number(b.unit_price_vnd ?? 0);
      }
      return {
        boqCount: boqs.length,
        qtyByUnit,
        value,
        projects: [...new Set(boqs.map((b) => b.project_name))],
      };
    });
  }, [materials, boqByMaterial]);

  // Min/max prices (in the current mode) for highlighting.
  const prices = materials
    .map((m) => priceOf(m))
    .filter((v): v is number => v != null);
  const minPrice = prices.length > 0 ? Math.min(...prices) : null;
  const maxPrice = prices.length > 1 ? Math.max(...prices) : null;

  function priceTone(v: number | null | undefined): string {
    if (v == null) return "text-text-3";
    if (minPrice != null && v === minPrice && prices.length > 1) return "text-ok";
    if (maxPrice != null && v === maxPrice && prices.length > 1) return "text-alert";
    return "text-text-1";
  }

  // Build remove-link href that drops the given id.
  const buildRemoveHref = (idToRemove: string) => {
    const remaining = materials.filter((m) => m.id !== idToRemove).map((m) => m.id);
    return remaining.length > 0 ? `/compare?ids=${remaining.join(",")}` : "/compare";
  };

  // Column width: equal split for material columns; first column (label) is fixed.
  const colTemplate = `200px repeat(${materials.length}, minmax(180px, 1fr))`;

  return (
    <div className="flex-1 overflow-auto p-5">
      {/* Toolbar — print toggle + price mode (hidden when printing) */}
      <div
        className="mb-3 flex items-center gap-3 flex-wrap"
        data-print-hide
      >
        {canSeeInternal && (
          <div className="inline-flex border border-line-2">
            <button
              onClick={() => setPriceMode("public")}
              className={[
                "font-mono text-[10px] uppercase tracking-widest px-3 py-1.5",
                priceMode === "public"
                  ? "bg-hivis-soft text-hivis"
                  : "text-text-3 hover:text-text-1",
              ].join(" ")}
            >
              공개가
            </button>
            <button
              onClick={() => setPriceMode("internal")}
              className={[
                "font-mono text-[10px] uppercase tracking-widest px-3 py-1.5 border-l border-line-2",
                priceMode === "internal"
                  ? "bg-hivis-soft text-hivis"
                  : "text-text-3 hover:text-text-1",
              ].join(" ")}
            >
              내부 실행가
            </button>
          </div>
        )}
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => window.print()}
          className="font-mono text-[10px] uppercase tracking-widest px-3 py-1.5 border border-line-2 text-text-2 hover:text-hivis hover:border-hivis-border"
          title="브라우저 인쇄 / PDF 저장"
        >
          🖨 PRINT / SAVE PDF
        </button>
      </div>

      {/* Print-only header */}
      <div
        data-print-only
        className="print-row mb-3 pb-2 border-b border-line-2"
      >
        <div className="font-display text-lg text-text-0">
          OPTIMAT 비교표
        </div>
        <div className="font-mono text-[10px] text-text-3 mt-0.5">
          출력일 {new Date().toISOString().slice(0, 10)} · 가격 모드:{" "}
          {effectiveMode === "internal" ? "내부 실행가" : "공개가"} ·{" "}
          {materials.length}개 자재 비교
        </div>
      </div>

      <div className="border border-line-2 bg-concrete-1 print-row">
        {/* ========== HEADER ROW ========== */}
        <div
          className="grid border-b border-line-2"
          style={{ gridTemplateColumns: colTemplate }}
        >
          <div className="p-3 bg-concrete-0 border-r border-line-2 text-[10px] text-text-4 uppercase tracking-widest font-medium">
            Material
          </div>
          {materials.map((m) => (
            <div
              key={m.id}
              className="p-3 border-r border-line-2 last:border-r-0 bg-concrete-0 relative"
            >
              <div className="font-mono text-[11px] text-hivis tracking-widest font-bold mb-1">
                {m.catalog_uid}
              </div>
              <div className="font-display text-sm text-text-0 leading-tight mb-1 line-clamp-2 pr-7">
                {m.description ?? "(no description)"}
              </div>
              <div className="text-[10px] text-text-3">
                {m.category_name_en}
                {m.brand_name ? ` · ${m.brand_name}` : ""}
              </div>
              <Link
                href={buildRemoveHref(m.id)}
                title="Remove from compare"
                className="absolute top-2 right-2 w-6 h-6 grid place-items-center text-[14px] text-text-3 hover:text-alert border border-line-2 hover:border-alert/60 leading-none"
              >
                ×
              </Link>
            </div>
          ))}
        </div>

        {/* ========== VISUAL ROW ========== */}
        <div
          className="grid border-b border-line-2"
          style={{ gridTemplateColumns: colTemplate }}
        >
          <div className="p-3 bg-concrete-0 border-r border-line-2 text-[10px] text-text-4 uppercase tracking-widest font-medium" />
          {materials.map((m) => {
            const url = publicImageUrl(m.main_image_path);
            return (
              <div
                key={m.id}
                className="border-r border-line-2 last:border-r-0 grid place-items-center bg-concrete-2 overflow-hidden"
                style={{ height: 140 }}
              >
                {url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={url}
                    alt={m.description ?? ""}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="font-display text-4xl text-text-3 font-bold">
                    {m.category_code}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* ========== CATALOG ATTRIBUTES ========== */}
        <Group label="Catalog">
          <Row label="Brand" cells={materials.map((m) => m.brand_name ?? "—")} colTemplate={colTemplate} />
          <Row label="Code" cells={materials.map((m) => m.code ?? "—")} colTemplate={colTemplate} mono />
          <Row label="Grade" cells={materials.map((m) => m.default_grade ?? "—")} colTemplate={colTemplate} mono />
          <Row label="Version" cells={materials.map((m) => m.version)} colTemplate={colTemplate} mono />
          <Row
            label="Default Unit"
            cells={materials.map((m) => m.default_unit_display ?? m.default_unit_code ?? "—")}
            colTemplate={colTemplate}
            mono
          />
          <Row
            label={effectiveMode === "internal" ? "Internal Price" : "Public Price"}
            cells={materials.map((m) => {
              const v = priceOf(m);
              return {
                text:
                  v != null
                    ? `${formatVND(v)} VND${m.default_unit_display ? ` / ${m.default_unit_display}` : ""}`
                    : "—",
                className: priceTone(v),
              };
            })}
            colTemplate={colTemplate}
            mono
          />
          {effectiveMode === "internal" && (
            <Row
              label="Markup"
              cells={materials.map((m) =>
                m.markup_percent ? `+${m.markup_percent}%` : "—",
              )}
              colTemplate={colTemplate}
              mono
            />
          )}
          <Row
            label="Created"
            cells={materials.map((m) => formatDate(m.created_at))}
            colTemplate={colTemplate}
            mono
          />
          <Row
            label="Status"
            cells={materials.map((m) => m.status)}
            colTemplate={colTemplate}
            mono
          />
        </Group>

        {/* ========== PROPERTIES (dynamic JSONB keys) ========== */}
        {propertyKeys.length > 0 && (
          <Group label="Properties">
            {propertyKeys.map((key) => (
              <Row
                key={key}
                label={humanizeKey(key)}
                cells={materials.map((m) => {
                  const v = (m.properties as Record<string, unknown>)[key];
                  return v == null || v === "" ? "—" : String(v);
                })}
                colTemplate={colTemplate}
                mono
              />
            ))}
          </Group>
        )}

        {/* ========== BOQ AGGREGATES ========== */}
        <Group label="BOQ Usage">
          <Row
            label="Project BOQs"
            cells={totals.map((t) => `${t.boqCount}`)}
            colTemplate={colTemplate}
            mono
          />
          <Row
            label="Projects"
            cells={totals.map((t) =>
              t.projects.length > 0 ? t.projects.join(", ") : "—",
            )}
            colTemplate={colTemplate}
          />
          <Row
            label="Total Qty"
            cells={totals.map((t) =>
              t.qtyByUnit.size === 0
                ? "—"
                : [...t.qtyByUnit.entries()]
                    .map(([unit, q]) => `${formatNum(q)} ${unit}`)
                    .join(" / "),
            )}
            colTemplate={colTemplate}
            mono
          />
          <Row
            label="Total Value"
            cells={totals.map((t) => ({
              text: t.value > 0 ? `${formatVND(t.value)} VND` : "—",
              className: t.value > 0 ? "text-hivis font-bold" : "text-text-3",
            }))}
            colTemplate={colTemplate}
            mono
          />
        </Group>
      </div>

      {prices.length > 1 && (
        <div
          className="mt-3 flex gap-4 text-[10px] font-mono text-text-3"
          data-print-hide
        >
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 bg-ok inline-block" /> Lowest{" "}
            {effectiveMode === "internal" ? "internal" : "public"} price
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 bg-alert inline-block" /> Highest{" "}
            {effectiveMode === "internal" ? "internal" : "public"} price
          </span>
        </div>
      )}
    </div>
  );
}

// ───────────────────────────── helpers ─────────────────────────────

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-line-2 last:border-b-0">
      <div className="text-[10px] text-text-4 uppercase tracking-widest font-medium px-3 py-2 bg-concrete-2">
        {label}
      </div>
      {children}
    </div>
  );
}

interface Cell {
  text: string;
  className?: string;
}

function Row({
  label,
  cells,
  colTemplate,
  mono = false,
}: {
  label: string;
  cells: (string | Cell)[];
  colTemplate: string;
  mono?: boolean;
}) {
  return (
    <div className="grid border-b border-line-1 last:border-b-0" style={{ gridTemplateColumns: colTemplate }}>
      <div className="px-3 py-2 bg-concrete-1 border-r border-line-2 text-[11px] text-text-3 font-mono">
        {label}
      </div>
      {cells.map((c, i) => {
        const cell: Cell = typeof c === "string" ? { text: c } : c;
        return (
          <div
            key={i}
            className={[
              "px-3 py-2 border-r border-line-2 last:border-r-0 text-xs leading-tight break-words",
              mono ? "font-mono" : "",
              cell.className ?? "text-text-1",
            ].join(" ")}
          >
            {cell.text}
          </div>
        );
      })}
    </div>
  );
}
