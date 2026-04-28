"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupplier, deleteSupplier, updateSupplier } from "./actions";

interface Row {
  id: string;
  name: string;
  contact: string | null;
  notes: string | null;
  boqCount: number;
}

export function SuppliersAdmin({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState({ name: "", contact: "", notes: "" });
  const [editId, setEditId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{ name: string; contact: string; notes: string }>({
    name: "",
    contact: "",
    notes: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await createSupplier(draft);
      setDraft({ name: "", contact: "", notes: "" });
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
      await updateSupplier(id, editDraft);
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
      alert(`이 공급사는 ${count}건의 BOQ에서 사용 중입니다. 먼저 정리하세요.`);
      return;
    }
    if (!confirm("이 공급사를 삭제하시겠습니까?")) return;
    setBusy(true);
    try {
      await deleteSupplier(id);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제 실패");
    } finally {
      setBusy(false);
    }
  }

  function startEdit(r: Row) {
    setEditId(r.id);
    setEditDraft({
      name: r.name,
      contact: r.contact ?? "",
      notes: r.notes ?? "",
    });
  }

  return (
    <div className="flex-1 p-5 overflow-auto">
      <div className="max-w-4xl">
        <form onSubmit={handleCreate} className="grid grid-cols-[1fr_1fr_1.5fr_auto] gap-2 mb-4">
          <input
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            placeholder="공급사 이름"
            className="bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-3 py-1.5 font-mono text-[12px] text-text-0"
          />
          <input
            value={draft.contact}
            onChange={(e) => setDraft({ ...draft, contact: e.target.value })}
            placeholder="연락처"
            className="bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-3 py-1.5 font-mono text-[12px] text-text-0"
          />
          <input
            value={draft.notes}
            onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
            placeholder="비고"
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
              <Th>Name</Th>
              <Th>Contact</Th>
              <Th>Notes</Th>
              <Th className="text-right w-16">BOQs</Th>
              <th className="px-3 py-2 w-32" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line-1 align-top">
                {editId === r.id ? (
                  <>
                    <Td>
                      <Inline value={editDraft.name} onChange={(v) => setEditDraft({ ...editDraft, name: v })} />
                    </Td>
                    <Td>
                      <Inline value={editDraft.contact} onChange={(v) => setEditDraft({ ...editDraft, contact: v })} />
                    </Td>
                    <Td>
                      <Inline value={editDraft.notes} onChange={(v) => setEditDraft({ ...editDraft, notes: v })} />
                    </Td>
                    <Td className="text-right text-text-3">{r.boqCount}</Td>
                    <Td className="text-right whitespace-nowrap">
                      <button onClick={() => handleSave(r.id)} disabled={busy} className="font-mono text-[10px] text-hivis px-2 py-1">SAVE</button>
                      <button onClick={() => setEditId(null)} className="font-mono text-[10px] text-text-3 px-2 py-1">CANCEL</button>
                    </Td>
                  </>
                ) : (
                  <>
                    <Td className="font-mono">{r.name}</Td>
                    <Td className="text-text-1">{r.contact ?? "—"}</Td>
                    <Td className="text-text-2">{r.notes ?? "—"}</Td>
                    <Td className="text-right font-mono text-text-3">{r.boqCount}</Td>
                    <Td className="text-right whitespace-nowrap">
                      <button onClick={() => startEdit(r)} className="font-mono text-[10px] text-text-2 hover:text-hivis px-2 py-1">EDIT</button>
                      <button onClick={() => handleDelete(r.id, r.boqCount)} disabled={busy} className="font-mono text-[10px] text-text-3 hover:text-alert px-2 py-1">DEL</button>
                    </Td>
                  </>
                )}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={5} className="text-center text-text-3 py-6">아직 공급사가 없습니다.</td></tr>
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
function Td({ children, className = "" }: { children: React.ReactNode; className?: string }) {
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
