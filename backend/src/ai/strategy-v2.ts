// AI 규칙 v2 "원칙형" (docs/ai-duel.md, 2026-12-04 사용자 결정으로 개편). 도전형과 같은 자금으로 나란히 돌려 비교한다.
// 사기: 미너비니. 추세 템플릿·VCP는 vcp-screener 스크립트가 판정하고, 진입·손절·수량은 breakout-trade-planner의
//   계산(risk_calculator.py, plan_breakout_trades.py)을 그대로 옮겼다. 시장은 맑을 때만 산다 (exposure-coach).
// 팔기: 오닐 CANSLIM (canslim_methodology.md "Stops", "Profit Taking", "Sell Signals").
// 숫자는 전부 스킬 문서에서 가져온다. 범위로 적힌 값(추적 손절 10~15%)은 가장 보수적인 쪽을 쓴다. 전부 결정론적 계산이다 (절대 규칙 2).

import { type Bar, type BuyEvaluation, type Check, type Condition, type VcpInfo } from './strategy.js';
import { type AiMarketRules, US_AI } from './markets.js';

export const PLANNER = {
  /** 조건부 매수가 = 피벗 + 0.1% */
  pivotBufferPct: 0.1,
  /** 피벗보다 2% 넘게 위에서는 사지 않는다 (worst entry) */
  maxChasePct: 2,
  /** 손절가 = 마지막 수축 저점 − 1% */
  stopBufferPct: 1,
  /** worst entry에서 손절까지 8%를 넘으면 사지 않는다 */
  maxRiskPct: 8,
  /** 거래당 위험 0.5% × 등급 배수 */
  baseRiskPct: 0.5,
  maxPositionPct: 10,
  /** 열린 위험 합 6%까지 */
  maxHeatPct: 6,
} as const;

/** risk_calculator.py get_rating_band / SIZING_MULTIPLIER */
export function ratingBand(score: number) {
  if (score >= 90) return 'textbook';
  if (score >= 80) return 'strong';
  if (score >= 70) return 'good';
  if (score >= 60) return 'developing';
  return 'weak';
}
export type RatingBand = ReturnType<typeof ratingBand>;
export const SIZING_MULTIPLIER: Record<RatingBand, number> = { textbook: 1.75, strong: 1.0, good: 0.75, developing: 0, weak: 0 };
const BAND_KO: Record<RatingBand, string> = { textbook: '교과서', strong: '강함', good: '좋음', developing: '덜 됨', weak: '약함' };

export const CANSLIM = {
  /** +15%면 손절가를 산 값으로 */
  breakevenPct: 0.15,
  /** 그 뒤 고점에서 10~15% 아래로 추적 (가장 보수적인 10%) */
  trailPct: 0.1,
  /** +20~25%에서 20~25%, +50%에서 20~25%를 판다 (트리거는 낮은 쪽, 비율은 높은 쪽 25%) */
  partials: [
    { gain: 0.2, fraction: 0.25, reason: 'partial_20' },
    { gain: 0.5, fraction: 0.25, reason: 'partial_50' },
  ],
  /** 내 보유 종목: 손절가가 없으면 평단 −8% (7~8% 중 넓은 쪽, 오닐 "no exceptions") */
  holdingStopPct: 0.08,
} as const;

const CONDITION_KO: Record<Condition, string> = { clear: '맑음', cloudy: '흐림', rain: '비' };

/** derive_trade_prices: 조건부 매수가·최고 매수가·손절가와 worst entry 기준 위험 % */
export function principledPrices(vcp: Pick<VcpInfo, 'pivot' | 'lastLow'>, px: AiMarketRules = US_AI) {
  if (vcp.lastLow == null || vcp.lastLow <= 0 || vcp.pivot <= 0) return null;
  const signal = px.ceil(vcp.pivot * (1 + PLANNER.pivotBufferPct / 100));
  const worst = px.floor(vcp.pivot * (1 + PLANNER.maxChasePct / 100));
  const stop = px.floor(vcp.lastLow * (1 - PLANNER.stopBufferPct / 100));
  if (stop >= signal) return null;
  return { signal, worst, stop, riskPctWorst: ((worst - stop) / worst) * 100 };
}

/**
 * 원칙형 판단 (plan_breakout_trades.py process_candidate의 돌파 전 경로 + 시장 관문).
 * 돌파 전(Pre-breakout)인 유효한 VCP만 조건부 매수 계획을 세운다. 이미 돌파한 종목은 스킬이 장중 확인을 요구해서 관찰로 둔다.
 * 다음 거래일 하루만 유효하고, 돌파 전 상태가 이어지면 다음 날 다시 계획한다.
 */
export function evaluatePrincipled(vcp: VcpInfo, condition: Condition | null, px: AiMarketRules = US_AI): BuyEvaluation | null {
  const fmt = px.fmt;
  const prices = principledPrices(vcp, px);
  if (!prices) return null;
  const band = ratingBand(vcp.score);
  const t = vcp.template;
  const checks: Check[] = [
    {
      key: 'market',
      label: '시장이 맑음',
      pass: condition === 'clear',
      detail: condition === 'clear' ? '시장 판정 맑음: 새 매수 허용' : `시장 판정 ${condition ? CONDITION_KO[condition] : '없음'}: 새 매수 쉼`,
    },
    {
      key: 'template',
      label: '추세 템플릿 (2단계 상승)',
      pass: t?.passed === true,
      detail: t ? `${t.total}개 중 ${t.criteria}개 통과 (6개 이상)${vcp.rsRank != null ? `, 상대 강도 ${vcp.rsRank}` : ''}` : '판정 없음',
    },
    {
      key: 'vcp',
      label: '유효한 VCP',
      pass: vcp.valid,
      detail: vcp.valid ? `수축 ${vcp.contractions}번, 피벗 ${fmt(vcp.pivot)}` : `수축이 점점 좁아지지 않음 (${vcp.contractions}번)`,
    },
    {
      key: 'rating',
      label: 'VCP 등급 좋음 이상',
      pass: SIZING_MULTIPLIER[band] > 0,
      detail: `${Number.isInteger(vcp.score) ? vcp.score : vcp.score.toFixed(1)}점, ${BAND_KO[band]} (70점 이상)`,
    },
    {
      key: 'state',
      label: '돌파 전',
      pass: vcp.state === 'Pre-breakout',
      detail:
        vcp.state === 'Pre-breakout'
          ? `종가가 피벗 ${vcp.distancePct >= 0 ? '+' : ''}${vcp.distancePct.toFixed(1)}%`
          : `${STATE_KO[vcp.state] ?? vcp.state}: 장중 확인 없이는 사지 않음`,
    },
    {
      key: 'risk',
      label: '손절까지 8% 안',
      pass: prices.riskPctWorst <= PLANNER.maxRiskPct,
      detail: `최고 매수가 ${fmt(prices.worst)}에서 손절가 ${fmt(prices.stop)}까지 −${prices.riskPctWorst.toFixed(1)}%`,
    },
  ];
  const stockOk = checks.filter((c) => c.key !== 'market').every((c) => c.pass);
  const verdict: BuyEvaluation['verdict'] = !stockOk ? 'watch' : condition === 'clear' ? 'buy' : 'hold';
  const failed = checks.filter((c) => !c.pass && c.key !== 'market').map((c) => c.label);
  const reasonKo =
    verdict === 'buy'
      ? `조건을 모두 통과했고 시장도 맑아서, 다음 거래일에 ${fmt(prices.signal)}(피벗 + 0.1%)를 넘으면 삽니다. ${fmt(prices.worst)}보다 높게는 사지 않아요.`
      : verdict === 'hold'
        ? '종목 조건은 모두 통과했지만 시장이 맑지 않아 보류합니다.'
        : `${failed.join(', ')} 조건에서 걸려 관찰만 합니다.`;
  return {
    verdict,
    checks,
    setups: ['vcp'],
    closePrice: vcp.close,
    triggerPrice: prices.signal,
    limitPrice: prices.worst,
    stopPrice: prices.stop,
    targetPrice: null,
    reasonKo,
    exitPlanKo: principledExitPlan(prices.signal, prices.stop, px),
  };
}

const STATE_KO: Record<string, string> = {
  Breakout: '이미 돌파',
  'Early-post-breakout': '돌파 직후',
  Extended: '피벗에서 많이 오름',
  Overextended: '너무 많이 오름',
  Damaged: '패턴 깨짐',
  Invalid: '패턴 아님',
};

export function principledExitPlan(entry: number, stop: number, px: AiMarketRules = US_AI): string {
  const fmt = px.fmt;
  return [
    `손절: ${fmt(stop)} (−${(((entry - stop) / entry) * 100).toFixed(1)}%)에 닿으면 그 가격에 정리`,
    `+${CANSLIM.breakevenPct * 100}%(${fmt(entry * (1 + CANSLIM.breakevenPct))})를 넘으면 손절가를 산 값으로, 그 뒤 고점에서 ${CANSLIM.trailPct * 100}% 내려오면 정리`,
    `+20%에서 4분의 1, +50%에서 4분의 1 익절, 나머지는 추세가 이어지는 동안 보유`,
    '시장 날씨가 비가 되면 다음 날 시가에 정리',
  ].join('\n');
}

/** 조건부 매수 체결 (하루만 유효). 시가가 최고 매수가보다 위면 사지 않고, 시가가 이미 위면 시가, 장중에 넘으면 조건 가격 */
export function fillPrincipled(signal: number, limit: number, bar: Bar): { price: number } | { skip: string } | null {
  if (bar.open > limit) return { skip: 'gap' };
  if (bar.open >= signal) return { price: bar.open };
  if (bar.high >= signal) return { price: signal };
  return null;
}

/**
 * calculate_position_size: worst entry 기준 위험 0.5% × 등급 배수, 종목당 10%. 열린 위험 6%를 넘으면 0.
 * 섹터 30% 상한은 종목 섹터 정보가 없어 쓰지 않는다. heatUsedPct: 이미 열린 위험 합 (%)
 */
export function sizePrincipled(input: { equity: number; worst: number; stop: number; score: number; heatUsedPct: number }) {
  const mult = SIZING_MULTIPLIER[ratingBand(input.score)];
  const riskPerShare = input.worst - input.stop;
  if (mult <= 0 || riskPerShare <= 0) return { shares: 0, riskPct: 0 };
  const byRisk = Math.floor((input.equity * (PLANNER.baseRiskPct * mult)) / 100 / riskPerShare);
  const byPos = Math.floor((input.equity * PLANNER.maxPositionPct) / 100 / input.worst);
  const shares = Math.max(0, Math.min(byRisk, byPos));
  const riskPct = ((shares * riskPerShare) / input.equity) * 100;
  if (input.heatUsedPct + riskPct > PLANNER.maxHeatPct) return { shares: 0, riskPct: 0 };
  return { shares, riskPct };
}

/** 내 계좌 기준 수량: 총 투자금에 같은 계산을 적용 (열린 위험은 0으로 본다) */
export function mySize(capital: number | null, worst: number | null, stop: number | null, score: number | null) {
  if (!capital || worst == null || stop == null || score == null) return null;
  const { shares } = sizePrincipled({ equity: capital, worst, stop, score, heatUsedPct: 0 });
  return shares > 0 ? { shares, amount: shares * worst, risk: shares * (worst - stop) } : null;
}

export interface OpenPositionV2 {
  entryPrice: number;
  stopPrice: number;
  breakeven: boolean;
  pendingExit: string | null;
  /** 산 날부터 지금 봉 전까지 가장 높은 고가 */
  peak: number;
  initialShares: number;
  shares: number;
  /** 이미 한 일부 익절 이유 */
  partialsDone: string[];
}

export interface PartialSale {
  shares: number;
  price: number;
  reason: string;
}

/** exit: 남은 수량을 다 판다. keep: 들고 간다 (그날 일부 익절·손절가 변경, 다음 날 시가에 팔 이유가 있으면 pending) */
export type StepV2 =
  | { kind: 'exit'; price: number; reason: string }
  | { kind: 'keep'; stop: number; breakeven: boolean; partials: PartialSale[]; pending: string | null };

/**
 * 원칙형 보유 포지션에 새 봉 하나 (오닐 매도 규칙).
 * 1) 전날 종가 규칙(시장 비)이면 시가에 정리 2) 손절가(갭이면 시가) 3) 일부 익절 (갭이면 시가)
 * 4) 종가가 +15%를 넘으면 손절가를 산 값으로 5) 본전 뒤에는 손절가를 고점 −10%까지 올림 6) 그날 날씨가 비면 다음 날 시가에 정리
 */
export function stepPrincipled(pos: OpenPositionV2, bar: Bar, condition: Condition | null): StepV2 {
  if (pos.pendingExit) return { kind: 'exit', price: bar.open, reason: pos.pendingExit };
  const stopReason = pos.breakeven ? (pos.stopPrice > pos.entryPrice ? 'trail' : 'breakeven') : 'stop';
  if (bar.open <= pos.stopPrice) return { kind: 'exit', price: bar.open, reason: stopReason };
  if (bar.low <= pos.stopPrice) return { kind: 'exit', price: pos.stopPrice, reason: stopReason };

  const partials: PartialSale[] = [];
  let left = pos.shares;
  for (const p of CANSLIM.partials) {
    if (pos.partialsDone.includes(p.reason)) continue;
    const level = pos.entryPrice * (1 + p.gain);
    if (bar.high < level) continue;
    const shares = Math.min(left, Math.floor(pos.initialShares * p.fraction));
    if (shares <= 0) continue;
    partials.push({ shares, price: bar.open >= level ? bar.open : level, reason: p.reason });
    left -= shares;
  }

  let stop = pos.stopPrice;
  let breakeven = pos.breakeven;
  if (!breakeven && bar.close >= pos.entryPrice * (1 + CANSLIM.breakevenPct)) {
    breakeven = true;
    stop = Math.max(stop, pos.entryPrice);
  }
  if (breakeven) stop = Math.max(stop, Math.max(pos.peak, bar.high) * (1 - CANSLIM.trailPct));
  return { kind: 'keep', stop, breakeven, partials, pending: condition === 'rain' && left > 0 ? 'market' : null };
}
