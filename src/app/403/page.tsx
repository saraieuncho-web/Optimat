import Link from "next/link";

export const dynamic = "force-dynamic";

export default function ForbiddenPage() {
  return (
    <div className="min-h-screen grid place-items-center bg-concrete-1 p-6">
      <div className="text-center max-w-sm">
        <div className="font-mono text-[10px] text-text-4 uppercase tracking-widest mb-2">
          ERR · 403
        </div>
        <div className="font-display text-3xl text-text-0 mb-3">
          접근 권한이 없습니다
        </div>
        <p className="text-text-2 text-sm mb-6">
          관리 영역은 <span className="text-hivis font-mono">editor</span> 또는{" "}
          <span className="text-hivis font-mono">admin</span> 권한이 있는 계정만
          사용할 수 있습니다. 관리자에게 권한 승인을 요청해 주세요.
        </p>
        <div className="flex gap-2 justify-center">
          <Link
            href="/browse"
            className="border border-line-2 text-text-2 hover:text-text-0 hover:border-line-3 font-mono text-[11px] px-3 py-2"
          >
            ← 자재 탐색으로
          </Link>
          <Link
            href="/logout"
            className="bg-concrete-3 text-text-0 font-mono text-[11px] px-3 py-2 hover:bg-concrete-2"
          >
            다른 계정으로 로그인
          </Link>
        </div>
      </div>
    </div>
  );
}
