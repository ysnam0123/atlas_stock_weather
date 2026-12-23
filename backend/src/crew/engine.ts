// AI 모의 계좌 엔진: 전 종목 일봉 행렬 위에서 규칙 하나를 하루씩 돌린다. 전부 결정론적 계산이다 (절대 규칙 2).
// 원칙은 하나다. 그날 종가까지 본 것으로 계획(Plan)을 세우고, 사고파는 건 다음 거래일 시가. 손절만 장중에 닿으면 바로.
// 그래서 마지막 날의 계획이 곧 "내일 아침에 할 일"이고, 화면에 그대로 보여준다.
import { type Basket, type BasketRule, type ClaudeRule, type Entry, type IndexRule, MARKET, type Market, type SwingRule } from './roster.js';

export type Weather = 0 | 1 | 2 | 3; // 0 모름, 1 비, 2 흐림, 3 맑음

/** 종목 × 날짜 행렬. 값은 [종목 * days + 날짜]. 거래가 없던 날은 NaN */
export interface Matrix {
  market: Market;
  dates: string[];
  symbols: string[];
  names: string[];
  /** 마지막으로 알려진 시가총액. 과거 시가총액은 여기에 가격 비율을 곱해 어림한다. 모르면 0 */
  caps: number[];
  open: Float32Array;
  high: Float32Array;
  low: Float32Array;
  close: Float32Array;
  /** 거래대금 (원·달러) */
  value: Float32Array;
  benchmark: Float32Array;
}

/** 그날 사는 조건을 채운 종목 */
export interface Candidate {
  sym: number;
  /** 자리가 모자라면 큰 순서로 산다. 상대 강도(미너비니 가중 수익률), 과매도 반등만 거래대금 */
  rank: number;
  /** 20일 평균 거래대금 */
  value20: number;
}

export interface Prepared extends Matrix {
  cands: Record<Entry, Candidate[][]>;
  weather: Uint8Array;
  /** 오르는 흐름 종목 비율 (0~1), 모르면 NaN */
  breadth: Float64Array;
  /** 종목마다 거래가 있던 첫날·마지막 날 번호 (없으면 -1) */
  first: Int32Array;
  last: Int32Array;
}

const WARMUP = 200;
/** 손절선까지 이보다 멀면 급등 종목이라도 사지 않는다 (stockbee max-risk-pct-to-stop) */
const BURST_MAX_RISK = 0.1;

export function prepare(m: Matrix): Prepared {
  const D = m.dates.length;
  const S = m.symbols.length;
  const cfg = MARKET[m.market];
  const byDay = () => Array.from({ length: D }, () => [] as Candidate[]);
  const cands: Prepared['cands'] = { burst: byDay(), breakout: byDay(), pullback: byDay(), rebound: byDay() };
  const upCount = new Int32Array(D);
  const uniCount = new Int32Array(D);
  const first = new Int32Array(S).fill(-1);
  const last = new Int32Array(S).fill(-1);

  for (let s = 0; s < S; s++) {
    // 거래가 있던 날만 이어 붙여 본다 (정지 기간이 이동평균을 끊지 않게)
    const idx: number[] = [];
    for (let d = 0; d < D; d++) if (m.close[s * D + d] > 0) idx.push(d);
    const n = idx.length;
    if (!n) continue;
    first[s] = idx[0];
    last[s] = idx[n - 1];
    if (n <= WARMUP) continue;
    const at = (f: Float32Array, i: number) => f[s * D + idx[i]];
    const sum = { a: 0, b: 0, c: 0, d: 0, v: 0 }; // 20, 50, 150, 200일, 거래대금 20일
    const lows: number[] = [];
    const highs: number[] = [];
    const highs20: number[] = [];
    let prevAbove20 = false;
    let gain = 0; // RSI 14 (Wilder)
    let loss = 0;
    let prevRsi = 50;
    for (let i = 0; i < n; i++) {
      const c = at(m.close, i);
      const h = at(m.high, i);
      const l = at(m.low, i);
      const v = at(m.value, i) || 0;
      const p = i ? at(m.close, i - 1) : c;
      const avgBefore = i >= 20 ? sum.v / 20 : 0; // 오늘을 뺀 20일 평균
      sum.a += c - (i >= 20 ? at(m.close, i - 20) : 0);
      sum.b += c - (i >= 50 ? at(m.close, i - 50) : 0);
      sum.c += c - (i >= 150 ? at(m.close, i - 150) : 0);
      sum.d += c - (i >= 200 ? at(m.close, i - 200) : 0);
      sum.v += v - (i >= 20 ? at(m.value, i - 20) || 0 : 0);
      const k = i <= 14 ? Math.max(1, i) : 14;
      gain += (Math.max(0, c - p) - gain) / k;
      loss += (Math.max(0, p - c) - loss) / k;
      const rsi = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
      const high20Before = highs20.length ? at(m.high, highs20[0]) : Infinity; // 오늘 전 20일 고가
      push(highs20, i, (j) => at(m.high, j) <= h, 20);
      push(highs, i, (j) => at(m.high, j) <= h, 252);
      push(lows, i, (j) => at(m.low, j) >= l, 252);
      const above20 = c > sum.a / 20;
      if (i >= WARMUP) {
        const [s50, s150, s200] = [sum.b / 50, sum.c / 150, sum.d / 200];
        const value20 = sum.v / 20;
        const day = idx[i];
        if (c >= cfg.minPrice && value20 >= cfg.minValue) {
          const low52 = at(m.low, lows[0]);
          uniCount[day]++;
          if (above20 && c > s200 && s50 > s200 && c >= low52 * 1.3 && c > at(m.close, i - 20)) upCount[day]++;
          const ret = c / p - 1;
          const vr = avgBefore > 0 ? v / avgBefore : 0;
          const trend = c > s50 && s50 > s150 && s150 > s200 && c >= low52 * 1.25 && c >= at(m.high, highs[0]) * 0.75;
          const rs = () => weighted(i, (j) => at(m.close, j));
          if (trend && c > high20Before && p <= high20Before && vr >= 1.5 && ret < 0.15) cands.breakout[day].push({ sym: s, rank: rs(), value20 });
          if (trend && above20 && !prevAbove20 && ret > 0 && ret < 0.1) cands.pullback[day].push({ sym: s, rank: rs(), value20 });
          if (ret >= 0.04 && ret < 0.2 && vr >= 1 && v > (at(m.value, i - 1) || 0) && h > l && (c - l) / (h - l) >= 0.5 && 1 - l / c <= BURST_MAX_RISK) cands.burst[day].push({ sym: s, rank: rs(), value20 });
          if (prevRsi < 30 && ret > 0) cands.rebound[day].push({ sym: s, rank: value20, value20 });
        }
      }
      prevAbove20 = above20;
      prevRsi = rsi;
    }
  }
  for (const list of Object.values(cands)) for (const day of list) day.sort((a, b) => b.rank - a.rank);
  const breadth = Float64Array.from({ length: D }, (_, d) => (uniCount[d] >= 30 ? upCount[d] / uniCount[d] : NaN));
  // 지수 자료가 하루 비면 전날 값으로 잇는다
  const benchmark = Float32Array.from(m.benchmark);
  for (let d = 1; d < D; d++) if (!(benchmark[d] > 0)) benchmark[d] = benchmark[d - 1];
  return { ...m, benchmark, cands, weather: weatherOf(breadth), breadth, first, last };
}

/** 창 안 최댓값·최솟값을 앞에 두는 덱 */
function push(q: number[], i: number, drop: (j: number) => boolean, window: number) {
  while (q.length && drop(q[q.length - 1])) q.pop();
  q.push(i);
  while (q[0] <= i - window) q.shift();
}

/** vcp-screener relative_strength_calculator: 3개월 40%, 6·9·12개월 20%씩 (모자라면 있는 기간만) */
function weighted(i: number, close: (k: number) => number): number {
  let sum = 0;
  let w = 0;
  for (const [n, x] of [[63, 0.4], [126, 0.2], [189, 0.2], [252, 0.2]] as const) {
    if (i < n) continue;
    sum += (close(i) / close(i - n) - 1) * x;
    w += x;
  }
  return w ? sum / w : 0;
}

/** 한국 날씨(jobs/kr-breadth.ts krWeather)와 같은 규칙을 두 시장에 쓴다. 미국의 과거 판정은 저장된 게 없어서다 */
export function weatherOf(breadth: Float64Array): Uint8Array {
  const out = new Uint8Array(breadth.length);
  const seen: number[] = [];
  let prev10: number | null = null;
  for (let d = 0; d < breadth.length; d++) {
    const r = breadth[d];
    if (Number.isNaN(r)) continue;
    seen.push(r);
    const last10 = seen.slice(-10);
    const ma10 = last10.length === 10 ? last10.reduce((a, b) => a + b, 0) / 10 : null;
    const slope = ma10 != null && prev10 != null ? ma10 - prev10 : null;
    prev10 = ma10;
    const win = seen.slice(-260).sort((a, b) => a - b);
    if (slope == null || win.length < 60) continue;
    const k = win.length >> 1;
    const median = win.length % 2 ? win[k] : (win[k - 1] + win[k]) / 2;
    const percentile = (win.filter((x) => x <= r).length / win.length) * 100;
    out[d] = r >= median && slope > 0 ? 3 : percentile <= 25 && slope <= 0 ? 1 : 2;
  }
  return out;
}

const gateOpen = (gate: SwingRule['gate'], w: number) => (gate === 'always' ? true : gate === 'notRain' ? w >= 2 : w === 3);

export type ExitReason = 'stop' | 'trail' | 'profit' | 'spike' | 'noFollow' | 'time' | 'mean' | 'rain' | 'swap' | 'timing' | 'choice' | 'delisted';

/** 지수 하나를 사고팔 때 쓰는 종목 번호 */
export const INDEX_SYM = -1;

export interface Trade {
  sym: number;
  entryDay: number;
  entry: number;
  exitDay: number | null;
  exit: number;
  reason: ExitReason | null;
  /** 비용을 뺀 수익률 (0.1 = 10%). 아직 들고 있으면 마지막 종가 기준 */
  ret: number;
  /** 이 값 아래로 가면 판다. 손절이 없는 규칙은 null */
  stop: number | null;
  /** 지금 계좌에서 차지하는 비중 (0~1) */
  weight: number;
}

/** 다음 거래일 시가에 할 일 */
export interface Plan {
  sells: { sym: number; reason: ExitReason }[];
  /** 앞에서부터 free개만 산다. 뒤는 앞 종목을 못 살 때의 예비 */
  buys: { sym: number; stop: number | null }[];
  free: number;
  /** 시장 때문에 쉬는 날 */
  closed: boolean;
  /** 남는 종목도 똑같은 비중으로 다시 맞춘다 (바구니를 갈아타는 날) */
  rebalance?: boolean;
}

export interface SimResult {
  from: number;
  to: number;
  /** 시작 1 기준 계좌 가치, from~to 하루에 하나 */
  equity: Float64Array;
  trades: Trade[];
  open: Trade[];
  /** 마지막 날 종가로 세운 계획 */
  plan: Plan;
  cash: number;
}

interface Holding {
  sym: number;
  entryDay: number;
  entry: number;
  shares: number;
  stop: number | null;
  peak: number;
  days: number;
  trailing: boolean;
  pending: ExitReason | null;
}

const noPlan = (): Plan => ({ sells: [], buys: [], free: 0, closed: false });

/** 규칙마다 다른 것은 "그날 종가로 무엇을 정하나"뿐이다 */
interface Policy {
  slots: number;
  decide(d: number, held: Holding[]): Plan;
  /** 장이 끝난 뒤 보유 종목 하나를 본다. 팔 이유가 있으면 돌려준다 */
  review?(h: Holding, d: number, close: number, prev: number): ExitReason | null;
}

function run(p: Prepared, policy: Policy, from: number, to: number): SimResult {
  const D = p.dates.length;
  const cfg = MARKET[p.market];
  const px = (f: Float32Array, s: number, d: number) => f[s * D + d];
  let cash = 1;
  let equityPrev = 1;
  let held: Holding[] = [];
  const trades: Trade[] = [];
  const equity = new Float64Array(Math.max(0, to - from + 1));
  let plan = from > 0 ? policy.decide(from - 1, []) : noPlan();

  const close = (h: Holding, day: number, price: number, reason: ExitReason) => {
    cash += h.shares * price * (1 - cfg.sellCost);
    trades.push({ sym: h.sym, entryDay: h.entryDay, entry: h.entry, exitDay: day, exit: price, reason, ret: netReturn(h.entry, price, p.market), stop: h.stop, weight: 0 });
  };

  for (let d = from; d <= to; d++) {
    // 1. 시가: 어제 정한 매도
    const sell = new Map(plan.sells.map((x) => [x.sym, x.reason]));
    held = held.filter((h) => {
      const reason = h.pending ?? sell.get(h.sym);
      const o = px(p.open, h.sym, d);
      if (!reason) return true;
      if (!(o > 0)) {
        h.pending = reason; // 거래정지. 풀리면 판다
        return true;
      }
      close(h, d, o, reason);
      return false;
    });
    // 갈아타는 날: 너무 커진 종목을 덜어 똑같은 비중으로. 모자란 종목은 새로 산 뒤 남은 돈으로 채운다
    const slotNow = equityPrev / policy.slots;
    if (plan.rebalance)
      for (const h of held) {
        const o = px(p.open, h.sym, d);
        const over = h.shares * o - slotNow;
        if (!(over > 0)) continue;
        h.shares -= over / o;
        cash += over * (1 - cfg.sellCost);
      }
    // 2. 시가: 어제 정한 매수
    let free = Math.min(plan.free, policy.slots - held.length);
    for (const b of plan.buys) {
      if (free <= 0) break;
      if (held.some((h) => h.sym === b.sym)) continue;
      const o = px(p.open, b.sym, d);
      // 거래정지, 하루 종일 한 가격(상·하한가 잠김), 이미 손절선 아래에서 시작한 종목은 사지 않는다
      if (!(o > 0) || px(p.high, b.sym, d) === px(p.low, b.sym, d) || (b.stop != null && b.stop > 0 && o <= b.stop)) continue;
      const budget = Math.min(slotNow, cash);
      if (budget < slotNow * 0.5) break;
      cash -= budget;
      // 음수 손절은 "산 값에서 n%"
      const stop = b.stop == null ? null : b.stop < 0 ? o * (1 + b.stop / 100) : b.stop;
      held.push({ sym: b.sym, entryDay: d, entry: o, shares: budget / (o * (1 + cfg.buyCost)), stop, peak: o, days: 0, trailing: false, pending: null });
      free--;
    }
    if (plan.rebalance)
      for (const h of held) {
        const o = px(p.open, h.sym, d);
        const short = Math.min(slotNow - h.shares * o, cash);
        if (!(short > 0) || h.entryDay === d) continue;
        const add = short / (o * (1 + cfg.buyCost));
        h.entry = (h.entry * h.shares + o * add) / (h.shares + add);
        h.shares += add;
        cash -= short;
      }
    // 3. 장중 손절, 4. 종가 판단
    let positions = 0;
    held = held.filter((h) => {
      const c = px(p.close, h.sym, d);
      if (!(c > 0)) {
        const past = lastClose(p, h.sym, d);
        // 자료가 끝난 종목(상장폐지·합병)은 마지막 종가로 정리한다. 20거래일까지는 정지로 본다
        if (p.last[h.sym] < d && d - p.last[h.sym] > 20) {
          close(h, d, past, 'delisted');
          return false;
        }
        positions += h.shares * past;
        return true;
      }
      const o = px(p.open, h.sym, d);
      if (h.stop != null && (o <= h.stop || px(p.low, h.sym, d) <= h.stop)) {
        close(h, d, Math.min(o, h.stop), h.trailing ? 'trail' : 'stop');
        return false;
      }
      h.days++;
      h.peak = Math.max(h.peak, c);
      h.pending ??= policy.review?.(h, d, c, prevClose(p, h.sym, d)) ?? null;
      positions += h.shares * c;
      return true;
    });
    const eq = cash + positions;
    equity[d - from] = eq;
    equityPrev = eq;
    plan = policy.decide(d, held);
  }
  // 보유 종목 점검에서 나온 매도도 계획에 넣어 화면이 한 곳만 보게 한다
  const planned = new Set(plan.sells.map((x) => x.sym));
  for (const h of held) if (h.pending && !planned.has(h.sym)) plan.sells.push({ sym: h.sym, reason: h.pending });

  const open = held.map((h) => {
    const c = lastClose(p, h.sym, to);
    return { sym: h.sym, entryDay: h.entryDay, entry: h.entry, exitDay: null, exit: c, reason: h.pending, ret: netReturn(h.entry, c, p.market), stop: h.stop, weight: (h.shares * c) / equityPrev };
  });
  return { from, to, equity, trades, open, plan, cash: cash / equityPrev };
}

export function simulateSwing(p: Prepared, r: SwingRule, from: number, to: number): SimResult {
  const min = MARKET[p.market].sizes[r.size];
  const D = p.dates.length;
  return run(
    p,
    {
      slots: r.slots,
      decide(d, held) {
        const closed = !gateOpen(r.gate, p.weather[d]);
        const staying = held.filter((h) => !h.pending).length;
        const buys = closed
          ? []
          : p.cands[r.entry][d]
              .filter((c) => c.value20 >= min && !held.some((h) => h.sym === c.sym))
              .slice(0, r.slots * 3)
              .map((c) => ({ sym: c.sym, stop: r.stop === 'signalLow' ? p.low[c.sym * D + d] : -r.stop }));
        return { sells: [], buys, free: Math.min(buys.length, r.slots - staying), closed };
      },
      review(h, d, c, prev) {
        if (r.breakevenAt && r.trail && h.stop != null && c >= h.entry * (1 + r.breakevenAt / 100)) h.trailing = true;
        if (h.trailing && h.stop != null) h.stop = Math.max(h.stop, h.entry, h.peak * (1 - r.trail! / 100));
        if (h.trailing && c <= h.stop!) return 'trail';
        if (r.rainExit && p.weather[d] === 1) return 'rain';
        if (r.spike && h.days > 1 && c >= prev * (1 + r.spike / 100)) return 'spike';
        if (r.takeProfit && c >= h.entry * (1 + r.takeProfit / 100)) return 'profit';
        if (r.exitAtMa20 && c >= ma(p, h.sym, d, 20)) return 'mean';
        if (r.noFollowDay && h.days >= r.noFollowDay && c <= h.entry) return 'noFollow';
        if (r.maxDays && h.days >= r.maxDays) return 'time';
        return null;
      },
    },
    from,
    to,
  );
}

/** 그날 장이 끝나고 다음 거래일부터 새 달이면 그날이 월말이다. 마지막 날은 다음 평일로 어림한다 */
export function isMonthEnd(p: Pick<Matrix, 'dates' | 'market'>, d: number): boolean {
  const month = (s: string) => s.slice(0, 7);
  if (d < p.dates.length - 1) return month(p.dates[d]) !== month(p.dates[d + 1]);
  const next = new Date(`${p.dates[d]}T00:00:00Z`);
  do next.setUTCDate(next.getUTCDate() + 1);
  while (next.getUTCDay() % 6 === 0 || (p.market === 'kr' && next.toISOString().slice(5, 10) === '12-31')); // 한국은 12월 31일이 휴장
  return month(p.dates[d]) !== month(next.toISOString());
}

const isDue = (p: Prepared, d: number, every: BasketRule['every']) => {
  if (!isMonthEnd(p, d)) return false;
  const m = Number(p.dates[d].slice(5, 7));
  return every === 'month' || (every === 'quarter' && m % 3 === 0) || (every === 'year' && m === 4);
};

/** 해마다 4월 말에 고른 가치주 (value.job.ts가 만든 목록). 신호일 → 종목 번호 */
export type ValuePicks = Map<string, number[]>;

export function simulateBasket(p: Prepared, r: BasketRule, from: number, to: number, value: ValuePicks = new Map()): SimResult {
  const select = (d: number): number[] => (r.pick === 'value' ? (value.get(p.dates[d]) ?? []) : pickBasket(p, r.pick, d, r.count));
  // 시작하는 날에는 마지막 신호일의 목록을 산다
  const firstPlan = (d: number) => {
    let s = d;
    while (s > 0 && !isDue(p, s, r.every)) s--;
    return select(s);
  };
  return run(
    p,
    {
      slots: r.count,
      decide(d, held) {
        const start = d === from - 1;
        if (!start && !isDue(p, d, r.every)) return noPlan();
        const target = start ? firstPlan(d) : select(d);
        if (!target.length) return noPlan();
        const keep = new Set(target);
        const buys = target.filter((s) => !held.some((h) => h.sym === s)).map((sym) => ({ sym, stop: null }));
        return { sells: held.filter((h) => !keep.has(h.sym)).map((h) => ({ sym: h.sym, reason: 'swap' as const })), buys, free: buys.length, closed: false, rebalance: true };
      },
    },
    from,
    to,
  );
}

/** 종목군: 1년 넘게 거래된 보통주 중 그날 거래가 있던 시가총액 상위 300 (trader-kr-invest U) */
export function universe(p: Prepared, d: number, size = 300): number[] {
  const D = p.dates.length;
  const list: { s: number; cap: number }[] = [];
  for (let s = 0; s < p.symbols.length; s++) {
    const c = p.close[s * D + d];
    if (!(c > 0) || !(p.caps[s] > 0) || p.first[s] < 0 || p.first[s] > d - 252) continue;
    if (p.market === 'kr' && !p.symbols[s].endsWith('0')) continue;
    list.push({ s, cap: (p.caps[s] * c) / p.close[s * D + p.last[s]] });
  }
  return list.sort((a, b) => b.cap - a.cap).slice(0, size).map((x) => x.s);
}

export function pickBasket(p: Prepared, pick: Exclude<Basket, 'value'>, d: number, count: number): number[] {
  const D = p.dates.length;
  const px = (s: number, i: number) => p.close[s * D + i];
  // 월말들: 12개월 전, 1개월 전
  const ends: number[] = [];
  for (let i = d - 1; i >= 0 && ends.length < 12; i--) if (isMonthEnd(p, i)) ends.push(i);
  const score = (s: number): number => {
    if (pick === 'momentum') {
      if (ends.length < 12) return NaN;
      return closeAt(p, s, ends[0]) / closeAt(p, s, ends[11]) - 1;
    }
    let hi = 0;
    let n = 0;
    let sum = 0;
    let sq = 0;
    let prev = NaN;
    for (let i = Math.max(0, d - 251); i <= d; i++) {
      const c = px(s, i);
      if (!(c > 0)) continue;
      hi = Math.max(hi, c);
      if (prev > 0) {
        const r = c / prev - 1;
        n++;
        sum += r;
        sq += r * r;
      }
      prev = c;
    }
    if (pick === 'high52') return px(s, d) / hi;
    return n >= 200 ? -Math.sqrt(sq / n - (sum / n) ** 2) : NaN; // 덜 출렁일수록 앞
  };
  return universe(p, d)
    .map((s) => ({ s, v: score(s) }))
    .filter((x) => Number.isFinite(x.v))
    .sort((a, b) => b.v - a.v)
    .slice(0, count)
    .map((x) => x.s);
}

/** 지수 하나를 사고 가만히 있거나(나무늘보), 월말마다 평균 아래면 현금으로 피한다(미어캣) */
export function simulateIndex(p: Prepared, r: IndexRule, from: number, to: number): SimResult {
  const cost = MARKET[p.market].etfCost;
  const b = p.benchmark;
  const ok = (d: number) => {
    if (!r.timing) return true;
    const ends: number[] = [];
    for (let i = d; i >= 0 && ends.length < r.timing; i--) if (i === d || isMonthEnd(p, i)) ends.push(b[i]);
    return b[d] > ends.reduce((x, y) => x + y, 0) / ends.length;
  };
  const equity = new Float64Array(Math.max(0, to - from + 1));
  const trades: Trade[] = [];
  let cash = 1;
  let pos: { day: number; entry: number; shares: number } | null = null;
  let want = ok(Math.max(0, from - 1));
  const ret = (entry: number, exit: number) => (exit * (1 - cost)) / (entry * (1 + cost)) - 1;
  for (let d = from; d <= to; d++) {
    // 지수 시가는 따로 없어서 전날 종가로 사고판 것으로 친다
    const px = b[Math.max(0, d - 1)];
    if (want && !pos) {
      pos = { day: d, entry: px, shares: cash / (px * (1 + cost)) };
      cash = 0;
    } else if (!want && pos) {
      cash = pos.shares * px * (1 - cost);
      trades.push({ sym: INDEX_SYM, entryDay: pos.day, entry: pos.entry, exitDay: d, exit: px, reason: 'timing', ret: ret(pos.entry, px), stop: null, weight: 0 });
      pos = null;
    }
    equity[d - from] = pos ? pos.shares * b[d] : cash;
    if (r.timing && isMonthEnd(p, d)) want = ok(d);
  }
  const open: Trade[] = pos ? [{ sym: INDEX_SYM, entryDay: pos.day, entry: pos.entry, exitDay: null, exit: b[to], reason: null, ret: ret(pos.entry, b[to]), stop: null, weight: 1 }] : [];
  const plan = noPlan();
  if (want && !pos) {
    plan.buys.push({ sym: INDEX_SYM, stop: null });
    plan.free = 1;
  }
  if (!want && pos) plan.sells.push({ sym: INDEX_SYM, reason: 'timing' });
  return { from, to, equity, trades, open, plan, cash: pos ? 0 : 1 };
}

/** 부엉이가 그날 밤 고른 것 */
export interface ClaudeCall {
  buys: number[];
  sells: number[];
}

export function simulateClaude(p: Prepared, r: ClaudeRule, from: number, to: number, calls: Map<string, ClaudeCall>): SimResult {
  return run(
    p,
    {
      slots: r.slots,
      decide(d, held) {
        const call = calls.get(p.dates[d]);
        if (!call) return noPlan();
        const sells = held.filter((h) => call.sells.includes(h.sym)).map((h) => ({ sym: h.sym, reason: 'choice' as const }));
        const buys = call.buys.filter((s) => !held.some((h) => h.sym === s)).map((sym) => ({ sym, stop: -r.stop }));
        return { sells, buys, free: Math.min(buys.length, r.slots - held.length + sells.length), closed: false };
      },
    },
    from,
    to,
  );
}

/** 신호 하나를 규칙대로 사고팔았다면. 눈 훈련이 쓴다 (자리·날씨는 보지 않는다) */
export function singleTrade(p: Prepared, r: SwingRule, sym: number, signalDay: number, to = p.dates.length - 1): Trade | null {
  const D = p.dates.length;
  const day = signalDay + 1;
  if (day > to || !(p.open[sym * D + day] > 0)) return null;
  const only: Prepared = { ...p, cands: { ...p.cands, [r.entry]: Array.from({ length: D }, (_, d) => (d === signalDay ? [{ sym, rank: 0, value20: Infinity }] : [])) } };
  const res = simulateSwing(only, { ...r, gate: 'always', slots: 1, rainExit: false }, day, Math.min(to, day + 130));
  return res.trades[0] ?? res.open[0] ?? null;
}

export function netReturn(entry: number, exit: number, market: Market) {
  const cfg = MARKET[market];
  return (exit * (1 - cfg.sellCost)) / (entry * (1 + cfg.buyCost)) - 1;
}

/** d일까지의 마지막 종가 */
export function closeAt(p: Matrix, sym: number, d: number): number {
  const D = p.dates.length;
  for (let i = d; i >= 0; i--) if (p.close[sym * D + i] > 0) return p.close[sym * D + i];
  return NaN;
}
const lastClose = closeAt;
const prevClose = (p: Matrix, sym: number, d: number) => closeAt(p, sym, d - 1);

function ma(p: Matrix, sym: number, d: number, n: number): number {
  const D = p.dates.length;
  let sum = 0;
  let k = 0;
  for (let i = d; i >= 0 && k < n; i--) {
    const c = p.close[sym * D + i];
    if (!(c > 0)) continue;
    sum += c;
    k++;
  }
  return k ? sum / k : NaN;
}

export function drawdown(values: ArrayLike<number>): number {
  let peak = 1;
  let worst = 0;
  for (let i = 0; i < values.length; i++) {
    peak = Math.max(peak, values[i]);
    worst = Math.min(worst, values[i] / peak - 1);
  }
  return worst * 100;
}

/** 비교 지수를 from 전날 종가 = 1로 */
export function indexCurve(p: Matrix, from: number, to: number): Float64Array {
  const base = p.benchmark[Math.max(0, from - 1)];
  return Float64Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => p.benchmark[from + i] / base);
}
