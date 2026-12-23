"use client";

import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, NAV } from "./nav";

export function Sidebar() {
  const pathname = usePathname();
  return <SidebarView pathname={pathname} />;
}

/** 좁은 창에서는 아이콘 아래 작은 이름(너비 76px), 넓으면 아이콘 옆 이름(200px) */
const row = "pressable flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] xl:min-h-11 xl:flex-row xl:justify-start xl:gap-3 xl:px-3 xl:text-[15px]";

/**
 * 640px부터 나오는 왼쪽 메뉴. 예전에는 1024px보다 좁으면 휴대폰 화면으로 바뀌어서,
 * 창을 반만 띄우면 양옆이 비고 탭바가 내용을 가렸다 (2026-12-23 개편).
 */
export function SidebarView({ pathname }: { pathname: string | null }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[84px] shrink-0 flex-col px-2 py-5 sm:flex xl:w-[212px] xl:px-4">
      <Link href="/" className="text-center text-[17px] font-semibold tracking-[-0.02em] xl:px-3 xl:text-left xl:text-[20px]">
        Atlas
      </Link>
      <nav aria-label="주요 화면" className="mt-5 flex flex-col gap-1">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`${row} ${active ? "bg-surface-raised font-semibold text-primary-text" : "text-text-secondary hover:bg-text/[0.04]"}`}>
              <Icon size={20} strokeWidth={active ? 2.2 : 1.8} aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto flex flex-col gap-1">
        <Link href="/search" className={`${row} text-text-secondary hover:bg-text/[0.04]`}>
          <Search size={20} strokeWidth={1.8} aria-hidden />
          검색
        </Link>
        <Link href="/my#records" className={`${row} text-text-secondary hover:bg-text/[0.04]`}>
          <Plus size={20} strokeWidth={1.8} aria-hidden />
          매매 적기
        </Link>
      </div>
    </aside>
  );
}
