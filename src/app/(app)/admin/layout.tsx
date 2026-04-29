import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { AdminTabs } from "./AdminTabs";
import { AdminThemeMount } from "./AdminThemeMount";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireRole("editor", "/admin");

  return (
    <>
      <AdminThemeMount />
      <header className="h-14 border-b border-line-2 px-5 flex items-center bg-concrete-0">
        <div>
          <div className="text-[10px] text-text-4 uppercase tracking-widest font-medium">
            Material Control Center
          </div>
          <div className="font-display text-base text-text-0 leading-tight">
            관리 페이지
          </div>
        </div>
        <AdminTabs />
        <div className="ml-auto flex items-center gap-3">
          <span className="font-mono text-[11px] text-text-3">
            {profile.email}
            <span className="ml-2 inline-block px-1.5 py-0.5 border border-line-2 text-[9px] uppercase tracking-widest">
              {profile.role}
            </span>
          </span>
          <Link
            href="/browse"
            className="text-[11px] font-mono text-text-2 hover:text-hivis border border-line-2 px-3 py-1.5"
          >
            ← Browse
          </Link>
        </div>
      </header>
      {children}
    </>
  );
}
