import { CloudSun, House, LayoutGrid, NotebookPen, Star, Swords, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  /** 모바일 탭바는 자리가 좁아 짧은 이름 */
  short?: string;
  icon: LucideIcon;
}

/** 데스크톱 사이드바는 묶음 이름과 함께, 모바일 탭바는 순서대로 펼쳐서 쓴다 */
export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "브리핑",
    items: [
      { href: "/", label: "홈", icon: House },
      { href: "/market", label: "시장", icon: CloudSun },
      { href: "/sectors", label: "섹터 지도", icon: LayoutGrid },
    ],
  },
  {
    label: "내 투자",
    items: [
      { href: "/my", label: "내 종목", icon: Star },
      { href: "/ai", label: "AI 대결", short: "AI", icon: Swords },
      { href: "/records", label: "기록", icon: NotebookPen },
    ],
  },
];

/** 모바일 탭바 순서 (5개). 섹터 지도는 시장 화면에서 들어간다 */
export const NAV: NavItem[] = ["/", "/market", "/ai", "/my", "/records"].map(
  (href) => NAV_GROUPS.flatMap((g) => g.items).find((i) => i.href === href)!,
);

export function isActive(pathname: string | null, href: string) {
  if (pathname == null) return false;
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}
