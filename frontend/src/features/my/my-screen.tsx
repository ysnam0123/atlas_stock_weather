"use client";

import type { MyHolding, MyWatchItem } from "@atlas/contracts";
import { Newspaper, Pencil, Plus, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SectionTitle } from "@/shared/ui/section-title";
import { type PriceView, priceView, useQuotes } from "@/shared/hooks/use-quotes";
import { PANEL } from "@/shared/ui/panel";
import { displayName, money } from "@/shared/lib/format";
import { PriceBlock } from "@/shared/ui/stock-parts";
import { STOP_TONE_CLASS, stopStatus } from "./format";
import { HoldingSheet, type SheetTarget } from "./holding-sheet";
import { TradeLog } from "./trade-log";
import { type InfoTarget, StockInfoSheet } from "./stock-info-sheet";
import { useMy, useRemoveWatch } from "./use-my";

/** 내 종목: 보유(수량·평단가·손절가)와 관심 종목. 행을 누르면 편집 시트 */
export function MyScreen() {
  const { data, isPending, isError, refetch } = useMy();
  const { quotes } = useQuotes([...(data?.holdings ?? []), ...(data?.watchlist ?? [])].map((x) => x.symbol));
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const [info, setInfo] = useState<InfoTarget | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-3 pt-1 pb-3">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="text-[24px] font-semibold tracking-[-0.02em]">내 종목</h1>
          <p className="text-[13px] text-text-muted">가격은 토스증권 실시간</p>
        </div>
        <Link href="/search" className="pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-primary px-5 text-[15px] font-medium text-white hover:bg-primary-hover">
          <Plus size={18} aria-hidden />
          종목 넣기
        </Link>
      </header>

      {isPending ? (
        <div className={`${PANEL} h-60 motion-safe:animate-pulse`} aria-busy="true" aria-label="불러오는 중" />
      ) : isError ? (
        <div className={PANEL}>
          <p className="text-[15px] text-text-secondary">내 종목을 불러오지 못했어요.</p>
          <button type="button" onClick={() => refetch()} className="pressable mt-3 min-h-11 rounded-full bg-surface px-5 text-[15px]">
            다시 시도
          </button>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start">
          <section aria-labelledby="holdings-title" className={PANEL}>
            <SectionTitle id="holdings-title" aside={`${data.holdings.length}종목`}>
              갖고 있는 종목
            </SectionTitle>
            {data.holdings.length ? (
              <ul className="mt-2 -mx-2">
                {data.holdings.map((h) => (
                  <HoldingRow key={h.symbol} h={h} view={priceView(quotes.get(h.symbol), h)} onOpen={() => setSheet({ ...h, holding: h })} onInfo={() => setInfo(h)} />
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[15px] leading-[1.5] text-text-secondary">
                아직 없어요. 종목을 넣고 몇 주를 얼마에 샀는지 적으면, AI들도 그 종목을 들고 있는지 매일 보여줘요.
              </p>
            )}
          </section>

          <section aria-labelledby="watch-title" className={PANEL}>
            <SectionTitle id="watch-title" aside={`${data.watchlist.length}종목`}>
              지켜보는 종목
            </SectionTitle>
            {data.watchlist.length ? (
              <ul className="mt-2 -mx-2">
                {data.watchlist.map((w) => (
                  <WatchRow key={w.symbol} w={w} view={priceView(quotes.get(w.symbol), w)} onBuy={() => setSheet(w)} onInfo={() => setInfo(w)} />
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[15px] leading-[1.5] text-text-secondary">
                사기 전에 지켜볼 종목을 넣어 두세요. 어떤 AI가 사고파는지 볼 수 있어요.
              </p>
            )}
          </section>
        </div>
      )}

      <TradeLog />

      <HoldingSheet target={sheet} onClose={() => setSheet(null)} />
      <StockInfoSheet target={info} onClose={() => setInfo(null)} />
    </div>
  );
}

function InfoButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label} 소식`}
      title="종목 소식: 공시, 분기 실적, 내부자·의원 거래"
      className="pressable grid size-11 shrink-0 place-items-center rounded-full text-text-muted hover:bg-surface hover:text-text"
    >
      <Newspaper size={18} aria-hidden />
    </button>
  );
}

function HoldingRow({ h, view, onOpen, onInfo }: { h: MyHolding; view: PriceView; onOpen: () => void; onInfo: () => void }) {
  const status = stopStatus(h);
  return (
    <li className="flex items-center border-b border-border last:border-b-0">
      <Link href={`/stocks/${encodeURIComponent(h.symbol)}`} className="pressable flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-2 py-3 text-left hover:bg-surface">
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="truncate text-[16px] font-medium">{displayName(h)}</span>
            <span className="shrink-0 text-[13px] text-text-muted">{h.symbol}</span>
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-text-secondary">
            <span className="tabular-nums">
              {h.shares}주, {money(h.avgCost, h.market)}에 삼
            </span>
            <span className={`rounded-full px-2 py-0.5 text-[12px] ${STOP_TONE_CLASS[status.tone]}`}>{status.text}</span>
          </span>
        </span>
        <PriceBlock view={view} showNote />
      </Link>
      <button type="button" onClick={onOpen} aria-label={`${displayName(h)} 내 기록 고치기`} title="몇 주를 얼마에 샀는지 고치기" className="pressable ml-1 grid size-11 shrink-0 place-items-center rounded-full text-text-muted hover:bg-surface hover:text-text">
        <Pencil size={17} aria-hidden />
      </button>
      <InfoButton label={displayName(h)} onClick={onInfo} />
    </li>
  );
}

function WatchRow({ w, view, onBuy, onInfo }: { w: MyWatchItem; view: PriceView; onBuy: () => void; onInfo: () => void }) {
  const remove = useRemoveWatch();
  return (
    <li className="flex items-center gap-2 border-b border-border px-2 py-3 last:border-b-0">
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <Link href={`/stocks/${encodeURIComponent(w.symbol)}`} className="truncate text-[16px] font-medium hover:underline">
            {displayName(w)}
          </Link>
          <span className="shrink-0 text-[13px] text-text-muted">{w.symbol}</span>
        </span>
        <button type="button" onClick={onBuy} className="pressable mt-1 text-[13px] font-medium text-primary-text">
          샀어요
        </button>
      </span>
      <PriceBlock view={view} showNote />
      <InfoButton label={displayName(w)} onClick={onInfo} />
      <button
        type="button"
        aria-label={`${displayName(w)} 관심에서 빼기`}
        disabled={remove.isPending}
        onClick={() => remove.mutate(w.symbol)}
        className="pressable grid size-11 shrink-0 place-items-center rounded-full text-text-muted hover:bg-surface"
      >
        <X size={18} aria-hidden />
      </button>
    </li>
  );
}
