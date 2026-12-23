import { describe, expect, it } from 'vitest';
import { isMonthEnd, type Matrix, netReturn, pickBasket, prepare, type Prepared, simulateBasket, simulateClaude, simulateIndex, simulateSwing, singleTrade, weatherOf } from './engine.js';
import { CREW, type SwingRule } from './roster.js';
import { nextOpen } from './next-open.js';
import { plainName, sectorGroup } from './sector-groups.js';
import { rankValue } from './value.job.js';

/** 평일만 이어진 날짜 */
function weekdays(from: string, n: number) {
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  while (out.length < n) {
    if (d.getUTCDay() % 6 !== 0) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** 종목마다 종가 배열을 주면 시가 = 전날 종가, 고저 = 시가·종가의 끝으로 만든다 */
function matrix(closes: number[][], dates = weekdays('2024-01-01', closes[0].length), caps = closes.map((_, i) => 1e12 * (closes.length - i))): Matrix {
  const D = dates.length;
  const f = () => new Float32Array(closes.length * D).fill(NaN);
  const m: Matrix = { market: 'us', dates, symbols: closes.map((_, i) => `S${i}`), names: closes.map((_, i) => `이름${i}`), caps, open: f(), high: f(), low: f(), close: f(), value: f(), benchmark: Float32Array.from(dates, (_, i) => 100 + i * 0.1) };
  closes.forEach((cs, s) =>
    cs.forEach((c, d) => {
      if (!(c > 0)) return;
      const o = d ? cs[d - 1] || c : c;
      const k = s * D + d;
      m.open[k] = o;
      m.close[k] = c;
      m.high[k] = Math.max(o, c) * 1.001;
      m.low[k] = Math.min(o, c) * 0.999;
      m.value[k] = 1e9;
    }),
  );
  return m;
}

/** 후보와 날씨를 직접 정해 규칙만 본다 */
function staged(closes: number[][], signals: [number, number][], weather = 3): Prepared {
  const m = matrix(closes);
  const D = m.dates.length;
  const day = () => Array.from({ length: D }, () => [] as { sym: number; rank: number; value20: number }[]);
  const cands = { burst: day(), breakout: day(), pullback: day(), rebound: day() };
  for (const [d, sym] of signals) for (const list of Object.values(cands)) list[d].push({ sym, rank: 0, value20: 1e9 });
  return { ...m, cands, weather: new Uint8Array(D).fill(weather), breadth: new Float64Array(D).fill(0.5), first: new Int32Array(closes.length), last: new Int32Array(closes.length).fill(D - 1) };
}

const BASE: SwingRule = { kind: 'swing', entry: 'burst', gate: 'always', size: 'mid', slots: 2, stop: 8 };

describe('며칠에서 몇 주 들고 가는 AI', () => {
  it('신호가 난 다음 날 시가에 사고, 마지막 날 계획에 내일 할 일이 남는다', () => {
    const p = staged([[100, 100, 101, 102, 103]], [[1, 0], [4, 0]]);
    const r = simulateSwing(p, BASE, 1, 4);
    expect(r.open).toHaveLength(1);
    expect(r.open[0]).toMatchObject({ entryDay: 2, entry: 100 });
    // 이미 들고 있는 종목은 다시 사지 않는다
    expect(r.plan.buys).toHaveLength(0);
  });

  it('손절선 아래에서 시작하면 손절가가 아니라 시가에 판다', () => {
    const p = staged([[100, 100, 100, 100]], [[1, 0]]);
    p.open[3] = 80;
    p.low[3] = 79;
    p.close[3] = 81;
    const [t] = simulateSwing(p, BASE, 1, 3).trades;
    expect(t.reason).toBe('stop');
    expect(t.exit).toBe(80);
    expect(t.ret).toBeCloseTo(netReturn(100, 80, 'us'), 6);
  });

  it('치타: 사흘째 못 오르면 다음 시가에 판다', () => {
    const p = staged([[100, 100, 100, 99.8, 99.9, 99.9, 100]], [[1, 0]]);
    const [t] = simulateSwing(p, { ...BASE, noFollowDay: 3, maxDays: 5 }, 1, 6).trades;
    expect(t).toMatchObject({ reason: 'noFollow', entryDay: 2, exitDay: 5 });
  });

  it('독수리: 15% 오른 뒤에는 고점에서 10% 내려오면 이익을 지킨다', () => {
    const p = staged([[100, 100, 100, 120, 130, 125, 116, 116]], [[1, 0]]);
    const [t] = simulateSwing(p, { ...BASE, breakevenAt: 15, trail: 10 }, 1, 7).trades;
    expect(t.reason).toBe('trail');
    expect(t.exit).toBeCloseTo(117, 1);
  });

  it('시장이 비면 쉬는 AI는 사지 않고 쉬는 중이라고 알린다', () => {
    const p = staged([[100, 100, 100]], [[1, 0], [2, 0]], 1);
    const r = simulateSwing(p, { ...BASE, gate: 'notRain' }, 1, 2);
    expect(r.open).toHaveLength(0);
    expect(r.plan).toMatchObject({ closed: true, free: 0 });
  });

  it('자리보다 많이 사지 않는다', () => {
    const flat = [100, 100, 100, 100];
    const p = staged([flat, flat, flat], [[1, 0], [1, 1], [1, 2]]);
    expect(simulateSwing(p, BASE, 1, 3).open).toHaveLength(2);
  });

  it('비용을 빼고도 계좌 가치가 거래 결과와 맞는다', () => {
    const p = staged([[100, 100, 100, 110]], [[1, 0]]);
    const r = simulateSwing(p, { ...BASE, slots: 1 }, 1, 3);
    expect(r.equity.at(-1)).toBeCloseTo(1.1 / 1.0015, 5);
    expect(r.cash).toBeCloseTo(0, 6);
  });

  it('눈 훈련은 자리와 날씨를 빼고 그 종목 하나만 본다', () => {
    const p = staged([[100, 100, 100, 125, 126]], [], 1);
    expect(singleTrade(p, { ...BASE, takeProfit: 20 }, 0, 1)).toMatchObject({ reason: 'profit', exitDay: 4, exit: 125 });
  });
});

describe('정해진 날에만 갈아타는 AI', () => {
  it('월말은 다음 거래일이 새 달인 날이다. 마지막 날은 다음 평일로 본다', () => {
    const m = { market: 'us' as const, dates: ['2026-01-29', '2026-01-30', '2026-02-02', '2026-02-27'] };
    expect(m.dates.map((_, d) => isMonthEnd(m, d))).toEqual([false, true, false, true]);
    expect(isMonthEnd({ market: 'us', dates: ['2026-12-22'] }, 0)).toBe(false);
    // 한국은 12월 31일이 휴장이라 30일이 한 해의 끝이다
    expect(isMonthEnd({ market: 'kr', dates: ['2026-12-30'] }, 0)).toBe(true);
    expect(isMonthEnd({ market: 'us', dates: ['2026-12-30'] }, 0)).toBe(false);
  });

  const n = 420;
  const line = (daily: number, wobble = 0) => Array.from({ length: n }, (_, i) => 100 * (1 + daily) ** i * (1 + (i % 2 ? wobble : 0)));

  it('경주마는 많이 오른 것, 거북이는 덜 출렁이는 것, 산양은 최고가에 가까운 것을 고른다', () => {
    const p = prepare(matrix([line(0.002, 0.03), line(0.0005), line(-0.001)]));
    expect(pickBasket(p, 'momentum', n - 1, 1)).toEqual([0]);
    expect(pickBasket(p, 'lowvol', n - 1, 1)[0]).not.toBe(0);
    expect(pickBasket(p, 'high52', n - 1, 2)).toContain(1);
  });

  it('갈아탈 때마다 똑같은 비중으로 맞춰서 자리가 비지 않는다', () => {
    const p = prepare(matrix([line(0.004), line(0.002), line(0.001), line(-0.001)]));
    const r = simulateBasket(p, { kind: 'basket', pick: 'momentum', count: 3, every: 'month' }, 300, n - 1);
    expect(r.open).toHaveLength(3);
    const weights = r.open.map((t) => t.weight);
    expect(Math.max(...weights) - Math.min(...weights)).toBeLessThan(0.05);
    expect(r.cash).toBeLessThan(0.02);
  });

  it('미어캣은 월말에 10개월 평균 아래면 전부 판다', () => {
    const m = matrix([Array.from({ length: n }, () => 100)]);
    m.benchmark = Float32Array.from({ length: n }, (_, i) => (i < 360 ? 100 + i : 460 - (i - 360) * 5));
    const r = simulateIndex(prepare(m), { kind: 'index', timing: 10 }, 300, n - 1);
    expect(r.trades).toHaveLength(1);
    expect(r.trades[0].reason).toBe('timing');
    expect(r.cash).toBe(1);
  });

  it('두더지 순위는 싼 순서와 잘 버는 순서를 더한다', () => {
    const f = (equity: number, ni: number) => ({ equity, equityPrev: equity, ni });
    const rows = [
      { symbol: 'A', cap: 100, fact: f(100, 20) }, // 싸고 잘 번다
      { symbol: 'B', cap: 100, fact: f(200, 2) }, // 더 싸지만 못 번다
      { symbol: 'C', cap: 900, fact: f(100, 15) }, // 잘 벌지만 비싸다
      { symbol: 'D', cap: 100, fact: f(-5, 10) }, // 자본잠식은 뺀다
    ];
    expect(rankValue(rows, 3)[0]).toBe('A');
    expect(rankValue(rows, 4)).not.toContain('D');
  });
});

describe('부엉이', () => {
  it('고른 다음 날 시가에 사고, 팔라고 하면 다음 시가에 판다. 처음 고른 밤에는 계획만 있다', () => {
    const p = staged([[100, 100, 100, 105, 106, 107]], []);
    const rule = { kind: 'claude' as const, slots: 10, stop: 8 };
    const calls = new Map([
      [p.dates[1], { buys: [0], sells: [] }],
      [p.dates[4], { buys: [], sells: [0] }],
    ]);
    const r = simulateClaude(p, rule, 2, 5, calls);
    expect(r.trades[0]).toMatchObject({ entryDay: 2, entry: 100, exitDay: 5, exit: 106, reason: 'choice' });
    const night = simulateClaude(p, rule, 6, 5, new Map([[p.dates[5], { buys: [0], sells: [] }]]));
    expect(night.equity).toHaveLength(0);
    expect(night.plan).toMatchObject({ free: 1, buys: [{ sym: 0 }] });
  });
});

describe('명단과 날씨', () => {
  it('AI마다 이름과 규칙이 있고 id가 겹치지 않는다', () => {
    expect(new Set(CREW.map((m) => m.id)).size).toBe(CREW.length);
    expect(CREW.every((m) => m.line && m.buys && m.sells)).toBe(true);
  });

  it('비율이 오르면 맑음, 바닥에서 내려가면 비', () => {
    const up = Float64Array.from({ length: 120 }, (_, i) => 0.2 + i * 0.004);
    expect(weatherOf(up)[119]).toBe(3);
    expect(weatherOf(up.toReversed() as Float64Array)[119]).toBe(1);
  });
});

describe('섹터 묶음과 이름', () => {
  it('공식 업종이 엉뚱한 큰 종목은 손으로 잡은 자리가 먼저다', () => {
    expect(sectorGroup('kr', '005930', '삼성전자', '264')).toBe('반도체');
    expect(sectorGroup('kr', '105560', 'KB금융', '64992')).toBe('은행·금융');
    expect(sectorGroup('kr', '003550', 'LG', '64992')).toBe('지주회사');
    expect(sectorGroup('us', 'NVDA', '엔비디아', 'Semiconductors')).toBe('반도체');
    expect(sectorGroup('us', 'ZZZZ', '', null)).toBe('기타');
  });

  it('미국 종목 이름의 회사 꼬리와 (ADR)을 뗀다', () => {
    expect(plainName('us', 'EQT', 'EQT Corporation')).toBe('EQT');
    expect(plainName('us', 'NVS', '노바티스(ADR)')).toBe('노바티스');
    expect(plainName('us', 'MSCI', 'MSCI Inc.')).toBe('MSCI');
    expect(plainName('us', 'SBUX', '스타벅스')).toBe('스타벅스');
  });
});

describe('다음에 사고파는 때', () => {
  it('주말과 휴장일을 건너뛰고 한국은 9시, 미국은 뉴욕 9시 30분이다', () => {
    expect(nextOpen('kr', '2026-12-22')).toBe('2026-12-23T00:00:00.000Z');
    expect(nextOpen('kr', '2026-12-24')).toBe('2026-12-28T00:00:00.000Z');
    // 겨울 23:30, 여름 22:30 (한국 시간)
    expect(nextOpen('us', '2026-12-22')).toBe('2026-12-23T14:30:00.000Z');
    expect(nextOpen('us', '2026-07-01')).toBe('2026-07-02T13:30:00.000Z');
    expect(nextOpen('us', '2026-12-24')).toBe('2026-12-28T14:30:00.000Z');
  });
});
