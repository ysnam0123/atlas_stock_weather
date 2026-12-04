import type { AiDuelResponse, AiRuleVersion, AiSignal } from "@atlas/contracts";

/** 규칙 이름 (backend ai.service VERSION_LABEL과 같게) */
export const VERSION_NAME: Record<AiRuleVersion, string> = { v1: "도전형", v2: "원칙형" };

/** 규칙 색: 도전형 파랑, 원칙형 초록 (점·글자) */
export const VERSION_DOT: Record<AiRuleVersion, string> = { v1: "bg-primary", v2: "bg-sector-healthcare" };
export const VERSION_TEXT: Record<AiRuleVersion, string> = { v1: "text-primary", v2: "text-sector-healthcare" };

/** AI 계좌 매도 이유 (backend ai/strategy.ts EXIT_LABEL). 예전 규칙 이유도 지난 거래 표시용으로 남긴다 */
export const EXIT_KO: Record<string, string> = {
  stop: "손절가",
  burst_profit: "하루 +10% 뒤 정리",
  no_follow: "3일째 진입가 아래",
  time: "5거래일 시간 정리",
  trail: "고점 −10% 이탈",
  breakeven: "본전 보호",
  market: "시장 비",
  partial_20: "+20% 일부 매도",
  partial_50: "+50% 일부 매도",
  target: "목표가",
  ma50: "50일선 이탈",
  ema21: "21일 지수선 이탈",
};

/** 대표 계좌: 원칙형 v2 (없으면 첫 계좌) */
export const primaryAccount = (ai: AiDuelResponse | undefined) => ai?.accounts.find((a) => a.version === "v2") ?? ai?.accounts[0];

/** 대표 계좌의 가장 최근 장 신호 */
export function latestSignals(ai: AiDuelResponse | undefined): AiSignal[] {
  const acc = primaryAccount(ai);
  const latest = acc?.signals[0]?.date;
  return (acc?.signals ?? []).filter((s) => s.date === latest);
}

export interface BuyCandidate {
  signal: AiSignal;
  /** 같은 종목을 후보로 낸 규칙들 */
  versions: AiRuleVersion[];
}

/**
 * AI 매수 후보: 두 계좌의 가장 최근 장 신호 중 매수(조건부 주문)·보류. 같은 종목은 하나로 묶고 대표 계좌 값을 쓴다.
 * 매수가 보류보다 먼저, 그 안에서는 계좌 순서.
 */
export function buyCandidates(ai: AiDuelResponse | undefined): BuyCandidate[] {
  const primary = primaryAccount(ai)?.version;
  const bySymbol = new Map<string, BuyCandidate>();
  for (const acc of ai?.accounts ?? []) {
    const latest = acc.signals[0]?.date;
    for (const s of acc.signals) {
      if (s.date !== latest || s.side !== "buy" || (s.verdict !== "buy" && s.verdict !== "hold")) continue;
      const cur = bySymbol.get(s.symbol);
      if (!cur) bySymbol.set(s.symbol, { signal: s, versions: [acc.version] });
      else {
        cur.versions.push(acc.version);
        if (acc.version === primary) cur.signal = s;
      }
    }
  }
  return [...bySymbol.values()].sort((a, b) => (a.signal.verdict === b.signal.verdict ? 0 : a.signal.verdict === "buy" ? -1 : 1));
}
