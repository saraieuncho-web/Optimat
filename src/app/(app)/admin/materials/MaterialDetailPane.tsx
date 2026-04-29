"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { MaterialImage, MaterialRow, MaterialStatus } from "@/types/db";
import type { UnitRow } from "@/lib/db";
import {
  deleteMaterial,
  updateMaterial,
  type MaterialPatch,
} from "./actions";
import { MaterialImagePanel } from "./MaterialImagePanel";

type Brand = { id: string; name: string };

interface Props {
  material: MaterialRow;
  brands: Brand[];
  units: UnitRow[];
  images: MaterialImage[];
}

const GRADES: ("H" | "M" | "S" | "V")[] = ["H", "M", "S", "V"];
const STATUS_OPTIONS: { value: MaterialStatus; label: string }[] = [
  { value: "draft", label: "DRAFT (후보)" },
  { value: "catalog", label: "CATALOG (정식)" },
  { value: "archived", label: "ARCHIVED (보관)" },
];

const fmtNum = (v: number | null | undefined) =>
  v == null ? "—" : new Intl.NumberFormat("en-US").format(Math.round(v));
const fmtDate = (s: string | null | undefined) =>
  !s ? "—" : new Date(s).toISOString().slice(0, 10);

export function MaterialDetailPane({ material, brands, units, images }: Props) {
  const router = useRouter();

  // Local form state — initialised once per `key` change in parent.
  const [brandId, setBrandId] = useState<string | null>(material.brand_id);
  const [code, setCode] = useState(material.code ?? "");
  const [description, setDescription] = useState(material.description ?? "");
  const [unitCode, setUnitCode] = useState<string | null>(material.default_unit_code);
  const [internalText, setInternalText] = useState(
    material.internal_price_vnd != null ? String(material.internal_price_vnd) : "",
  );
  const [markupText, setMarkupText] = useState(String(material.markup_percent ?? 0));
  const [grade, setGrade] = useState<typeof material.default_grade>(material.default_grade);
  const [version, setVersion] = useState(material.version);
  const [status, setStatus] = useState<MaterialStatus>(material.status);
  const [props, setProps] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(material.properties as Record<string, unknown>)) {
      out[k] = v == null ? "" : String(v);
    }
    return out;
  });
  const [newKey, setNewKey] = useState("");
  const [newVal, setNewVal] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function buildPatch(): MaterialPatch {
    const propsClean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(props)) {
      const trimmed = v.trim();
      if (trimmed === "") continue;
      propsClean[k] = trimmed;
    }
    const internalParsed =
      internalText.trim() === "" ? null : Number(internalText.replace(/[^0-9.]/g, ""));
    const markupParsed = Number(markupText.replace(/[^0-9.\-]/g, "")) || 0;
    return {
      brand_id: brandId,
      code: code.trim() || null,
      description: description.trim() || null,
      default_unit_code: unitCode,
      internal_price_vnd:
        internalParsed != null && Number.isFinite(internalParsed) ? internalParsed : null,
      markup_percent: Number.isFinite(markupParsed) ? markupParsed : 0,
      default_grade: grade,
      version: version.trim() || "V1",
      properties: propsClean,
      status,
    };
  }

  // Live preview of public price as the user edits.
  const previewPublic = (() => {
    const i =
      internalText.trim() === "" ? null : Number(internalText.replace(/[^0-9.]/g, ""));
    const m = Number(markupText.replace(/[^0-9.\-]/g, "")) || 0;
    if (i == null || !Number.isFinite(i)) return null;
    return Math.round(i * (1 + m / 100));
  })();

  async function handleSave() {
    setBusy(true);
    setError(null);
    try {
      await updateMaterial(material.id, buildPatch());
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장 실패");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!confirm(`${material.catalog_uid} 자재를 삭제하시겠습니까?\n관련 BOQ가 있으면 삭제되지 않습니다.`)) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await deleteMaterial(material.id);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제 실패");
    } finally {
      setBusy(false);
    }
  }

  function addProperty() {
    const k = newKey.trim().toLowerCase().replace(/\s+/g, "_");
    if (!k) return;
    if (props[k] !== undefined) {
      setError(`이미 존재하는 속성: ${k}`);
      return;
    }
    setProps({ ...props, [k]: newVal });
    setNewKey("");
    setNewVal("");
    setError(null);
  }

  function removeProperty(k: string) {
    const { [k]: _drop, ...rest } = props;
    void _drop;
    setProps(rest);
  }

  return (
    <div className="flex flex-col">
      <div className="px-4 py-3 border-b border-line-2 bg-concrete-0">
        <div className="flex items-center justify-between gap-2">
          <div className="font-mono text-[11px] text-hivis tracking-widest font-bold">
            {material.catalog_uid}
          </div>
          <span
            className={[
              "font-mono text-[9px] uppercase tracking-widest px-1.5 py-0.5 border",
              status === "draft"
                ? "border-caution/60 text-caution bg-caution-soft"
                : status === "archived"
                  ? "border-line-3 text-text-3"
                  : "border-ok/40 text-ok",
            ].join(" ")}
          >
            {status}
          </span>
        </div>
        <div className="font-display text-sm text-text-0 leading-tight mt-1">
          {description || "(no description)"}
        </div>
        <div className="text-[10px] text-text-3 mt-1">
          {material.category_name_en}
          {material.brand_name ? ` · ${material.brand_name}` : ""}
        </div>
        <div className="text-[10px] text-text-4 font-mono mt-1">
          등록 {fmtDate(material.created_at)} · 수정 {fmtDate(material.updated_at)}
        </div>
      </div>

      {/* Image panel */}
      <MaterialImagePanel materialId={material.id} mainImageId={material.main_image_id} images={images} />

      {/* Edit form */}
      <div className="p-4 flex flex-col gap-3 border-t border-line-2">
        <SectionLabel>Catalog</SectionLabel>

        <Field label="Brand">
          <select
            value={brandId ?? ""}
            onChange={(e) => setBrandId(e.target.value || null)}
            className="w-full bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-2 py-1.5 font-mono text-[11px] text-text-0"
          >
            <option value="">— 없음 —</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Vendor Code">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="w-full bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-2 py-1.5 font-mono text-[11px] text-text-0"
          />
        </Field>

        <Field label="Description">
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            className="w-full bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-2 py-1.5 font-mono text-[11px] text-text-0 resize-y"
          />
        </Field>

        <Field label="Default Unit">
          <select
            value={unitCode ?? ""}
            onChange={(e) => setUnitCode(e.target.value || null)}
            className="w-full bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-2 py-1.5 font-mono text-[11px] text-text-0"
          >
            <option value="">—</option>
            {units.map((u) => (
              <option key={u.code} value={u.code}>
                {u.display}
              </option>
            ))}
          </select>
        </Field>

        <SectionLabel>Pricing</SectionLabel>

        <div className="grid grid-cols-[1.2fr_0.8fr] gap-3">
          <Field label="Internal price (VND)">
            <input
              type="text"
              inputMode="numeric"
              value={internalText}
              onChange={(e) => setInternalText(e.target.value)}
              placeholder="0"
              className="w-full bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-2 py-1.5 font-mono text-[11px] text-right text-text-0"
            />
          </Field>

          <Field label="Markup %">
            <input
              type="text"
              inputMode="decimal"
              value={markupText}
              onChange={(e) => setMarkupText(e.target.value)}
              placeholder="0"
              className="w-full bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-2 py-1.5 font-mono text-[11px] text-right text-text-0"
            />
          </Field>
        </div>

        <div className="bg-concrete-1 border border-line-2 px-2 py-1.5 flex items-baseline justify-between">
          <span className="text-[10px] text-text-4 uppercase tracking-widest font-medium">
            Public price
          </span>
          <span className="font-mono text-[11px] text-hivis font-bold">
            {fmtNum(previewPublic)} VND
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Grade">
            <select
              value={grade ?? ""}
              onChange={(e) => setGrade((e.target.value || null) as typeof grade)}
              className="w-full bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-2 py-1.5 font-mono text-[11px] text-text-0"
            >
              <option value="">—</option>
              {GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Version">
            <input
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="w-full bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-2 py-1.5 font-mono text-[11px] text-text-0"
            />
          </Field>
        </div>

        <Field label="Status">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as MaterialStatus)}
            className="w-full bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-2 py-1.5 font-mono text-[11px] text-text-0"
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>

        <SectionLabel>Properties (JSONB)</SectionLabel>

        <div className="flex flex-col gap-1.5">
          {Object.keys(props).length === 0 && (
            <div className="text-[10px] text-text-3 italic">아직 속성이 없습니다.</div>
          )}
          {Object.entries(props).map(([k, v]) => (
            <div key={k} className="flex gap-1.5 items-center">
              <span className="font-mono text-[10px] text-text-3 w-24 shrink-0 truncate" title={k}>
                {k}
              </span>
              <input
                value={v}
                onChange={(e) => setProps({ ...props, [k]: e.target.value })}
                className="flex-1 bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-2 py-1 font-mono text-[11px] text-text-0"
              />
              <button
                onClick={() => removeProperty(k)}
                className="px-2 py-1 text-text-3 hover:text-alert text-xs"
                title="속성 삭제"
              >
                ×
              </button>
            </div>
          ))}

          <div className="flex gap-1.5 items-center mt-1">
            <input
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder="key (e.g. size_mm)"
              className="w-24 shrink-0 bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-2 py-1 font-mono text-[10px] text-text-0"
            />
            <input
              value={newVal}
              onChange={(e) => setNewVal(e.target.value)}
              placeholder="value"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addProperty();
                }
              }}
              className="flex-1 bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-2 py-1 font-mono text-[11px] text-text-0"
            />
            <button
              onClick={addProperty}
              disabled={!newKey.trim()}
              className="px-2 py-1 border border-line-2 text-text-2 hover:text-text-0 hover:border-hivis text-[11px] disabled:opacity-30"
            >
              +
            </button>
          </div>
        </div>

        {error && (
          <div className="text-[11px] font-mono text-alert">{error}</div>
        )}

        <div className="flex gap-2 mt-2 pt-3 border-t border-line-1">
          <button
            onClick={handleDelete}
            disabled={busy}
            className="border border-line-2 text-alert hover:bg-alert/10 hover:border-alert font-mono text-[11px] px-3 py-2 disabled:opacity-40"
          >
            삭제
          </button>
          <div className="flex-1" />
          <button
            onClick={handleSave}
            disabled={busy}
            className="bg-hivis text-concrete-0 font-mono text-[11px] font-bold tracking-widest px-4 py-2 hover:brightness-110 disabled:opacity-40"
          >
            {busy ? "저장 중…" : "변경 저장"}
          </button>
        </div>
      </div>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[10px] text-text-4 uppercase tracking-widest font-medium mt-1">
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] text-text-4 uppercase tracking-widest font-medium">
        {label}
      </span>
      {children}
    </label>
  );
}
