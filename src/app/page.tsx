import { createClient } from "@/lib/supabase/server";

async function checkSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return { ok: false, message: "NEXT_PUBLIC_SUPABASE_URL not set" };

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.getSession();
    if (error) return { ok: false, message: error.message };
    return {
      ok: true,
      message: new URL(url).hostname,
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "unknown" };
  }
}

export default async function Home() {
  const supabase = await checkSupabase();

  return (
    <main className="flex-1 px-10 py-12 max-w-6xl mx-auto w-full">
      {/* Header — design system smoke test */}
      <div className="flex items-center gap-3 mb-2">
        <div className="grid place-items-center w-10 h-10 bg-hivis text-concrete-0 font-display font-bold text-lg leading-none">
          OM
        </div>
        <div>
          <div className="font-display text-2xl tracking-tight text-text-0">
            OPTIMAT
          </div>
          <div className="font-mono text-xs text-text-3 uppercase tracking-widest">
            Design System / v0.1
          </div>
        </div>
      </div>

      <p className="text-text-2 mb-6 max-w-xl">
        Phase 0 · 디자인 토큰이 Tailwind 4 <code className="font-mono text-hivis">@theme</code>
        으로 이식된 상태를 확인하는 스모크 테스트 페이지입니다.
      </p>

      {/* Supabase connection status */}
      <div
        className={`flex items-center gap-3 mb-10 px-4 py-3 border font-mono text-xs ${
          supabase.ok
            ? "bg-ok-soft border-ok/30 text-ok"
            : "bg-alert-soft border-alert/30 text-alert"
        }`}
      >
        <span className="font-bold tracking-widest">
          {supabase.ok ? "● SUPABASE / CONNECTED" : "✕ SUPABASE / FAILED"}
        </span>
        <span className="text-text-2 normal-case tracking-normal">{supabase.message}</span>
      </div>

      {/* Color scale */}
      <section className="mb-10">
        <h2 className="font-display text-text-1 text-sm uppercase tracking-widest mb-3">
          Concrete · Background
        </h2>
        <div className="grid grid-cols-6 gap-1">
          <div className="bg-concrete-0 h-16 border border-line-2 grid place-items-center">
            <span className="font-mono text-xs text-text-2">concrete-0</span>
          </div>
          <div className="bg-concrete-1 h-16 border border-line-2 grid place-items-center">
            <span className="font-mono text-xs text-text-2">concrete-1</span>
          </div>
          <div className="bg-concrete-2 h-16 border border-line-2 grid place-items-center">
            <span className="font-mono text-xs text-text-2">concrete-2</span>
          </div>
          <div className="bg-concrete-3 h-16 border border-line-2 grid place-items-center">
            <span className="font-mono text-xs text-text-2">concrete-3</span>
          </div>
          <div className="bg-concrete-4 h-16 border border-line-2 grid place-items-center">
            <span className="font-mono text-xs text-text-2">concrete-4</span>
          </div>
          <div className="bg-concrete-5 h-16 border border-line-2 grid place-items-center">
            <span className="font-mono text-xs text-text-2">concrete-5</span>
          </div>
        </div>
      </section>

      <section className="mb-10">
        <h2 className="font-display text-text-1 text-sm uppercase tracking-widest mb-3">
          Accent
        </h2>
        <div className="grid grid-cols-4 gap-1">
          <div className="bg-hivis h-16 grid place-items-center">
            <span className="font-mono text-xs text-concrete-0">hivis</span>
          </div>
          <div className="bg-caution h-16 grid place-items-center">
            <span className="font-mono text-xs text-concrete-0">caution</span>
          </div>
          <div className="bg-ok h-16 grid place-items-center">
            <span className="font-mono text-xs text-concrete-0">ok</span>
          </div>
          <div className="bg-alert h-16 grid place-items-center">
            <span className="font-mono text-xs text-concrete-0">alert</span>
          </div>
        </div>
      </section>

      {/* Typography */}
      <section className="mb-10">
        <h2 className="font-display text-text-1 text-sm uppercase tracking-widest mb-3">
          Typography
        </h2>
        <div className="border border-line-2 bg-concrete-1 p-6 space-y-4">
          <div>
            <div className="font-mono text-xs text-text-3 mb-1">font-display · Archivo Narrow</div>
            <div className="font-display text-3xl text-text-0 tracking-tight">
              마감재 통합 관리 플랫폼
            </div>
          </div>
          <div>
            <div className="font-mono text-xs text-text-3 mb-1">font-body · Archivo</div>
            <div className="text-text-1">
              The quick brown fox jumps over the lazy dog. 0123456789
            </div>
          </div>
          <div>
            <div className="font-mono text-xs text-text-3 mb-1">font-mono · JetBrains Mono</div>
            <div className="font-mono text-text-1">MAT-0001 / TILE / 600×600 / 87,500 KRW/㎡</div>
          </div>
        </div>
      </section>

      {/* Status */}
      <section>
        <h2 className="font-display text-text-1 text-sm uppercase tracking-widest mb-3">
          Status
        </h2>
        <div className="flex gap-2 flex-wrap font-mono text-xs">
          <span className="px-2 py-1 bg-hivis-soft text-hivis border border-hivis-border">
            ACTIVE
          </span>
          <span className="px-2 py-1 bg-ok-soft text-ok border border-ok/30">APPROVED</span>
          <span className="px-2 py-1 bg-alert-soft text-alert border border-alert/30">
            DEPRECATED
          </span>
          <span className="px-2 py-1 bg-caution-soft text-caution border border-caution/30">
            REVIEW
          </span>
        </div>
      </section>
    </main>
  );
}
