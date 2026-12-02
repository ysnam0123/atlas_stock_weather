import { KR_AI, US_AI } from './markets.js';
import { evaluateBuy, triggerPrice } from './strategy.js';

describe('시장별 가격 규칙', () => {
  it('조건부 매수가: 미국은 고가 + 1센트, 한국은 고가 + 1호가', () => {
    const bar = { date: 'd', open: 0, high: 49_950, low: 0, close: 49_000, volume: 0 };
    expect(triggerPrice(bar, null, US_AI)).toBe(49_950.01);
    expect(triggerPrice(bar, null, KR_AI)).toBe(50_000); // 49,950 + 50원
    expect(triggerPrice({ ...bar, high: 1_999 }, null, KR_AI)).toBe(2_000);
  });

  it('한국 VCP 피벗이 호가에 안 맞으면 내려 맞춘 뒤 한 호가 위', () => {
    expect(KR_AI.above(12_345)).toBe(12_350); // 12,340 + 10
  });

  it('손절은 호가로 내리고 목표는 가까운 호가로', () => {
    expect(KR_AI.floor(48_777)).toBe(48_750);
    expect(KR_AI.round(48_777)).toBe(48_800);
  });

  it('한국 판단 문장은 원으로 쓴다', () => {
    const bars = Array.from({ length: 60 }, (_, i) => ({ date: `d${i}`, open: 10_000 + i * 100, high: 10_050 + i * 100, low: 9_950 + i * 100, close: 10_000 + i * 100, volume: 1_000 }));
    const e = evaluateBuy({ setups: ['breakout_20d'], rsi: 60, bars, condition: 'clear', prices: KR_AI });
    expect(e.reasonKo).not.toContain('$');
    expect(e.exitPlanKo).toMatch(/원/);
    expect(e.stopPrice! % 10).toBe(0);
  });

  it('비용: 한국은 수수료 양쪽 0.015%, 매도 거래세 0.20%. 미국은 0', () => {
    expect(KR_AI.buyCost).toBeCloseTo(0.00015);
    expect(KR_AI.sellCost).toBeCloseTo(0.00215);
    expect(US_AI.buyCost + US_AI.sellCost).toBe(0);
  });
});
