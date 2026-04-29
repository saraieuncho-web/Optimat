"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { demoAdminLogin } from "./actions";

type Stage = "email" | "code";

export function LoginForm({
  next,
  demoEnabled,
}: {
  next: string;
  demoEnabled: boolean;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [stage, setStage] = useState<Stage>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDemo() {
    setBusy(true);
    setError(null);
    try {
      const r = await demoAdminLogin();
      if ("error" in r) {
        setError(`데모 진입 실패: ${r.error}`);
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "알 수 없는 오류");
    } finally {
      setBusy(false);
    }
  }

  const demoButton = demoEnabled && (
    <div className="mt-2">
      <button
        type="button"
        onClick={handleDemo}
        disabled={busy}
        className="w-full bg-caution text-concrete-0 border-2 border-dashed border-concrete-0/40 font-mono text-[11px] font-bold tracking-widest px-4 py-2.5 hover:brightness-110 disabled:opacity-60"
        title="환경 변수가 설정된 동안만 보이는 임시 진입 버튼"
      >
        ⚡ DEMO · 관리자로 즉시 진입
      </button>
      <p className="mt-1.5 text-[9px] font-mono text-text-4 text-center uppercase tracking-widest">
        Test only · production launch 전 제거 예정
      </p>
    </div>
  );

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true },
    });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    setStage("code");
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    const len = code.trim().length;
    if (len < 6 || len > 10) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: "email",
    });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    router.push(next);
    router.refresh();
  }

  if (stage === "email") {
    return (
      <>
        <form onSubmit={sendCode} className="flex flex-col gap-3">
          <label className="text-[10px] text-text-4 uppercase tracking-widest font-medium">
            업무 이메일
          </label>
          <input
            type="email"
            required
            autoFocus
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="bg-concrete-1 border border-line-2 focus:border-hivis outline-none px-3 py-2 font-mono text-sm text-text-0"
          />
          {error && (
            <div className="text-[11px] font-mono text-alert break-words">
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={busy}
            className="bg-hivis text-concrete-0 font-mono text-xs font-bold tracking-widest px-4 py-2.5 hover:brightness-110 disabled:opacity-50"
          >
            {busy ? "전송 중…" : "1회용 코드 받기 →"}
          </button>
        </form>
        {demoButton}
      </>
    );
  }

  return (
    <form onSubmit={verifyCode} className="flex flex-col gap-3">
      <div className="text-[11px] font-mono text-text-2">
        <span className="text-text-3">→</span>{" "}
        <span className="text-text-0">{email}</span> 로 코드 발송
      </div>
      <label className="text-[10px] text-text-4 uppercase tracking-widest font-medium">
        인증 코드 (6~8자리)
      </label>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]{6,10}"
        maxLength={10}
        required
        autoFocus
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        placeholder="000000"
        className="bg-concrete-1 border border-line-2 focus:border-hivis outline-none px-3 py-2 font-mono text-lg tracking-[0.3em] text-text-0 text-center"
      />
      {error && (
        <div className="text-[11px] font-mono text-alert break-words">
          {error}
        </div>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            setStage("email");
            setCode("");
            setError(null);
          }}
          className="border border-line-2 text-text-2 hover:text-text-0 hover:border-line-3 font-mono text-[11px] px-3 py-2"
        >
          ← 이메일 변경
        </button>
        <button
          type="submit"
          disabled={busy || code.length < 6 || code.length > 10}
          className="flex-1 bg-hivis text-concrete-0 font-mono text-xs font-bold tracking-widest px-4 py-2.5 hover:brightness-110 disabled:opacity-50"
        >
          {busy ? "확인 중…" : "로그인 →"}
        </button>
      </div>
    </form>
  );
}
