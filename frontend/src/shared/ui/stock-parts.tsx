import Link from "next/link";
import type { ReactNode } from "react";
import type { PriceView } from "@/shared/hooks/use-quotes";
import { changeText, money } from "@/shared/lib/format";

/**
 * 종목 줄의 왼쪽: 이름(누르면 종목 상세) + 아래 작은 글씨(티커, 수량 등).
 * 홈의 내 종목·관심·AI 후보, 내 종목 화면이 같이 쓴다.
 */
export function StockTitle({ symbol, name, meta = symbol, link = true }: { symbol: string; name: string; meta?: string; link?: boolean }) {
  return (
    <div className="min-w-0">
      {link ? (
        <Link href={`/stocks/${encodeURIComponent(symbol)}`} className="block truncate text-[16px] font-semibold hover:underline">
          {name}
        </Link>
      ) : (
        <span className="block truncate text-[16px] font-semibold">{name}</span>
      )}
      <span className="text-[13px] text-text-muted">{meta}</span>
    </div>
  );
}

/**
 * 종목 줄의 오른쪽: 지금 가격 + 아래 한 줄. pnl을 주면 내 수익(%와 금액), 아니면 전 거래일 종가 대비 등락.
 * showNote면 가격 기준("프리마켓 오후 8시 6분" 또는 "종가")을 맨 아래에 붙인다.
 */
export function PriceBlock({ view, pnl, showNote = false }: { view: PriceView; pnl?: { pct: number; amount: number } | null; showNote?: boolean }) {
  const change = changeText(pnl ? pnl.pct : view.changePct);
  return (
    <div className="shrink-0 text-right tabular-nums">
      <div className="text-[16px] font-semibold">{view.price != null ? money(view.price, view.market) : "—"}</div>
      {change ? (
        <div className={`text-[12px] ${change.tone}`}>
          {change.text}
          {pnl && ` ${pnl.amount >= 0 ? "+" : "−"}${money(Math.abs(pnl.amount), view.market)}`}
        </div>
      ) : (
        view.price == null && <div className="text-[12px] text-text-muted">가격 받는 중</div>
      )}
      {showNote && <div className="text-[11px] text-text-muted">{view.note}</div>}
    </div>
  );
}

/**
 * 홈 목록의 한 줄 종목 행: 이름(누르면 종목 상세) + 아래 한 마디(상태·계획), 오른쪽 가격 블록.
 * 홈 내 종목·관심·AI 후보가 같이 쓴다. 가격 자(PriceRuler)는 종목 상세에서 본다 (홈은 대시보드처럼 짧게, 2026-12-04).
 */
export function StockRow({ symbol, name, sub, right, lead }: { symbol: string; name: string; sub: ReactNode; right: ReactNode; lead?: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 border-t border-border py-3 first:border-t-0">
      {lead}
      <div className="min-w-0 flex-1">
        <Link href={`/stocks/${encodeURIComponent(symbol)}`} className="block truncate text-[15px] font-semibold hover:underline">
          {name}
        </Link>
        <div className="mt-0.5 truncate text-[13px] text-text-secondary">{sub}</div>
      </div>
      {right}
    </li>
  );
}
