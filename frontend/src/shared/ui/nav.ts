import { Eye, House, LayoutDashboard, PawPrint, Wallet, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

/** 화면 다섯 개 (2026-12-23 다시 개편). 휴대폰은 아래 탭바, 그보다 넓으면 왼쪽 메뉴 */
export const NAV: NavItem[] = [
  { href: "/", label: "오늘", icon: House },
  { href: "/ai", label: "AI 동물", icon: PawPrint },
  { href: "/market", label: "시장", icon: LayoutDashboard },
  { href: "/my", label: "내 종목", icon: Wallet },
  { href: "/quiz", label: "눈 훈련", icon: Eye },
];

export function isActive(pathname: string | null, href: string) {
  if (pathname == null) return false;
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}
