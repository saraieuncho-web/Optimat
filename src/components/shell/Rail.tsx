"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

interface NavItem {
  href: string;
  title: string;
  icon: ReactNode;
}

const items: NavItem[] = [
  {
    href: "/browse",
    title: "자재 탐색",
    icon: (
      <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x="2.5" y="2.5" width="5.5" height="5.5" />
        <rect x="10" y="2.5" width="5.5" height="5.5" />
        <rect x="2.5" y="10" width="5.5" height="5.5" />
        <rect x="10" y="10" width="5.5" height="5.5" />
      </svg>
    ),
  },
  {
    href: "/compare",
    title: "비교 분석",
    icon: (
      <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x="2.5" y="4" width="4" height="10" />
        <rect x="8" y="2" width="4" height="14" />
        <rect x="13.5" y="6" width="2.5" height="6" />
      </svg>
    ),
  },
];

export function Rail() {
  const pathname = usePathname();

  return (
    <aside className="bg-concrete-1 border-r border-line-2 flex flex-col items-center py-2.5 w-[60px] min-h-screen sticky top-0">
      <Link href="/" className="w-10 h-10 bg-hivis text-concrete-0 grid place-items-center font-display font-bold text-lg leading-none mb-4 relative" title="OPTIMAT">
        OM
        <span
          className="absolute -bottom-1 left-0 right-0 h-1"
          style={{
            background:
              "repeating-linear-gradient(-45deg, #0a0a0a 0 4px, #ff6a1a 4px 8px)",
          }}
        />
      </Link>

      <div className="w-5 h-px bg-line-2 my-1" />

      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            title={item.title}
            className={[
              "w-10 h-10 grid place-items-center mb-1 transition-colors border",
              active
                ? "bg-concrete-3 text-text-0 border-line-3"
                : "text-text-2 hover:text-text-0 hover:bg-concrete-2 border-transparent",
            ].join(" ")}
          >
            <span className="w-[18px] h-[18px] block">{item.icon}</span>
          </Link>
        );
      })}

      <div className="w-5 h-px bg-line-2 my-1" />

      <button
        className="w-10 h-10 grid place-items-center mb-1 text-text-2 hover:text-text-0 hover:bg-concrete-2"
        title="공급사"
      >
        <svg viewBox="0 0 18 18" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="2.5" y="4" width="13" height="9" />
          <path d="M2.5 7h13" />
          <circle cx="5" cy="10" r="1" fill="currentColor" />
        </svg>
      </button>

      <button
        className="w-10 h-10 grid place-items-center mb-1 text-text-2 hover:text-text-0 hover:bg-concrete-2"
        title="가격 이력"
      >
        <svg viewBox="0 0 18 18" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M2.5 14l4-4 3 3 6-7" />
          <path d="M10 6h5.5v5.5" />
        </svg>
      </button>

      <div className="flex-1" />

      <button
        className="w-10 h-10 grid place-items-center mb-1 text-text-2 hover:text-text-0 hover:bg-concrete-2"
        title="설정"
      >
        <svg viewBox="0 0 18 18" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="9" cy="9" r="2.5" />
          <path d="M9 2v2M9 14v2M2 9h2M14 9h2M4 4l1.5 1.5M12.5 12.5L14 14M14 4l-1.5 1.5M5.5 12.5L4 14" />
        </svg>
      </button>

      <div className="w-7 h-7 grid place-items-center bg-concrete-3 border border-line-3 text-[10px] font-mono text-text-1 mt-1">
        KP
      </div>
    </aside>
  );
}
