"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createProject, deleteProject, updateProject } from "./actions";

interface Row {
  id: string;
  code: string | null;
  name: string;
  location: string | null;
  status: "active" | "archived";
  boqCount: number;
}

export function ProjectsAdmin({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState({ code: "", name: "", location: "" });
  const [editId, setEditId] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ code: string; name: string; location: string; status: "active" | "archived" }>({
    code: "",
    name: "",
    location: "",
    status: "active",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await createProject(draft);
      setDraft({ code: "", name: "", location: "" });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "추가 실패");
    } finally {
      setBusy(false);
    }
  }

  async function handleSave(id: string) {
    setBusy(true);
    setError(null);
    try {
      await updateProject(id, edit);
      setEditId(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장 실패");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string, count: number) {
    if (count > 0) {
      alert(`이 프로젝트는 ${count}건의 BOQ가 있습니다. archived로 전환을 권장합니다.`);
      return;
    }
    if (!confirm("이 프로젝트를 삭제하시겠습니까?")) return;
    setBusy(true);
    try {
      await deleteProject(id);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제 실패");
    } finally {
      setBusy(false);
    }
  }

  function startEdit(r: Row) {
    setEditId(r.id);
    setEdit({
      code: r.code ?? "",
      name: r.name,
      location: r.location ?? "",
      status: r.status,
    });
  }

  return (
    <div className="flex-1 p-5 overflow-auto">
      <div className="max-w-5xl">
        <div className="flex items-center justify-between mb-3">
          <div className="font-mono text-[11px] text-text-3">
            {rows.length} project{rows.length !== 1 ? "s" : ""}
          </div>
          <Link
            href="/api/export/boq"
            className="font-mono text-[11px] text-hivis hover:underline border border-line-2 px-3 py-1.5"
          >
            ↓ Export ALL BOQ (xlsx)
          </Link>
        </div>
        <form onSubmit={handleCreate} className="grid grid-cols-[80px_1.2fr_1fr_auto] gap-2 mb-4">
          <input
            value={draft.code}
            onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })}
            placeholder="CODE"
            className="bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-2 py-1.5 font-mono text-[12px] text-text-0 uppercase"
          />
          <input
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            placeholder="프로젝트명"
            className="bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-3 py-1.5 font-mono text-[12px] text-text-0"
          />
          <input
            value={draft.location}
            onChange={(e) => setDraft({ ...draft, location: e.target.value })}
            placeholder="위치 (e.g. Hanoi)"
            className="bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-3 py-1.5 font-mono text-[12px] text-text-0"
          />
          <button
            type="submit"
            disabled={busy || !draft.name.trim()}
            className="bg-hivis text-concrete-0 font-mono text-[11px] font-bold tracking-widest px-4 py-1.5 hover:brightness-110 disabled:opacity-40"
          >
            + ADD
          </button>
        </form>

        {error && <div className="font-mono text-[11px] text-alert mb-3">{error}</div>}

        <table className="w-full text-[12px] border-collapse bg-concrete-0 border border-line-2">
          <thead>
            <tr className="bg-concrete-1 border-b border-line-2">
              <Th className="w-20">Code</Th>
              <Th>Name</Th>
              <Th>Location</Th>
              <Th className="w-24">Status</Th>
              <Th className="text-right w-16">BOQs</Th>
              <Th className="w-32">Export</Th>
              <th className="px-3 py-2 w-32" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line-1 align-top">
                {editId === r.id ? (
                  <>
                    <Td><Inline value={edit.code} onChange={(v) => setEdit({ ...edit, code: v.toUpperCase() })} /></Td>
                    <Td><Inline value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} /></Td>
                    <Td><Inline value={edit.location} onChange={(v) => setEdit({ ...edit, location: v })} /></Td>
                    <Td>
                      <select
                        value={edit.status}
                        onChange={(e) => setEdit({ ...edit, status: e.target.value as "active" | "archived" })}
                        className="w-full bg-concrete-1 border border-hivis outline-none px-2 py-1 font-mono text-[12px]"
                      >
                        <option value="active">active</option>
                        <option value="archived">archived</option>
                      </select>
                    </Td>
                    <Td className="text-right text-text-3">{r.boqCount}</Td>
                    <Td />
                    <Td className="text-right whitespace-nowrap">
                      <button onClick={() => handleSave(r.id)} disabled={busy} className="font-mono text-[10px] text-hivis px-2 py-1">SAVE</button>
                      <button onClick={() => setEditId(null)} className="font-mono text-[10px] text-text-3 px-2 py-1">CANCEL</button>
                    </Td>
                  </>
                ) : (
                  <>
                    <Td className="font-mono text-hivis">{r.code ?? "—"}</Td>
                    <Td className="font-mono">{r.name}</Td>
                    <Td className="text-text-1">{r.location ?? "—"}</Td>
                    <Td>
                      <span
                        className={[
                          "font-mono text-[10px] uppercase tracking-widest px-1.5 py-0.5 border",
                          r.status === "active"
                            ? "border-ok/40 text-ok"
                            : "border-line-2 text-text-3",
                        ].join(" ")}
                      >
                        {r.status}
                      </span>
                    </Td>
                    <Td className="text-right font-mono text-text-3">{r.boqCount}</Td>
                    <Td>
                      {r.boqCount > 0 ? (
                        <Link
                          href={`/api/export/boq?project=${r.id}`}
                          className="font-mono text-[10px] text-hivis hover:underline"
                        >
                          ↓ XLSX
                        </Link>
                      ) : (
                        <span className="font-mono text-[10px] text-text-4">—</span>
                      )}
                    </Td>
                    <Td className="text-right whitespace-nowrap">
                      <button onClick={() => startEdit(r)} className="font-mono text-[10px] text-text-2 hover:text-hivis px-2 py-1">EDIT</button>
                      <button onClick={() => handleDelete(r.id, r.boqCount)} disabled={busy} className="font-mono text-[10px] text-text-3 hover:text-alert px-2 py-1">DEL</button>
                    </Td>
                  </>
                )}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="text-center text-text-3 py-6">아직 프로젝트가 없습니다.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Th({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <th className={`text-left px-3 py-2 text-[10px] uppercase tracking-widest text-text-4 font-medium ${className}`}>
      {children}
    </th>
  );
}
function Td({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return <td className={`px-3 py-1.5 ${className}`}>{children}</td>;
}
function Inline({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full bg-concrete-1 border border-hivis outline-none px-2 py-1 font-mono text-[12px]"
    />
  );
}
