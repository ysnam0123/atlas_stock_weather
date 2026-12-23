import { describe, expect, it } from 'vitest';
import { adaptYahooChart } from './yahoo-chart.adapter.js';

const at = (iso: string) => Date.parse(iso) / 1000;
/** 12-21, 12-22 봉. 12-22 종가 칸이 비어 있는 실제 응답 모양 */
const chart = (regularStart: string, regularEnd: string) => ({
  chart: {
    result: [
      {
        meta: { gmtoffset: -18000, regularMarketPrice: 347.5, regularMarketTime: at('2026-12-22T21:00:01Z'), currentTradingPeriod: { regular: { start: at(regularStart), end: at(regularEnd) } } },
        timestamp: [at('2026-12-21T14:30:00Z'), at('2026-12-22T14:30:00Z')],
        indicators: { quote: [{ open: [336.2, 345], high: [343, 347], low: [335, 341], close: [342, null], volume: [1, 2] }] },
      },
    ],
  },
});

describe('야후 일봉', () => {
  it('장이 끝난 마지막 날은 종가 칸이 비어 있어도 정규장 마지막 가격으로 채운다', () => {
    const bars = adaptYahooChart(chart('2026-12-23T14:30:00Z', '2026-12-23T21:00:00Z'), new Date('2026-12-23T11:22:00Z'));
    expect(bars.map((b) => [b.date, b.close])).toEqual([['2026-12-21', 342], ['2026-12-22', 347.5]]);
    expect(bars[1].high).toBe(347.5); // 종가가 고가를 넘지 않게 맞춘다
  });

  it('장이 열려 있는 날의 봉은 여전히 버린다', () => {
    const bars = adaptYahooChart(chart('2026-12-22T14:30:00Z', '2026-12-22T21:00:00Z'), new Date('2026-12-22T18:00:00Z'));
    expect(bars.map((b) => b.date)).toEqual(['2026-12-21']);
  });
});
