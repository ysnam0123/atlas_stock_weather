import { adaptTossListed, yahooTicker } from '../adapters/symbols.adapter.js';
import { lastKrSessionDate } from '../my/my.service.js';
import { floorToTick, krTick } from './kr-tick.js';
import { stopOptions } from './stop-options.js';

describe('krTick', () => {
  it('가격대별 호가 단위 (경계값은 위 칸)', () => {
    expect(krTick(1_999)).toBe(1);
    expect(krTick(2_000)).toBe(5);
    expect(krTick(19_990)).toBe(10);
    expect(krTick(194_800)).toBe(100);
    expect(krTick(200_000)).toBe(500);
    expect(krTick(500_000)).toBe(1_000);
  });

  it('ETF는 2,000원부터 5원', () => {
    expect(krTick(1_500, 'etf')).toBe(1);
    expect(krTick(35_000, 'etf')).toBe(5);
  });

  it('손절가는 호가 단위로 내린다', () => {
    expect(floorToTick(178_416)).toBe(178_400);
    expect(floorToTick(48_777)).toBe(48_750);
  });
});

describe('한국 종목', () => {
  it('야후 티커에 거래소 꼬리표를 붙이고, 미국은 그대로', () => {
    expect(yahooTicker('005930', 'KOSPI')).toBe('005930.KS');
    expect(yahooTicker('247540', 'KOSDAQ')).toBe('247540.KQ');
    expect(yahooTicker('BRK.B', 'NYSE')).toBe('BRK-B');
  });

  it('토스 전 종목 목록: 한글명, 영문명은 있으면 붙이고, 주식·ETF만', () => {
    const rows = adaptTossListed(
      [
        { symbol: '005930', name: '삼성전자', securityType: 'STOCK' },
        { symbol: '069500', name: 'KODEX 200', securityType: 'ETF' },
        { symbol: '999999', name: '어떤 ETN', securityType: 'ETN' },
      ],
      'KOSPI',
      new Map([['005930', 'SamsungElec']]),
    );
    expect(rows).toEqual([
      { symbol: '005930', exchange: 'KOSPI', nameEn: 'SamsungElec', nameKo: '삼성전자', type: 'stock' },
      { symbol: '069500', exchange: 'KOSPI', nameEn: 'KODEX 200', nameKo: 'KODEX 200', type: 'etf' },
    ]);
  });

  it('마지막으로 끝난 한국장: 16시 전이면 전 평일, 주말은 금요일', () => {
    const at = (s: string) => lastKrSessionDate(new Date(s)).toISOString().slice(0, 10);
    expect(at('2026-12-01T15:00:00+09:00')).toBe('2026-11-30'); // 화 15시 → 월
    expect(at('2026-12-01T16:30:00+09:00')).toBe('2026-12-01');
    expect(at('2026-12-01T08:00:00+09:00')).toBe('2026-11-30');
    expect(at('2026-11-30T09:00:00+09:00')).toBe('2026-11-27'); // 월 오전 → 금
    expect(at('2026-12-05T20:00:00+09:00')).toBe('2026-12-04'); // 토 → 금
  });

  it('손절가 제안은 원 단위 호가로, 근거도 원으로', () => {
    const [percent] = stopOptions([], 193_200, 10, { market: 'kr', type: 'stock' });
    expect(percent.stopPrice).toBe(177_700); // 193,200 × 0.92 = 177,744 → 100원 단위 내림
    expect(percent.maxLoss).toBe(155_000);
  });
});
