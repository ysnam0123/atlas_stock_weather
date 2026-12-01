"use client";

import type { AiSignal, MyHolding, MyResponse, MyWatchItem } from "@atlas/contracts";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { changeText, displayName, money, stopStatus, summaryLine } from "@/features/my/format";
import { type PriceView, priceView, useQuotes } from "@/features/quotes/use-quotes";
import { inView, type MarketView } from "@/shared/store/market-view";
import { ConditionDots } from "@/shared/ui/condition-dots";
import { Panel } from "@/shared/ui/panel";
import { PriceRuler } from "@/shared/ui/price-ruler";
import { TextTabs } from "@/shared/ui/text-tabs";

type Tab = "mine" | "watch";
const TABS = [
  { value: "mine", label: "내 종목" },
  { value: "watch", label: "관심 종목" },
] as const;

const signedMoney = (n: number, h: MyHolding) => `${n >= 0 ? "+" : "−"}${money(Math.abs(n), h.market)}`;

/**
 * 내 종목 | 관심 종목. 보유는 가격 자(손절·평단·목표·지금), 관심은 AI 매수 규칙 조건을 몇 개 통과했는지.
 * 가격은 토스 실시간(없으면 종가), 손절 상태는 종가로 판단한다 (절대 규칙 6).
 */
export function MyStocksPanel({
  my,
  failed,
  view,
  sellSignals,
}: {
  my: MyResponse | undefined;
  failed: boolean;
  view: MarketView;
  /** AI 규칙 매도 신호가 나온 내 종목 */
  sellSignals: AiSignal[];
}) {
  const [tab, setTab] = useState<Tab>("mine");
  const holdings = (my?.holdings ?? []).filter((h) => inView(h.market, view));
  const watch = (my?.watchlist ?? []).filter((w) => inView(w.market, view));
  const { quotes } = useQuotes([...holdings, ...watch].map((x) => x.symbol));
  const selling = new Set(sellSignals.map((s) => s.symbol));

  const summaries = my
    ? [
        inView("us", view) && my.summary && holdings.some((h) => h.market === "us")
          ? summaryLine(my.summary, "us", holdings.filter((h) => h.market === "us").length)
          : null,
        inView("kr", view) && my.summaryKr ? summaryLine(my.summaryKr, "kr", holdings.filter((h) => h.market === "kr").length) : null,
      ].filter(Boolean)
    : [];

  return (
    <Panel aria-label="내 종목과 관심 종목">
      <TextTabs tabs={TABS} value={tab} onChange={setTab} idPrefix="my-stocks" />
      <div id="my-stocks-panel" role="tabpanel" aria-labelledby={`my-stocks-${tab}`}>
        {failed ? (
          <p className="mt-2 text-[15px] text-text-muted">내 종목 데이터 없음</p>
        ) : !my ? (
          <div className="mt-3 h-28 rounded-2xl bg-surface motion-safe:animate-pulse" aria-busy="true" />
        ) : tab === "mine" ? (
          <>
            {summaries.length > 0 && (
              <p className="text-[13px] leading-relaxed text-text-muted tabular-nums">
                {summaries.map((line) => (
                  <span key={line as string} className="block">
                    {line}
                  </span>
                ))}
              </p>
            )}
            {holdings.length === 0 ? (
              <Empty text="보유 종목을 넣으면 손절가까지 거리와 AI 판단이 여기에 나와요." />
            ) : (
              <ul className="mt-1">
                {holdings.map((h) => (
                  <HoldingRow key={h.symbol} h={h} view={priceView(quotes.get(h.symbol), h)} selling={selling.has(h.symbol)} />
                ))}
              </ul>
            )}
          </>
        ) : watch.length === 0 ? (
          <Empty text="사고 싶은 종목을 관심에 넣으면 AI 매수 규칙으로 남은 조건을 알려드려요." />
        ) : (
          <ul className="mt-1">
            {watch.map((w) => (
              <WatchRow key={w.symbol} w={w} view={priceView(quotes.get(w.symbol), w)} />
            ))}
          </ul>
        )}
      </div>
      <Link href="/my" className="pressable mt-2 inline-flex min-h-11 items-center text-[14px] text-text-secondary">
        내 종목 관리
        <ChevronRight size={16} aria-hidden />
      </Link>
    </Panel>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
      <p className="text-[15px] leading-normal text-text-secondary">{text}</p>
      <Link href="/search" className="pressable inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-[15px] font-medium text-white">
        종목 추가
      </Link>
    </div>
  );
}

const ROW = "border-t border-border py-4 first:border-t-0";

function NameBlock({ symbol, name, meta }: { symbol: string; name: string; meta: string }) {
  return (
    <div className="min-w-0">
      <Link href={`/stocks/${encodeURIComponent(symbol)}`} className="block truncate text-[16px] font-semibold hover:underline">
        {name}
      </Link>
      <span className="text-[13px] text-text-muted">{meta}</span>
    </div>
  );
}

function HoldingRow({ h, view, selling }: { h: MyHolding; view: PriceView; selling: boolean }) {
  const pnl = view.price != null ? (view.price - h.avgCost) * h.shares : null;
  const change = changeText(view.price != null ? (view.price / h.avgCost - 1) * 100 : null);
  const status = stopStatus(h);
  return (
    <li className={ROW}>
      <div className="flex justify-between gap-3">
        <NameBlock symbol={h.symbol} name={displayName(h)} meta={`${h.symbol}, ${h.shares}주`} />
        <div className="shrink-0 text-right tabular-nums">
          <div className="text-[16px] font-semibold">{view.price != null ? money(view.price, h.market) : "—"}</div>
          {change && pnl != null && (
            <div className={`text-[12px] ${change.tone}`}>
              {change.text} {signedMoney(pnl, h)}
            </div>
          )}
        </div>
      </div>
      {selling ? (
        <p className="mt-2 text-[14px] font-medium text-primary-text">AI 규칙이 파는 자리라고 봐요</p>
      ) : (
        h.stopPrice != null && <p className="mt-2 text-[14px] text-text-secondary">{status.text}</p>
      )}
      <PriceRuler
        now={view.price}
        market={h.market}
        marks={[
          ...(h.stopPrice != null ? [{ kind: "stop" as const, value: h.stopPrice }] : []),
          { kind: "avg" as const, value: h.avgCost },
          ...(h.targetPrice != null ? [{ kind: "target" as const, value: h.targetPrice }] : []),
        ]}
      />
    </li>
  );
}

function WatchRow({ w, view }: { w: MyWatchItem; view: PriceView }) {
  const r = w.readiness;
  const left = r?.checks.filter((c) => !c.pass) ?? [];
  return (
    <li className={ROW}>
      <div className="flex items-center justify-between gap-3">
        <NameBlock symbol={w.symbol} name={displayName(w)} meta={w.symbol} />
        <span className="shrink-0 text-[16px] font-semibold tabular-nums">{view.price != null ? money(view.price, w.market) : "—"}</span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-[13px] leading-snug text-text-secondary">
          {!r
            ? w.market === "kr"
              ? "한국 종목은 아직 AI 규칙으로 판정하지 않아요"
              : "일봉이 쌓이면 AI 규칙으로 판정해요"
            : left.length === 0
              ? "조건을 모두 통과했어요"
              : `남은 조건: ${left.map((c) => (c.key === "market" ? "맑은 시장" : c.label)).join(", ")}`}
        </span>
        {r && <ConditionDots passed={r.checks.length - left.length} total={r.checks.length} />}
      </div>
    </li>
  );
}
