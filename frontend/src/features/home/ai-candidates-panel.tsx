"use client";

import type { AiDuelResponse, Market } from "@atlas/contracts";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { buyCandidates, VERSION_NAME } from "@/features/ai/signals";
import { displayName, marketName, money } from "@/shared/lib/format";
import { priceView, useQuotes } from "@/shared/hooks/use-quotes";
import { MarketTabs, useMarketTab } from "@/shared/ui/market-tabs";
import { Panel } from "@/shared/ui/panel";
import { PriceBlock, StockRow } from "@/shared/ui/stock-parts";

const SHOW = 3;

/**
 * AI 매수 후보 (미국·한국 계좌 따로, 한 박스에서 전환): 규칙이 고른 조건부 매수·보류 종목. 진입·손절·목표는 스크립트 값 그대로 (절대 규칙 2).
 * 규칙 검증(끝난 거래 30번, 비용 뺀 성적)이 생기기 전까지 "검증 전"으로 표시한다 (docs/roadmap.md C1~C4).
 */
export function AiCandidatesPanel({
  accounts,
  now,
}: {
  /** 볼 시장마다 AI 계좌 응답. 두 개면 제목 옆 미국 | 한국 전환 */
  accounts: { market: Market; ai: AiDuelResponse | undefined; failed: boolean }[];
  now: Date;
}) {
  const markets = accounts.map((a) => a.market);
  const [market, setMarket] = useMarketTab(markets, now);
  const { ai, failed } = accounts.find((a) => a.market === market) ?? { ai: undefined, failed: false };
  const all = buyCandidates(ai);
  const shown = all.slice(0, SHOW);
  const { quotes } = useQuotes(shown.map((c) => c.signal.symbol));
  const multi = markets.length > 1;

  return (
    <Panel aria-labelledby="ai-buy-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="ai-buy-title" className="flex items-center gap-2 text-[19px] font-semibold tracking-[-0.01em]">
          AI 매수 후보{!multi && <span className="text-[15px] font-normal text-text-muted">{marketName(market)}</span>}
          <span className="rounded-full bg-surface px-2.5 py-0.5 text-[12px] font-normal tracking-normal text-text-muted">검증 전</span>
        </h2>
        <MarketTabs markets={markets} value={market} onChange={setMarket} idPrefix="ai-buy" />
      </div>

      <div id="ai-buy-panel" role={multi ? "tabpanel" : undefined} aria-labelledby={multi ? `ai-buy-${market}` : undefined}>
      {failed ? (
        <p className="mt-2 text-[15px] text-text-muted">AI 데이터 없음</p>
      ) : !ai ? (
        <div className="mt-3 h-24 rounded-2xl bg-surface motion-safe:animate-pulse" aria-busy="true" />
      ) : !ai.accounts.length ? (
        <p className="mt-2 text-[15px] leading-normal text-text-secondary">아직 AI 계좌가 없어요. AI 대결에서 시작 자금을 정하면 다음 실행부터 후보가 나와요.</p>
      ) : shown.length === 0 ? (
        <p className="mt-2 text-[15px] leading-normal text-text-secondary">오늘은 규칙을 통과한 종목이 없어요. 정상적인 결과예요.</p>
      ) : (
        <ul className="mt-1">
          {shown.map(({ signal: s, versions }) => {
            const view = priceView(quotes.get(s.symbol), { market, lastClose: s.lastClose ?? s.closePrice, changePct: null });
            // 원칙형만 조건부 매수가가 있다. 도전형은 다음 날 시가에 산다
            const trigger = s.limitPrice != null && s.triggerPrice != null ? money(s.triggerPrice, market) : null;
            const plan =
              s.verdict === "buy"
                ? trigger
                  ? `${trigger} 넘으면 사요 (${money(s.limitPrice!, market)}까지)`
                  : "다음 거래일 시가에 사요"
                : "시장이 맑아지면 사요";
            return (
              <StockRow
                key={s.symbol}
                symbol={s.symbol}
                name={displayName(s)}
                sub={`${versions.map((v) => VERSION_NAME[v]).join("·")}, ${plan}`}
                right={<PriceBlock view={view} />}
              />
            );
          })}
        </ul>
      )}
      </div>

      <Link href="/ai" className="pressable mt-2 inline-flex min-h-11 items-center text-[14px] text-text-secondary">
        {all.length > SHOW ? `후보 ${all.length}개 전부, 규칙 성적` : "AI 대결에서 규칙 성적 보기"}
        <ChevronRight size={16} aria-hidden />
      </Link>
    </Panel>
  );
}
