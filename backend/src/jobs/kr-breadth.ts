// 한국 시장 날씨: KRX 전 종목 일봉으로 상승추세 비율·시장 폭을 직접 계산한다 (Phase 9 B2).
// 미국 날씨가 쓰는 Monty 상승추세 비율(uptrend-analyzer references/uptrend_methodology.md, Finviz 조건)을 한국 시장에 옮겼다.
// 순수 함수라 DB 없이 테스트한다. 판정은 예측이 아니라 지금 상태다 (절대 규칙 7).
import { adjustKrBars } from '../adapters/krx.adapter.js';
import type { Condition } from '../generated/prisma/client.js';

/** 기본 조건 (Monty: 주가 $10, 평균 거래량 10만 주, 시가총액 $5천만 → 원화로 비슷한 크기) */
export const KR_UNIVERSE = {
  minPrice: 1_000,
  minMarketCap: 50_000_000_000, // 500억 원
  minAvgValue: 1_000_000_000, // 20일 평균 거래대금 10억 원
} as const;

/** 날씨 규칙. 한국은 판정 스킬이 없어서 상승추세 비율의 1년 위치와 방향만 본다 */
export const KR_WEATHER_RULE = {
  /** 과거 비교에 쓰는 거래일 수 (약 1년) */
  window: 260,
  /** 이보다 이력이 짧으면 가운데값·위치를 내지 않는다 */
  minHistory: 60,
  /** 1년 중 하위 이 %안이고 10일 평균이 내려가는 중이면 비 */
  rainBelowPercentile: 25,
} as const;

/** 한 종목의 KRX 원래 값, 날짜순 */
export interface KrSeries {
  symbol: string;
  name: string;
  dates: string[];
  open: (number | null)[];
  high: (number | null)[];
  low: (number | null)[];
  close: number[];
  change: (number | null)[];
  volume: number[];
  value: (number | null)[];
  marketCap: (number | null)[];
}

export interface KrBreadthDay {
  date: string;
  /** 상승추세 조건을 다 통과한 종목 수 / 기본 조건을 통과한 종목 수 */
  uptrend: number;
  universe: number;
  advancers: number;
  decliners: number;
}

/** 보통주만 센다: 우선주는 코드 끝자리가 0이 아니고(005935), 스팩은 이름에 붙는다 */
export const isCommonStock = (symbol: string, name: string) => symbol.endsWith('0') && !name.includes('스팩');

/**
 * 날짜별 상승추세 종목 수와 오른·내린 종목 수.
 * 상승추세 (모두 만족): 종가 > 20일선, 종가 > 200일선, 50일선 > 200일선, 종가가 52주 저가보다 30% 이상 위, 4주(20거래일) 전보다 위.
 * 이동평균·저가는 수정 일봉(분할 반영)으로, 주가 조건만 그날 실제 가격으로 본다. 200거래일이 안 된 종목은 분모에서 뺀다.
 */
export function krBreadth(series: KrSeries[]): KrBreadthDay[] {
  const byDate = new Map<string, KrBreadthDay>();
  const at = (date: string) => {
    let d = byDate.get(date);
    if (!d) byDate.set(date, (d = { date, uptrend: 0, universe: 0, advancers: 0, decliners: 0 }));
    return d;
  };

  for (const s of series) {
    if (!isCommonStock(s.symbol, s.name)) continue;
    const n = s.dates.length;
    const adj = adjustKrBars(
      s.dates.map((date, i) => ({ date, open: s.open[i], high: s.high[i], low: s.low[i], close: s.close[i], change: s.change[i], volume: s.volume[i] })),
    );
    const c = adj.map((b) => b.close);
    const sum = { 20: 0, 50: 0, 200: 0 } as Record<20 | 50 | 200, number>;
    let value20 = 0;
    // 52주(252거래일) 저가: 값이 오름차순인 인덱스 덱
    const lows: number[] = [];

    for (let i = 0; i < n; i++) {
      const day = at(s.dates[i]);
      const ch = s.change[i];
      if (ch != null && ch > 0) day.advancers++;
      else if (ch != null && ch < 0) day.decliners++;

      for (const k of [20, 50, 200] as const) {
        sum[k] += c[i];
        if (i >= k) sum[k] -= c[i - k];
      }
      value20 += s.value[i] ?? 0;
      if (i >= 20) value20 -= s.value[i - 20] ?? 0;
      while (lows.length && adj[lows[lows.length - 1]].low >= adj[i].low) lows.pop();
      lows.push(i);
      if (lows[0] <= i - 252) lows.shift();

      if (i < 199) continue;
      const inUniverse =
        s.close[i] >= KR_UNIVERSE.minPrice &&
        (s.marketCap[i] ?? 0) >= KR_UNIVERSE.minMarketCap &&
        value20 / 20 >= KR_UNIVERSE.minAvgValue;
      if (!inUniverse) continue;
      day.universe++;

      const [ma20, ma50, ma200] = [sum[20] / 20, sum[50] / 50, sum[200] / 200];
      const low52 = adj[lows[0]].low;
      if (c[i] > ma20 && c[i] > ma200 && ma50 > ma200 && c[i] >= low52 * 1.3 && c[i] > c[i - 20]) day.uptrend++;
    }
  }
  return [...byDate.values()].filter((d) => d.universe > 0).sort((a, b) => a.date.localeCompare(b.date));
}

export interface KrWeatherDay extends KrBreadthDay {
  ratio: number;
  /** 비율 10일 평균의 하루 변화. 양수면 오르는 중 */
  slope: number | null;
  /** 최근 1년 중 지금 비율 이하였던 날의 비율 (0~100) */
  percentile: number | null;
  median: number | null;
  condition: Condition | null;
}

/**
 * 맑음: 비율이 1년 가운데값 이상이고 10일 평균이 오르는 중.
 * 비: 비율이 1년 하위 25% 안이고 10일 평균이 오르지 않는 중.
 * 흐림: 그 사이 (높지만 꺾였거나, 낮지만 돌아서는 중).
 */
export function krWeather(days: KrBreadthDay[]): KrWeatherDay[] {
  const ratios = days.map((d) => d.uptrend / d.universe);
  const ma10 = ratios.map((_, i) => (i >= 9 ? ratios.slice(i - 9, i + 1).reduce((a, b) => a + b, 0) / 10 : null));
  return days.map((d, i) => {
    const ratio = ratios[i];
    const slope = i >= 10 && ma10[i] != null && ma10[i - 1] != null ? ma10[i]! - ma10[i - 1]! : null;
    const window = ratios.slice(Math.max(0, i - KR_WEATHER_RULE.window + 1), i + 1);
    const enough = window.length >= KR_WEATHER_RULE.minHistory;
    const percentile = enough ? (window.filter((r) => r <= ratio).length / window.length) * 100 : null;
    const median = enough ? medianOf(window) : null;

    let condition: Condition | null = null;
    if (slope != null && median != null && percentile != null) {
      if (ratio >= median && slope > 0) condition = 'clear';
      else if (percentile <= KR_WEATHER_RULE.rainBelowPercentile && slope <= 0) condition = 'rain';
      else condition = 'cloudy';
    }
    return { ...d, ratio, slope, percentile, median, condition };
  });
}

function medianOf(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
