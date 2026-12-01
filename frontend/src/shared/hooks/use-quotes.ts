import type { Market, Quote, QuoteSession, QuotesResponse } from "@atlas/contracts";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import { formatKstTime } from "@/shared/lib/time";

/** 장이 열려 있으면 자주, 닫혀 있으면 가끔. 탭이 안 보이면 멈춘다(React Query 기본) */
const LIVE_MS = 15_000;
const IDLE_MS = 5 * 60_000;

/** 토스 현재가 (절대 규칙 6: 화면 참고용). 실패해도 화면은 종가로 돌아간다 */
export function useQuotes(symbols: string[]) {
  const key = [...new Set(symbols)].sort();
  const query = useQuery({
    queryKey: ["quotes", key],
    queryFn: () => api.get<QuotesResponse>(`/quotes?symbols=${encodeURIComponent(key.join(","))}`),
    enabled: key.length > 0,
    refetchInterval: (q) => (q.state.data?.quotes.some((x) => x.live) ? LIVE_MS : IDLE_MS),
  });
  const bySymbol = new Map<string, Quote>((query.data?.quotes ?? []).map((q) => [q.symbol, q]));
  return { quotes: bySymbol, error: query.data?.error ?? null };
}

export const SESSION_LABEL: Record<QuoteSession, string> = {
  day: "주간거래",
  pre: "프리마켓",
  regular: "정규장",
  after: "애프터",
};

export interface PriceView {
  market: Market;
  price: number | null;
  /** 전 거래일 정규장 종가 대비 (실시간이면 지금 가격 기준) */
  changePct: number | null;
  /** 기준 표시: "프리마켓 오후 8시 12분" 또는 "종가" */
  note: string;
  live: boolean;
}

/**
 * 화면에 보일 가격 하나. 토스 값이 있으면 그 값과 체결 시간대·시각, 없으면 정규장 종가.
 * 판정(손절 상태 등)은 이 값이 아니라 종가로 한다.
 */
export function priceView(
  q: Quote | undefined,
  close: { market: Market; lastClose: number | null; changePct: number | null },
): PriceView {
  if (!q) return { market: close.market, price: close.lastClose, changePct: close.changePct, note: "종가", live: false };
  return {
    market: close.market,
    price: q.price,
    changePct: close.lastClose ? (q.price / close.lastClose - 1) * 100 : null,
    note: `${q.session ? `${SESSION_LABEL[q.session]} ` : ""}${formatKstTime(new Date(q.at))}`,
    live: q.live,
  };
}
