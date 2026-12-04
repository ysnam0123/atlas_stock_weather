import { type Bar, type BurstInfo, evaluateChallenger, evaluateHolding, marketGate, sizeChallenger, stepChallenger } from './strategy.js';
import { KR_AI } from './markets.js';

const burst = (over: Partial<BurstInfo> = {}): BurstInfo => ({
  symbol: 'X',
  date: '2026-12-02',
  state: 'ACTIONABLE_DAY1',
  rating: 'A-',
  score: 85,
  triggers: ['4pct_breakout'],
  dayGainPct: 5.2,
  volumeRatio: 2.1,
  closeLocationPct: 92,
  baseDays: 6,
  riskPctToStop: 4,
  entry: 100,
  stop: 96,
  failures: [],
  rejects: [],
  ...over,
});
const bar = (o: number, h: number, l: number, c: number): Bar => ({ date: 'd', open: o, high: h, low: l, close: c, volume: 1 });

describe('도전형 (모멘텀 버스트)', () => {
  it('스킬 점수 80 이상이면 날씨가 비여도 산다. 손절은 신호 날 저가', () => {
    const e = evaluateChallenger(burst(), 'rain', 20);
    expect(e.verdict).toBe('buy');
    expect(e.stopPrice).toBe(96);
    expect(e.checks.find((c) => c.key === 'market')!.detail).toContain('20%까지만');
  });

  it('GTLB 12/2처럼 고가에서 밀려 마감한 날은 70점이라 관찰만', () => {
    expect(evaluateChallenger(burst({ score: 70, rating: 'B', closeLocationPct: 47.9 }), 'cloudy', 29).verdict).toBe('watch');
  });

  it('스킬이 제외한 종목(손절까지 10% 넘음 등)은 점수가 높아도 사지 않는다', () => {
    expect(evaluateChallenger(burst({ rejects: ['risk_too_wide'] }), 'clear', 100).verdict).toBe('watch');
  });

  it('날씨 → 스킬 시장 관문', () => {
    expect([marketGate('clear'), marketGate('cloudy'), marketGate('rain'), marketGate(null)]).toEqual(['allowed', 'neutral', 'restrictive', 'neutral']);
  });

  it('한국 판단 문장은 원으로 쓴다', () => {
    const e = evaluateChallenger(burst({ entry: 52_000, stop: 49_900 }), 'clear', 100, KR_AI);
    expect(e.reasonKo).toContain('49,900원');
    expect(e.exitPlanKo).not.toContain('$');
  });

  it('수량: 위험 1%, 종목당 10%, 비중 상한 남은 몫, 열린 위험 8%', () => {
    const base = { equity: 10_000, cash: 10_000, entry: 100, stop: 96, room: 10_000, heatUsed: 0 };
    expect(sizeChallenger(base)).toBe(10); // 1% = $100 / $4 = 25주, 10% = 10주
    expect(sizeChallenger({ ...base, stop: 99 })).toBe(10);
    expect(sizeChallenger({ ...base, entry: 20, stop: 19.2 })).toBe(50); // 10% = 50주, 위험 1% = 125주
    expect(sizeChallenger({ ...base, room: 500 })).toBe(5);
    expect(sizeChallenger({ ...base, heatUsed: 0.08 })).toBe(0);
  });

  it('보유: 손절 → 하루 +10% → 5거래일 → 3거래일째 산 값 아래', () => {
    const pos = { entryPrice: 100, stopPrice: 96, pendingExit: null };
    expect(stepChallenger(pos, bar(97, 98, 95, 97), 100, 2)).toEqual({ kind: 'exit', price: 96, reason: 'stop' });
    expect(stepChallenger(pos, bar(95, 97, 94, 96), 100, 2)).toEqual({ kind: 'exit', price: 95, reason: 'stop' });
    expect(stepChallenger(pos, bar(101, 112, 101, 111), 100, 2)).toEqual({ kind: 'pending', reason: 'burst_profit' });
    expect(stepChallenger(pos, bar(101, 103, 100, 102), 101, 5)).toEqual({ kind: 'pending', reason: 'time' });
    expect(stepChallenger(pos, bar(100, 101, 98, 99), 100, 3)).toEqual({ kind: 'pending', reason: 'no_follow' });
    expect(stepChallenger(pos, bar(100, 103, 99, 102), 100, 3)).toEqual({ kind: 'hold' });
    expect(stepChallenger({ ...pos, pendingExit: 'time' }, bar(103, 104, 102, 103), 102, 6)).toEqual({ kind: 'exit', price: 103, reason: 'time' });
  });
});

describe('내 보유 종목 매도 신호', () => {
  const days = (closes: number[]): Bar[] => closes.map((c, i) => ({ date: `2026-11-${String(10 + i).padStart(2, '0')}`, open: c, high: c, low: c, close: c, volume: 1 }));

  it('손절가 아래로 오늘 처음 마감', () => {
    expect(evaluateHolding({ bars: days([110, 105, 99]), stopPrice: 100 })).toMatchObject({ days: 1 });
  });

  it('몇 거래일째인지와 시작일을 센다', () => {
    const r = evaluateHolding({ bars: days([110, 99, 98, 97]), stopPrice: 100 })!;
    expect(r).toMatchObject({ days: 3, since: '2026-11-11' });
    expect(r.detail).toContain('3거래일째');
  });

  it('손절가가 없거나 위면 신호 없음', () => {
    expect(evaluateHolding({ bars: days([110, 120]), stopPrice: 100 })).toBeNull();
    expect(evaluateHolding({ bars: days([90]), stopPrice: null })).toBeNull();
  });
});
