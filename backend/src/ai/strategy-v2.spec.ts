import type { Bar, VcpInfo } from './strategy.js';
import { evaluatePrincipled, fillPrincipled, mySize, ratingBand, sizePrincipled, stepPrincipled } from './strategy-v2.js';

const vcp = (over: Partial<VcpInfo> = {}): VcpInfo => ({
  valid: true,
  state: 'Pre-breakout',
  rating: 'Good VCP',
  score: 82,
  pivot: 100,
  lastLow: 95,
  contractions: 3,
  distancePct: -2,
  template: { passed: true, criteria: 7, total: 7 },
  rsRank: 88,
  close: 98,
  ...over,
});
const bar = (o: number, h: number, l: number, c: number): Bar => ({ date: 'd', open: o, high: h, low: l, close: c, volume: 1 });

describe('원칙형 매수 (미너비니, breakout-trade-planner)', () => {
  it('맑음 + 조건 모두 통과면 피벗 + 0.1%에 조건부 매수, 최고 피벗 + 2%, 손절 마지막 수축 저점 − 1%', () => {
    const e = evaluatePrincipled(vcp(), 'clear')!;
    expect(e).toMatchObject({ verdict: 'buy', triggerPrice: 100.1, limitPrice: 102, stopPrice: 94.05 });
  });

  it('흐리면 보류', () => {
    expect(evaluatePrincipled(vcp(), 'cloudy')!.verdict).toBe('hold');
  });

  it('최고 매수가에서 손절까지 8%를 넘으면 관찰', () => {
    const e = evaluatePrincipled(vcp({ lastLow: 90 }), 'clear')!;
    expect(e.verdict).toBe('watch');
    expect(e.checks.find((c) => c.key === 'risk')!.pass).toBe(false);
  });

  it('이미 돌파했거나 등급이 70점 아래면 관찰', () => {
    expect(evaluatePrincipled(vcp({ state: 'Breakout' }), 'clear')!.verdict).toBe('watch');
    expect(evaluatePrincipled(vcp({ score: 65 }), 'clear')!.verdict).toBe('watch');
  });

  it('등급 띠와 배수', () => {
    expect([90, 80, 70, 60, 10].map(ratingBand)).toEqual(['textbook', 'strong', 'good', 'developing', 'weak']);
  });

  it('체결: 하루만. 시가가 최고 매수가 위면 추격 안 함, 시가가 이미 위면 시가', () => {
    expect(fillPrincipled(100.1, 102, bar(103, 104, 101, 103))).toEqual({ skip: 'gap' });
    expect(fillPrincipled(100.1, 102, bar(101, 103, 100, 102))).toEqual({ price: 101 });
    expect(fillPrincipled(100.1, 102, bar(99, 101, 98, 100))).toEqual({ price: 100.1 });
    expect(fillPrincipled(100.1, 102, bar(98, 99, 97, 98))).toBeNull();
  });

  it('수량: 위험 0.5% × 등급 배수 (worst entry 기준), 종목당 10%, 열린 위험 6%', () => {
    // strong 1.0: $100,000 × 0.5% = $500 / (102 − 94.05) = 62주, 10% = 98주
    expect(sizePrincipled({ equity: 100_000, worst: 102, stop: 94.05, score: 82, heatUsedPct: 0 }).shares).toBe(62);
    expect(sizePrincipled({ equity: 100_000, worst: 102, stop: 94.05, score: 92, heatUsedPct: 0 }).shares).toBe(98);
    expect(sizePrincipled({ equity: 100_000, worst: 102, stop: 94.05, score: 82, heatUsedPct: 5.8 }).shares).toBe(0);
    expect(mySize(100_000, 102, 94.05, 65)).toBeNull();
  });
});

describe('원칙형 보유 (오닐 매도 규칙)', () => {
  const pos = { entryPrice: 100, stopPrice: 94, breakeven: false, pendingExit: null, peak: 100, initialShares: 100, shares: 100, partialsDone: [] as string[] };

  it('손절가에 닿으면 손절', () => {
    expect(stepPrincipled(pos, bar(99, 99, 93, 95), 'cloudy')).toEqual({ kind: 'exit', price: 94, reason: 'stop' });
  });

  it('+15% 종가면 본전, 그 뒤 고점 −10%로 따라 올림', () => {
    const s = stepPrincipled(pos, bar(110, 116, 109, 115.5), 'clear');
    expect(s).toMatchObject({ kind: 'keep', breakeven: true });
    expect((s as { stop: number }).stop).toBeCloseTo(104.4); // 116 × 0.9
  });

  it('+20%에 닿으면 4분의 1 익절 (갭이면 시가)', () => {
    const s = stepPrincipled({ ...pos, peak: 118 }, bar(122, 123, 119, 121), 'clear');
    expect(s).toMatchObject({ kind: 'keep', partials: [{ shares: 25, price: 122, reason: 'partial_20' }] });
  });

  it('이미 한 익절은 다시 안 한다', () => {
    const s = stepPrincipled({ ...pos, shares: 75, partialsDone: ['partial_20'] }, bar(121, 125, 120, 124), 'clear');
    expect(s).toMatchObject({ partials: [] });
  });

  it('그날 날씨가 비면 다음 날 시가에 정리', () => {
    expect(stepPrincipled(pos, bar(101, 102, 99, 100), 'rain')).toMatchObject({ kind: 'keep', pending: 'market' });
    expect(stepPrincipled({ ...pos, pendingExit: 'market' }, bar(98, 99, 96, 97), 'rain')).toEqual({ kind: 'exit', price: 98, reason: 'market' });
  });

  it('본전 위로 올린 손절가에 닿으면 추적 손절', () => {
    expect(stepPrincipled({ ...pos, breakeven: true, stopPrice: 108, peak: 120 }, bar(110, 110, 107, 108), 'clear')).toEqual({ kind: 'exit', price: 108, reason: 'trail' });
  });
});
