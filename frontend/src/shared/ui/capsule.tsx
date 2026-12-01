import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * 알림 캡슐: 지금 봐야 할 것 한 줄 (손절가 아래 마감, AI 매도 신호 등).
 * alert는 주황 점, info는 회색 점. 누르면 그 내용이 있는 곳으로 간다.
 */
export function AlertCapsule({
  tone,
  kicker,
  text,
  href,
  onClick,
  action = "보기",
}: {
  tone: "alert" | "info";
  /** 위 작은 글씨: 어떤 종목·어떤 종류인지 */
  kicker?: ReactNode;
  text: ReactNode;
  href?: string;
  onClick?: () => void;
  /** 오른쪽 버튼 글자. 갈 곳이 없으면 버튼도 없다 */
  action?: string;
}) {
  const body = (
    <>
      <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${tone === "alert" ? "bg-primary" : "bg-text-faint"}`} />
      <span className="min-w-0 flex-1">
        {kicker && <span className="block text-[12px] text-text-muted">{kicker}</span>}
        <span className={`block text-[15px] leading-snug ${tone === "alert" ? "font-semibold" : ""}`}>{text}</span>
      </span>
      {(href || onClick) && (
        <span className="grid min-h-10 shrink-0 place-items-center rounded-full bg-primary-tint px-3.5 text-[13px] font-semibold text-primary-text">
          {action}
        </span>
      )}
    </>
  );
  const cls = "pressable flex min-h-[60px] w-full items-center gap-3 rounded-full bg-surface-raised py-2 pr-2.5 pl-5 text-left";
  if (href) return <Link href={href} className={cls}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

/** 다른 페이지로 가는 흰 알약 링크 ("섹터 순위와 흐름 ›") */
export function LinkCapsule({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="pressable flex min-h-[52px] items-center justify-between rounded-full bg-surface-raised px-5 text-[15px] hover:bg-surface-raised/80"
    >
      {children}
      <ChevronRight size={18} className="text-text-faint" aria-hidden />
    </Link>
  );
}
