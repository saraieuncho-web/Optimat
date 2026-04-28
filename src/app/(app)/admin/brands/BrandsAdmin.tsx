"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createBrand, deleteBrand, updateBrand } from "./actions";

interface Row {
  id: string;
  name: string;
  materialCount: number;
}

export function BrandsAdmin({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [newName, setNewName] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await createBrand(newName);
      setNewName("");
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
      await updateBrand(id, editName);
      setEditId(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장 실패");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string, mc: number) {
    if (mc > 0) {
      alert(`이 브랜드는 ${mc}개 자재가 사용 중이므로 먼저 자재를 정리하세요.`);
      return;
    }
    if (!confirm("이 브랜드를 삭제하시겠습니까?")) return;
    setBusy(true);
    setError(null);
    try {
      await deleteBrand(id);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제 실패");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex-1 p-5 overflow-auto">
      <div className="max-w-2xl">
        <form onSubmit={handleCreate} className="flex gap-2 mb-4">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="새 브랜드 이름"
            className="flex-1 bg-concrete-0 border border-line-2 focus:border-hivis outline-none px-3 py-1.5 font-mono text-[12px] text-text-0"
          />
          <button
            type="submit"
            disabled={busy || !newName.trim()}
            className="bg-hivis text-concrete-0 font-mono text-[11px] font-bold tracking-widest px-4 py-1.5 hover:brightness-110 disabled:opacity-40"
          >
            + ADD
          </button>
        </form>

        {error && <div className="font-mono text-[11px] text-alert mb-3">{error}</div>}

        <table className="w-full text-[12px] border-collapse bg-concrete-0 border border-line-2">
          <thead>
            <tr className="bg-concrete-1 border-b border-line-2">
              <th className="text-left px-3 py-2 text-[10px] uppercase tracking-widest text-text-4 font-medium">Name</th>
              <th className="text-right px-3 py-2 text-[10px] uppercase tracking-widest text-text-4 font-medium w-24">Materials</th>
              <th className="px-3 py-2 w-32" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line-1">
                <td className="px-3 py-1.5">
                  {editId === r.id ? (
                    <input
                      autoFocus
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSave(r.id);
                        if (e.key === "Escape") setEditId(null);
                      }}
                      className="w-full bg-concrete-1 border border-hivis outline-none px-2 py-1 font-mono text-[12px]"
                    />
                  ) : (
                    <span className="font-mono">{r.name}</span>
                  )}
                </td>
                <td className="px-3 py-1.5 text-right font-mono text-text-3">
                  {r.materialCount}
                </td>
                <td className="px-2 py-1.5 text-right whitespace-nowrap">
                  {editId === r.id ? (
                    <>
                      <button
                        onClick={() => handleSave(r.id)}
                        disabled={busy}
                        className="font-mono text-[10px] text-hivis px-2 py-1"
                      >
                        SAVE
                      </button>
                      <button
                        onClick={() => setEditId(null)}
                        className="font-mono text-[10px] text-text-3 px-2 py-1"
                      >
                        CANCEL
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => {
                          setEditId(r.id);
                          setEditName(r.name);
                        }}
                        className="font-mono text-[10px] text-text-2 hover:text-hivis px-2 py-1"
                      >
                        EDIT
                      </button>
                      <button
                        onClick={() => handleDelete(r.id, r.materialCount)}
                        disabled={busy}
                        className="font-mono text-[10px] text-text-3 hover:text-alert px-2 py-1"
                      >
                        DEL
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="text-center text-text-3 py-6">
                  아직 브랜드가 없습니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
