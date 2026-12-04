// AI 계좌 후보 고르기 1단계 (docs/ai-duel.md 후보). 종가만으로 시장 전체에서 판정할 종목을 줄인다.
// 실제 판정(추세 템플릿 7개·VCP, 모멘텀 버스트)은 2단계에서 스킬이 전체 일봉으로 한다. 여기 숫자는 그 스킬들의 기준이다.

import { adjustKrBars } from '../adapters/krx.adapter.js';
import { isCommonStock, KR_UNIVERSE, type KrSeries } from '../jobs/kr-breadth.js';

export interface CloseSeries {
  symbol: string;
  /** 오래된 순 종가 (한국은 수정 종가) */
  closes: number[];
  /** 마지막 날 거래대금 (정렬용) */
  value: number;
}

/** 2단계로 넘기는 최대 종목 수. 매매 기준이 아니라 하루 처리 시간 한도다 (미국은 종목마다 2년 일봉을 받는다) */
export const STAGE2_LIMIT = { trend: 150, burst: 60 } as const;

/** vcp-screener 추세 템플릿 1~6 (vcp_methodology.md). 7번 상대 강도는 2단계에서 스킬이 S&P 500·코스피 200과 비교한다 */
const TEMPLATE = { aboveLowPct: 0.25, nearHighPct: 0.25, ma200RisingDays: 22 } as const;
/** 2단계 통과 기준이 7개 중 6개라, 1단계는 1~6 중 5개 이상이면 넘긴다 (상대 강도가 통과하면 6개가 될 수 있다) */
const TEMPLATE_MIN_PASS = 5;

/** vcp-screener relative_strength_calculator.py: 3개월 40%, 6·9·12개월 20%씩 */
const RS_PERIODS = [
  [63, 0.4],
  [126, 0.2],
  [189, 0.2],
  [252, 0.2],
] as const;

/**
 * 모멘텀 버스트 1단계. 스킬의 트리거 중 종가로 알 수 있는 것은 +4%뿐이고, 범위 확대와 $0.90 상승은 시가·고가·저가가 필요하다.
 * 그래서 넓게 +2% 이상이거나 (미국) 전날보다 $0.90 이상 오른 종목을 넘긴다. +2%보다 덜 오른 날의 범위 확대만 놓친다.
 */
const BURST_PREFILTER = { minGainPct: 2, minDollarGain: 0.9 } as const;

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const smaAt = (c: number[], n: number, end = c.length) => (end < n ? null : mean(c.slice(end - n, end)));

/** 추세 템플릿 1~6 중 통과 개수. 200일선 상승을 보려면 222거래일이 필요하다 */
export function templatePasses(closes: number[]): number | null {
  const n = closes.length;
  if (n < 200 + TEMPLATE.ma200RisingDays) return null;
  const price = closes[n - 1];
  const ma50 = smaAt(closes, 50)!;
  const ma150 = smaAt(closes, 150)!;
  const ma200 = smaAt(closes, 200)!;
  const ma200Before = smaAt(closes, 200, n - TEMPLATE.ma200RisingDays)!;
  const year = closes.slice(-252);
  const low = Math.min(...year);
  const high = Math.max(...year);
  return [
    price > ma150 && price > ma200,
    ma150 > ma200,
    ma200 > ma200Before,
    price > ma50,
    price >= low * (1 + TEMPLATE.aboveLowPct),
    price >= high * (1 - TEMPLATE.nearHighPct),
  ].filter(Boolean).length;
}

/** 미너비니 가중 수익률. 기간이 모자라면 있는 기간만으로 */
export function weightedReturn(closes: number[]): number {
  const last = closes[closes.length - 1];
  let sum = 0;
  let weights = 0;
  for (const [days, w] of RS_PERIODS) {
    if (closes.length <= days) continue;
    sum += (last / closes[closes.length - 1 - days] - 1) * w;
    weights += w;
  }
  return weights ? sum / weights : 0;
}

export function burstPrefilter(closes: number[], dollar: boolean): boolean {
  if (closes.length < 2) return false;
  const [prev, last] = closes.slice(-2);
  return (last / prev - 1) * 100 >= BURST_PREFILTER.minGainPct || (dollar && last - prev >= BURST_PREFILTER.minDollarGain);
}

/**
 * 시장 전체 → 2단계 후보. 추세 쪽은 상대 강도가 센 순, 버스트 쪽은 거래대금 큰 순
 * (오른 폭 순으로 자르면 손절까지 너무 먼 급등주만 남는다. 점수는 2단계에서 스킬이 매긴다).
 * dollar: $0.90 트리거를 쓰는 시장인가 (미국만)
 */
export function pickStage2(series: CloseSeries[], dollar: boolean) {
  const trend = series
    .map((s) => ({ s, passes: templatePasses(s.closes) }))
    .filter((x) => x.passes != null && x.passes >= TEMPLATE_MIN_PASS)
    .map((x) => ({ symbol: x.s.symbol, rs: weightedReturn(x.s.closes) }))
    .sort((a, b) => b.rs - a.rs)
    .slice(0, STAGE2_LIMIT.trend)
    .map((x) => x.symbol);
  const burst = series
    .filter((s) => burstPrefilter(s.closes, dollar))
    .sort((a, b) => b.value - a.value)
    .slice(0, STAGE2_LIMIT.burst)
    .map((s) => s.symbol);
  return { trend, burst };
}

/**
 * 한국: kr_daily(전 종목) → 1단계 입력. 날씨 분모와 같은 종목만 (보통주, 1,000원·시가총액 500억·20일 평균 거래대금 10억 이상).
 * 종가는 분할을 반영한 수정 종가. 마지막 날짜가 장 날짜(lastDate)와 다른 종목(거래정지 등)은 뺀다.
 */
export function krCloseSeries(series: KrSeries[], lastDate: string): CloseSeries[] {
  const out: CloseSeries[] = [];
  for (const s of series) {
    const n = s.dates.length;
    if (!n || s.dates[n - 1] !== lastDate || !isCommonStock(s.symbol, s.name)) continue;
    const value20 = s.value.slice(-20).map((v) => v ?? 0);
    if (
      s.close[n - 1] < KR_UNIVERSE.minPrice ||
      (s.marketCap[n - 1] ?? 0) < KR_UNIVERSE.minMarketCap ||
      mean(value20) < KR_UNIVERSE.minAvgValue
    )
      continue;
    const adj = adjustKrBars(
      s.dates.map((date, i) => ({ date, open: s.open[i], high: s.high[i], low: s.low[i], close: s.close[i], change: s.change[i], volume: s.volume[i] })),
    );
    out.push({ symbol: s.symbol, closes: adj.map((b) => b.close), value: s.value[n - 1] ?? 0 });
  }
  return out;
}
