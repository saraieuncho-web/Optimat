"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/admin/materials", label: "Materials" },
  { href: "/admin/brands", label: "Brands" },
  { href: "/admin/suppliers", label: "Suppliers" },
  { href: "/admin/projects", label: "Projects" },
];

export function AdminTabs() {
  const pathname = usePathname();
  return (
    <nav className="ml-8 flex">
      {tabs.map((t) => {
        const active =
          pathname === t.href || pathname.startsWith(t.href + "/");
        return (
          <Link
            key={t.href}
            href={t.href}
            className={[
              "font-mono text-[11px] uppercase tracking-widest px-3 py-1.5 border-b-2",
              active
                ? "text-text-0 border-hivis"
                : "text-text-3 hover:text-text-1 border-transparent",
            ].join(" ")}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
