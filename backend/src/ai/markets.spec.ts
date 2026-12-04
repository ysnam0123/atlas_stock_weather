import { KR_AI, US_AI } from './markets.js';
import { principledPrices } from './strategy-v2.js';

describe('시장별 가격 규칙', () => {
  it('원칙형 가격: 미국은 breakout-trade-planner처럼 센트 반올림', () => {
    expect(principledPrices({ pivot: 100, lastLow: 93 }, US_AI)).toMatchObject({ signal: 100.1, worst: 102, stop: 92.07 });
  });

  it('한국은 조건부 매수가를 호가로 올리고, 최고 매수가·손절가는 내린다', () => {
    const p = principledPrices({ pivot: 49_800, lastLow: 46_000 }, KR_AI)!;
    expect(p.signal).toBe(49_850); // 49,849.8 → 50원 단위로 올림
    expect(p.worst).toBe(50_700); // 50,796 → 100원 단위로 내림
    expect(p.stop).toBe(45_500); // 45,540 → 50원 단위로 내림
  });

  it('한 호가 위, 내림, 가까운 호가, 올림', () => {
    expect(KR_AI.above(12_345)).toBe(12_350);
    expect(KR_AI.floor(48_777)).toBe(48_750);
    expect(KR_AI.round(48_777)).toBe(48_800);
    expect(KR_AI.ceil(48_750)).toBe(48_750);
    expect(KR_AI.ceil(48_751)).toBe(48_800);
  });

  it('비용: 한국은 수수료 양쪽 0.015%, 매도 거래세 0.20%. 미국은 0', () => {
    expect(KR_AI.buyCost).toBeCloseTo(0.00015);
    expect(KR_AI.sellCost).toBeCloseTo(0.00215);
    expect(US_AI.buyCost + US_AI.sellCost).toBe(0);
  });
});
