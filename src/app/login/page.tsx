import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { LoginForm } from "./LoginForm";
import { demoAdminLogin } from "./actions";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const next = params.next ?? "/admin";

  const user = await getSessionUser();
  if (user) redirect(next);

  return (
    <div className="min-h-screen grid place-items-center bg-concrete-1 p-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="inline-block bg-hivis text-concrete-0 font-display font-bold text-xl px-2 py-1 mb-3 relative">
            OPTIMAT
            <span
              className="absolute -bottom-1 left-0 right-0 h-1"
              style={{
                background:
                  "repeating-linear-gradient(-45deg, #0a0a0a 0 4px, #ff6a1a 4px 8px)",
              }}
            />
          </div>
          <div className="text-[10px] text-text-4 uppercase tracking-widest font-medium">
            Material Control Center
          </div>
        </div>
        <div className="bg-concrete-0 border border-line-2 p-5">
          <LoginForm next={next} />
        </div>

        {process.env.NEXT_PUBLIC_DEMO_BYPASS === "true" && (
          <form action={demoAdminLogin} className="mt-3">
            <button
              type="submit"
              className="w-full bg-caution text-concrete-0 border-2 border-dashed border-concrete-0/40 font-mono text-[11px] font-bold tracking-widest px-4 py-2.5 hover:brightness-110"
              title="환경 변수가 설정된 동안만 보이는 임시 진입 버튼"
            >
              ⚡ DEMO · 관리자로 즉시 진입
            </button>
            <p className="mt-1.5 text-[9px] font-mono text-text-4 text-center uppercase tracking-widest">
              Test only · production launch 전 제거 예정
            </p>
          </form>
        )}

        <p className="mt-4 text-[10px] font-mono text-text-3 text-center">
          내부 사용자 전용 · 이메일 1회용 코드 인증
        </p>
      </div>
    </div>
  );
}
