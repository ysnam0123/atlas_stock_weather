import type { AiDuelResponse, AiRuleVersion, AiSignal } from "@atlas/contracts";

/** 대표 계좌: 더 엄격한 v2 (없으면 첫 계좌) */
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
