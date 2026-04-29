import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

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

  const demoEnabled = process.env.NEXT_PUBLIC_DEMO_BYPASS === "true";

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
          <LoginForm next={next} demoEnabled={demoEnabled} />
        </div>
        <p className="mt-4 text-[10px] font-mono text-text-3 text-center">
          내부 사용자 전용 · 이메일 1회용 코드 인증
        </p>
      </div>
    </div>
  );
}
