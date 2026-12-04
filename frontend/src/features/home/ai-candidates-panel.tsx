"use client";

import type { AiDuelResponse, MarketCondition } from "@atlas/contracts";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { buyCandidates, VERSION_NAME } from "@/features/ai/signals";
import { CONDITION } from "@/features/market/format";
import { displayName, marketName, money } from "@/shared/lib/format";
import { priceView, useQuotes } from "@/shared/hooks/use-quotes";
import { Panel } from "@/shared/ui/panel";
import { PriceRuler } from "@/shared/ui/price-ruler";
import { PriceBlock, StockTitle } from "@/shared/ui/stock-parts";

const SHOW = 4;

/**
 * AI 매수 후보 (미국·한국 계좌 따로): 규칙이 고른 조건부 매수·보류 종목. 진입·손절·목표는 스크립트 값 그대로 (절대 규칙 2).
 * 규칙 검증(끝난 거래 30번, 비용 뺀 성적)이 생기기 전까지 "검증 전"으로 표시한다 (docs/roadmap.md C1~C4).
 */
export function AiCandidatesPanel({
  ai,
  failed,
  condition,
}: {
  ai: AiDuelResponse | undefined;
  failed: boolean;
  condition: MarketCondition | null;
}) {
  const market = ai?.market ?? "us";
  const all = buyCandidates(ai);
  const shown = all.slice(0, SHOW);
  const { quotes } = useQuotes(shown.map((c) => c.signal.symbol));
  const weather = condition ? CONDITION[condition].label : null;

  return (
    <Panel aria-labelledby={`ai-buy-title-${market}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={`ai-buy-title-${market}`} className="text-[19px] font-semibold tracking-[-0.01em]">
          AI 매수 후보 <span className="text-[15px] font-normal text-text-muted">{marketName(market)}</span>
        </h2>
        <span className="rounded-full bg-surface px-2.5 py-0.5 text-[12px] text-text-muted">검증 전</span>
      </div>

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
            return (
              <li key={s.symbol} className="border-t border-border py-4 first:border-t-0">
                <div className="flex justify-between gap-3">
                  <StockTitle symbol={s.symbol} name={displayName(s)} meta={`${s.symbol}, ${versions.map((v) => VERSION_NAME[v]).join("·")}`} />
                  <PriceBlock view={view} />
                </div>
                <p className="mt-1 text-[13px] leading-snug text-text-secondary">
                  {s.verdict === "buy"
                    ? trigger
                      ? `${trigger}를 넘으면 사요. ${money(s.limitPrice!, market)}보다 비싸면 안 사고, 다음 거래일 하루만 봐요.`
                      : "다음 거래일 시가에 사요."
                    : `${trigger ? `${trigger}를 넘으면 사는 자리예요. ` : ""}지금은 시장이 ${weather ?? "맑지 않아"}서 기다려요.`}
                </p>
                <PriceRuler
                  now={view.price}
                  market={market}
                  marks={[
                    ...(s.stopPrice != null ? [{ kind: "stop" as const, value: s.stopPrice }] : []),
                    ...(trigger && s.triggerPrice != null ? [{ kind: "trigger" as const, value: s.triggerPrice }] : []),
                    ...(s.targetPrice != null ? [{ kind: "target" as const, value: s.targetPrice }] : []),
                  ]}
                />
              </li>
            );
          })}
        </ul>
      )}

      <Link href="/ai" className="pressable mt-2 inline-flex min-h-11 items-center text-[14px] text-text-secondary">
        {all.length > SHOW ? `후보 ${all.length}개 전부, 규칙 성적` : "AI 대결에서 규칙 성적 보기"}
        <ChevronRight size={16} aria-hidden />
      </Link>
    </Panel>
  );
}
