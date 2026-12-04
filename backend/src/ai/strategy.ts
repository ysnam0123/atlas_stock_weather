// AI 모의 계좌 공통 타입·계산과 규칙 v1 "도전형" (docs/ai-duel.md, 2026-12-04 사용자 결정으로 개편).
// 도전형은 스톡비 모멘텀 버스트(stockbee-momentum-burst-screener)다. 3~5일 짧게 들고, 날씨가 흐려도 산다(크기만 줄인다).
// 숫자는 전부 스킬 문서에서 가져온다. 종목 점수는 스킬 스크립트(scripts/skills/burst_local.py)가 매기고, 여기서는 그 결과로
// 사고·팔고·수량을 정한다. 전부 결정론적 계산이다 (절대 규칙 2). 시장별 차이(호가·표기·비용)는 markets.ts가 넘긴다.

import { type AiMarketRules, US_AI } from './markets.js';

export interface Bar {
  date: string; // 장 날짜 (미국은 뉴욕, 한국은 한국)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type Condition = 'clear' | 'cloudy' | 'rain';

export interface Check {
  key: string;
  label: string;
  pass: boolean;
  detail: string;
}

export const sma = (values: number[], n: number): number | null =>
  values.length < n ? null : values.slice(-n).reduce((a, b) => a + b, 0) / n;

export function atr(bars: Bar[], period = 14): number | null {
  if (bars.length < period + 1) return null;
  const recent = bars.slice(-(period + 1));
  let sum = 0;
  for (let i = 1; i < recent.length; i++) {
    const prev = recent[i - 1].close;
    const { high, low } = recent[i];
    sum += Math.max(high - low, Math.abs(high - prev), Math.abs(low - prev));
  }
  return sum / period;
}

/** 신호에 붙는 셋업 이름. 도전형은 스킬 트리거, 원칙형은 vcp */
export const SETUP_LABEL: Record<string, string> = {
  '4pct_breakout': '+4% 돌파 (거래량 증가)',
  dollar_breakout: '하루 $0.90 이상 상승',
  range_expansion: '최근 3일보다 넓은 하루 범위',
  vcp: 'VCP (변동성 수축 뒤 피벗 돌파 대기)',
};

export const EXIT_LABEL: Record<string, string> = {
  stop: '손절가 도달',
  burst_profit: '하루 +10% 급등, 이익 지키기',
  no_follow: '3거래일째 산 값 아래, 이어지는 힘 없음',
  time: '5거래일 보유 끝',
  trail: '고점에서 10% 내려옴 (추적 손절)',
  breakeven: '본전 손절',
  market: '시장 비 (조정 들어감)',
  partial_20: '+20% 일부 익절',
  partial_50: '+50% 일부 익절',
};

/** "2026-10-13" → "10월 13일" */
export const monthDay = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일`;

const CONDITION_KO: Record<Condition, string> = { clear: '맑음', cloudy: '흐림', rain: '비' };

/** 매수 판단 한 건. 두 규칙이 같은 모양으로 낸다 (ai_signals 한 줄) */
export interface BuyEvaluation {
  verdict: 'buy' | 'hold' | 'watch';
  checks: Check[];
  setups: string[];
  closePrice: number;
  /** 도전형: 신호 종가(다음 날 시가에 산다, 수량 계산 기준). 원칙형: 조건부 매수가 */
  triggerPrice: number;
  /** 원칙형: 이 가격보다 높게는 사지 않는다 */
  limitPrice: number | null;
  stopPrice: number;
  targetPrice: null;
  reasonKo: string;
  exitPlanKo: string;
}

/**
 * vcp-screener가 찾은 변동성 수축 패턴 (scripts/skills/vcp_local.py). 원칙형이 쓴다
 */
export interface VcpInfo {
  valid: boolean;
  /** Pre-breakout | Breakout | Extended | ... */
  state: string;
  rating: string;
  score: number;
  pivot: number;
  /** 마지막 수축 저점 (breakout-trade-planner 손절 기준) */
  lastLow: number | null;
  contractions: number;
  /** 종가가 피벗에서 몇 % (음수면 아래) */
  distancePct: number;
  /** 추세 템플릿 7개 중 통과 개수와 스킬의 통과 판정 */
  template: { passed: boolean; criteria: number; total: number } | null;
  /** 상대 강도 순위 추정 (0~100) */
  rsRank: number | null;
  close: number;
}

// ---------------------------------------------------------------- 도전형 (v1)

/** stockbee-momentum-burst-screener 결과 한 줄 (adapters/burst.adapter.ts) */
export interface BurstInfo {
  symbol: string;
  date: string;
  state: string;
  rating: string;
  score: number;
  triggers: string[];
  dayGainPct: number;
  volumeRatio: number;
  closeLocationPct: number;
  baseDays: number;
  riskPctToStop: number;
  entry: number;
  stop: number;
  failures: string[];
  rejects: string[];
}

export const CHALLENGER = {
  /** 스킬 점수 80 이상 = 등급 A·A- (score_to_rating). 스킬이 "바로 볼 Day 1 후보"로 보는 선 */
  minScore: 80,
  /** 관찰로 남기는 선 (WATCH_ONLY, 55점) */
  watchScore: 55,
  /** position-sizer sizing_methodologies.md: 새 전략은 고정 비율 위험 1%로 시작 */
  riskPct: 0.01,
  /** position-sizer CLI 예시의 종목당 상한 10% */
  maxPositionPct: 0.1,
  /** position-sizer: 열린 위험 합이 8%를 넘으면 새로 사지 않는다 */
  maxHeatPct: 0.08,
  /** entry_exit_rules.md 청산 템플릿: 하루 +10% 이상이면 이익 지키기 */
  profitDayPct: 0.1,
  /** "3~5거래일 뒤 다시 본다": 3거래일째 산 값 아래면 실패, 5거래일째에는 정리 */
  followThroughDay: 3,
  maxDays: 5,
} as const;

/** 시장 날씨 → 스킬의 시장 관문 값 (점수 5·3·0점) */
export const marketGate = (c: Condition | null): 'allowed' | 'neutral' | 'restrictive' =>
  c === 'clear' ? 'allowed' : c === 'rain' ? 'restrictive' : 'neutral';

/**
 * 도전형 판단: 스킬 점수 80 이상이면 산다. 스킬은 시장이 비(restrictive)면 "직접 검토만"으로 돌리지만,
 * 도전형은 그 한 가지를 일부러 따르지 않는다 (2026-12-04 사용자 결정). 대신 수량은 비중 상한 안에서만.
 * 신호 날 종가로 판단하고 다음 날 시가에 산다. 손절은 신호 날 저가.
 */
export function evaluateChallenger(b: BurstInfo, condition: Condition | null, ceiling: number | null, px: AiMarketRules = US_AI): BuyEvaluation {
  const fmt = px.fmt;
  const ok = b.rejects.length === 0;
  const checks: Check[] = [
    {
      key: 'market',
      label: '시장 (크기만 조절)',
      pass: true,
      detail: `날씨 ${condition ? CONDITION_KO[condition] : '없음'}${ceiling != null ? `, 주식 비중 ${ceiling}%까지만` : ''}. 도전형은 날씨와 상관없이 삽니다`,
    },
    {
      key: 'trigger',
      label: '버스트 트리거',
      pass: b.triggers.some((t) => t in SETUP_LABEL),
      detail: b.triggers.length ? `${b.triggers.map((t) => SETUP_LABEL[t] ?? t).join(', ')} (하루 ${b.dayGainPct >= 0 ? '+' : ''}${b.dayGainPct.toFixed(1)}%)` : '트리거 없음',
    },
    {
      key: 'volume',
      label: '거래량 증가',
      pass: b.volumeRatio >= 1,
      detail: `전날·20일 평균 대비 ${b.volumeRatio.toFixed(1)}배`,
    },
    {
      key: 'close',
      label: '고가 근처 마감',
      pass: b.closeLocationPct >= 50,
      detail: `하루 범위의 ${b.closeLocationPct.toFixed(0)}% 위치에서 마감 (50% 아래면 감점)`,
    },
    {
      key: 'base',
      label: '앞선 횡보',
      pass: b.baseDays >= 3,
      detail: b.baseDays ? `오르기 전 ${b.baseDays}거래일 좁게 쉼` : '앞선 횡보 없음',
    },
    {
      key: 'risk',
      label: '손절까지 10% 안',
      pass: b.riskPctToStop > 0 && b.riskPctToStop <= 10,
      detail: `손절가(오늘 저가) ${fmt(b.stop)}까지 −${b.riskPctToStop.toFixed(1)}%`,
    },
    {
      key: 'clean',
      label: '실패 신호 없음',
      pass: !b.failures.some((f) => f === 'prior_3day_runup' || f === 'recent_4pct_breakdown'),
      detail: b.failures.length ? b.failures.map((f) => FAILURE_KO[f] ?? f).join(', ') : '앞선 3일 급등·최근 −4% 급락 없음',
    },
    {
      key: 'score',
      label: `스킬 점수 ${CHALLENGER.minScore}점 이상`,
      pass: ok && b.score >= CHALLENGER.minScore,
      detail: ok ? `${b.score}점 (등급 ${b.rating})` : `스킬이 제외: ${b.rejects.map((r) => REJECT_KO[r] ?? r).join(', ')}`,
    },
  ];
  const verdict: BuyEvaluation['verdict'] = ok && b.score >= CHALLENGER.minScore ? 'buy' : 'watch';
  const reasonKo =
    verdict === 'buy'
      ? `모멘텀 버스트 점수 ${b.score}점이라, 다음 거래일 시가에 삽니다. 시가가 손절가 ${fmt(b.stop)} 아래면 사지 않아요.`
      : `점수 ${ok ? `${b.score}점` : '제외'}라 ${CHALLENGER.minScore}점에 못 미쳐 관찰만 합니다.`;
  return {
    verdict,
    checks,
    setups: b.triggers.filter((t) => t in SETUP_LABEL),
    closePrice: b.entry,
    triggerPrice: b.entry,
    limitPrice: null,
    stopPrice: b.stop,
    targetPrice: null,
    reasonKo,
    exitPlanKo: challengerExitPlan(b.stop, px),
  };
}

const FAILURE_KO: Record<string, string> = {
  prior_3day_runup: '앞선 3일 연속 상승',
  recent_4pct_breakdown: '최근 −4% 급락',
  wide_prior_base: '앞선 횡보가 넓음',
  weak_close_location: '저가 쪽 마감',
  stale_bar_tolerated: '지난 봉',
};

const REJECT_KO: Record<string, string> = {
  no_momentum_burst_trigger: '트리거 없음',
  risk_too_wide: '손절까지 10% 넘음',
  below_min_price: '가격 하한 미달',
  below_min_volume: '거래량 하한 미달',
  insufficient_history: '일봉 부족',
  stale_price_data: '오늘 봉 없음',
  invalid_stop_reference: '손절 기준 없음',
};

export function challengerExitPlan(stop: number, px: AiMarketRules = US_AI): string {
  return [
    `손절: 신호 날 저가 ${px.fmt(stop)}에 닿으면 그 가격에 정리`,
    `하루에 +${CHALLENGER.profitDayPct * 100}% 넘게 오르면 다음 날 시가에 정리 (이익 지키기)`,
    `${CHALLENGER.followThroughDay}거래일째 종가가 산 값 아래면 다음 날 시가에 정리 (이어지는 힘 없음)`,
    `${CHALLENGER.maxDays}거래일째 종가로 보유 끝, 다음 날 시가에 정리`,
  ].join('\n');
}

/**
 * 수량: 위험 1% (손절되면 계좌의 1%), 종목당 10%, 현금, 비중 상한 남은 몫, 열린 위험 8% 안에서.
 * heatUsed: 이미 열린 위험 합 (계좌 대비 비율)
 */
export function sizeChallenger(input: { equity: number; cash: number; entry: number; stop: number; room: number; heatUsed: number }): number {
  const risk = input.entry - input.stop;
  if (risk <= 0 || input.entry <= 0) return 0;
  const heatLeft = Math.max(0, CHALLENGER.maxHeatPct - input.heatUsed) * input.equity;
  const byRisk = Math.min(input.equity * CHALLENGER.riskPct, heatLeft) / risk;
  const byCap = (input.equity * CHALLENGER.maxPositionPct) / input.entry;
  return Math.max(0, Math.floor(Math.min(byRisk, byCap, input.cash / input.entry, input.room / input.entry)));
}

/** 내 계좌 기준 수량: 총 투자금에 같은 계산을 적용 (현금·비중은 총 투자금, 열린 위험은 0으로 본다) */
export function mySizeChallenger(capital: number | null, entry: number | null, stop: number | null) {
  if (!capital || entry == null || stop == null) return null;
  const shares = sizeChallenger({ equity: capital, cash: capital, entry, stop, room: capital, heatUsed: 0 });
  return shares > 0 ? { shares, amount: shares * entry, risk: shares * (entry - stop) } : null;
}

export interface OpenPosition {
  entryPrice: number;
  stopPrice: number;
  pendingExit: string | null;
}

export type Step =
  | { kind: 'exit'; price: number; reason: string }
  | { kind: 'pending'; reason: string }
  | { kind: 'hold' };

/**
 * 도전형 보유 포지션에 새 봉 하나. session: 산 날을 1로 센 보유 거래일.
 * 손절은 장중에 닿은 가격(갭이면 시가), 종가 규칙은 다음 날 시가에 판다.
 */
export function stepChallenger(pos: OpenPosition, bar: Bar, prevClose: number, session: number): Step {
  if (pos.pendingExit) return { kind: 'exit', price: bar.open, reason: pos.pendingExit };
  if (bar.open <= pos.stopPrice) return { kind: 'exit', price: bar.open, reason: 'stop' };
  if (bar.low <= pos.stopPrice) return { kind: 'exit', price: pos.stopPrice, reason: 'stop' };
  if (bar.close >= prevClose * (1 + CHALLENGER.profitDayPct)) return { kind: 'pending', reason: 'burst_profit' };
  if (session >= CHALLENGER.maxDays) return { kind: 'pending', reason: 'time' };
  if (session >= CHALLENGER.followThroughDay && bar.close <= pos.entryPrice) return { kind: 'pending', reason: 'no_follow' };
  return { kind: 'hold' };
}

// ---------------------------------------------------------------- 내 보유 종목

export interface HoldingExit {
  reason: 'stop';
  detail: string;
  /** 지금까지 이어진 조건의 첫날 (그날 종가로 처음 걸렸다) */
  since: string;
  /** since부터 오늘까지 거래일 수. 1이면 오늘 처음 걸렸다 */
  days: number;
}

/**
 * 내 보유 종목을 원칙형 규칙으로 보면 팔 자리인가: 종가가 손절가 이하. 손절가가 없으면 원칙형이 평단 −8%를 넘긴다.
 * 조건이 언제부터 이어졌는지도 센다. 몇 주째 손절가 아래인 종목을 "오늘 생긴 일"처럼 알리지 않으려고 (2026-12-02 사용자 피드백).
 */
export function evaluateHolding(input: { bars: Bar[]; stopPrice: number | null; stopNote?: string; prices?: AiMarketRules }): HoldingExit | null {
  const fmt = (input.prices ?? US_AI).fmt;
  const { bars, stopPrice } = input;
  const last = bars[bars.length - 1];
  if (!last || stopPrice == null || last.close > stopPrice) return null;
  let i = bars.length - 1;
  while (i >= 0 && bars[i].close <= stopPrice) i--;
  const days = bars.length - 1 - i;
  const since = bars[bars.length - days].date;
  const what = `손절가 ${fmt(stopPrice)}${input.stopNote ? `(${input.stopNote})` : ''}`;
  const detail =
    days <= 1
      ? `${what} 아래로 오늘 처음 마감 (종가 ${fmt(last.close)})`
      : `${what} 아래에서 ${days}거래일째 마감 중, ${monthDay(since)}부터 (종가 ${fmt(last.close)})`;
  return { reason: 'stop', detail, since, days };
}
