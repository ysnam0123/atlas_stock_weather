"use client";

import type { StockDetail } from "@atlas/contracts";
import { useQuery } from "@tanstack/react-query";
import { Newspaper, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { SectionTitle } from "@/shared/ui/section-title";
import { changeText, displayName, money } from "@/shared/lib/format";
import { HoldingSheet, type SheetTarget } from "@/features/my/holding-sheet";
import { StockInfoSheet } from "@/features/my/stock-info-sheet";
import { useAddWatch, useMy } from "@/features/my/use-my";
import { priceView, useQuotes } from "@/shared/hooks/use-quotes";
import { api } from "@/shared/api/client";
import { tradeDay } from "@/shared/lib/time";
import { PANEL } from "@/shared/ui/panel";
import { StancesPanel } from "@/features/crew/stances-panel";
import { LoadError, Skeleton } from "@/shared/ui/loading";
import { DeepAnalysis } from "./deep-analysis";
import { type PlanLine, PlanChart } from "./plan-chart";

export const stockKey = (symbol: string) => ["stock", symbol] as const;

/** 내가 산 값과 정해 둔 가격을 차트에 선으로 */
function planLines(d: StockDetail): PlanLine[] {
  const lines: PlanLine[] = [];
  if (d.holding) {
    lines.push({ key: "avg", label: "산 값", price: d.holding.avgCost, color: "--color-text" });
    if (d.holding.stopPrice != null) lines.push({ key: "stop", label: "이 밑이면 팔기", price: d.holding.stopPrice, color: "--color-down" });
    if (d.holding.targetPrice != null) lines.push({ key: "target", label: "목표", price: d.holding.targetPrice, color: "--color-up" });
  }
  return lines;
}

/** 종목 상세: 차트, AI 동물들이 이 종목을 어떻게 하고 있는지, 내 기록 */
export function StockScreen({ symbol }: { symbol: string }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: stockKey(symbol),
    queryFn: () => api.get<StockDetail>(`/stocks/${encodeURIComponent(symbol)}`),
  });
  const my = useMy();
  const { quotes } = useQuotes([symbol.toUpperCase()]);
  const addWatch = useAddWatch();
  const [infoOpen, setInfoOpen] = useState(false);
  const [holdTarget, setHoldTarget] = useState<SheetTarget | null>(null);
  const lines = useMemo(() => (data ? planLines(data) : []), [data]);

  if (isPending) return <Skeleton className="mt-2 h-[80vh]" />;
  if (isError || !data) return <LoadError what={`${symbol} 종목을`} onRetry={() => void refetch()} />;

  const live = priceView(quotes.get(data.symbol), data);
  const change = changeText(live.changePct);
  const t = data.lastDate ? tradeDay(data.lastDate) : null;
  const myHolding = my.data?.holdings.find((h) => h.symbol === data.symbol);

  return (
    <div className="flex flex-col gap-4 pt-1">
      <div className={PANEL}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[13px] text-text-muted">
              {data.symbol}, {data.exchange}
              {data.type === "etf" && ", ETF"}
            </p>
            <h1 className="mt-0.5 text-[24px] font-semibold tracking-[-0.02em]">{displayName(data)}</h1>
            {data.nameKo && <p className="text-[13px] text-text-secondary">{data.nameEn}</p>}
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2 tabular-nums *:whitespace-nowrap">
              <span className="text-[28px] font-semibold tracking-[-0.02em]">{live.price != null ? money(live.price, data.market) : "—"}</span>
              {change && <span className={`text-[15px] ${change.tone}`}>{change.text}</span>}
              <span className="text-[13px] text-text-muted">
                {live.note === "종가" ? t && `${t.month}월 ${t.day}일 정규장 종가` : `토스 ${live.note}`}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-4 text-[15px] hover:bg-border"
            >
              <Newspaper size={16} aria-hidden />
              {data.market === "kr" ? "공시와 실적" : "뉴스와 실적"}
            </button>
            {!data.holding && !data.watching && (
              <button
                type="button"
                disabled={addWatch.isPending}
                onClick={() => addWatch.mutate(data.symbol, { onSuccess: () => refetch() })}
                className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-4 text-[15px] hover:bg-border disabled:opacity-50"
              >
                <Plus size={16} aria-hidden />
                지켜보기
              </button>
            )}
            <button
              type="button"
              onClick={() => setHoldTarget({ symbol: data.symbol, market: data.market, nameKo: data.nameKo, nameEn: data.nameEn, holding: myHolding })}
              className="pressable inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-[15px] font-medium text-white hover:bg-primary-hover"
            >
              {data.holding ? "내 기록 고치기" : "샀어요"}
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_370px] xl:items-start">
        <div className={PANEL}>
          {data.bars.length ? <PlanChart bars={data.bars} lines={lines} levels={data.levels} market={data.market} /> : <p className="text-[15px] text-text-muted">차트에 쓸 가격이 아직 없어요. 지켜보는 종목에 넣으면 다음 날부터 채워져요.</p>}
        </div>
        <div className="grid gap-4 md:max-xl:grid-cols-2">
          <StancesPanel symbol={data.symbol} />
          <div className={PANEL}>
            <MyPosition d={data} />
          </div>
        </div>
      </div>

      {/* 깊게 분석은 미국 종목용 스킬(us-stock-analysis)이라 한국 종목은 아직 없다 */}
      {data.market === "us" && (
        <div className={PANEL}>
          <DeepAnalysis symbol={data.symbol} />
        </div>
      )}

      <StockInfoSheet target={infoOpen ? data : null} onClose={() => setInfoOpen(false)} />
      <HoldingSheet
        target={holdTarget}
        onClose={() => {
          setHoldTarget(null);
          void refetch();
        }}
      />
    </div>
  );
}

function MyPosition({ d }: { d: StockDetail }) {
  const h = d.holding;
  const close = d.lastClose;
  return (
    <section aria-labelledby="mine-title">
      <SectionTitle id="mine-title" aside={d.trades.length ? `매매 ${d.trades.length}번` : undefined}>
        내 기록
      </SectionTitle>
      {h ? (
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-[14px] tabular-nums sm:grid-cols-3">
          <div>
            <dt className="text-[12px] text-text-muted">몇 주, 산 값</dt>
            <dd>
              {h.shares}주, {money(h.avgCost, d.market)}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-text-muted">수익</dt>
            <dd className={close != null ? (close >= h.avgCost ? "text-up" : "text-down") : ""}>
              {close != null ? `${close >= h.avgCost ? "+" : "−"}${money(Math.abs((close - h.avgCost) * h.shares), d.market)} (${(((close / h.avgCost) - 1) * 100).toFixed(1)}%)` : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-text-muted">이 밑이면 팔기</dt>
            <dd>
              {h.stopPrice != null ? (
                <>
                  {money(h.stopPrice, d.market)}
                  {close != null && <span className="text-text-muted"> ({(((close - h.stopPrice) / close) * 100).toFixed(1)}% 위)</span>}
                </>
              ) : (
                <span className="text-primary-hover">없음</span>
              )}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="mt-2 text-[15px] text-text-secondary">{d.watching ? "지켜보는 종목이에요. 아직 갖고 있지 않아요." : "갖고 있지 않은 종목이에요."}</p>
      )}
      {d.trades.length > 0 && (
        <ul className="mt-4 border-t border-border">
          {d.trades.map((tr) => (
            <li key={tr.id} className="flex items-center gap-3 border-b border-border py-2 text-[14px] tabular-nums last:border-b-0">
              <span className="w-24 shrink-0 text-text-muted">{tr.date}</span>
              <span className="flex-1">
                {tr.side === "buy" ? "샀음" : "팔았음"} {tr.shares}주 {money(tr.price, d.market)}
              </span>
              {tr.realizedPnl != null && (
                <span className={tr.realizedPnl >= 0 ? "text-up" : "text-down"}>
                  {tr.realizedPnl >= 0 ? "+" : "−"}
                  {money(Math.abs(tr.realizedPnl), d.market)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <Link href="/my#records" className="pressable mt-3 inline-flex min-h-10 items-center text-[14px] font-semibold text-primary-text">
        매매 적기
      </Link>
    </section>
  );
}
