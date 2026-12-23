import { BadRequestException, Injectable, NotFoundException, type OnApplicationBootstrap, ServiceUnavailableException } from '@nestjs/common';
import type { CrewCall } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { nextOpen } from './next-open.js';
import { type ClaudeCall, closeAt, drawdown, INDEX_SYM, indexCurve, prepare, type Prepared, type SimResult, simulateBasket, simulateClaude, simulateIndex, simulateSwing, singleTrade, type Trade } from './engine.js';
import { loadMatrix, matrixStamp } from './matrix-store.js';
import { type AiId, CREW, type CrewMember, MARKET, type Market, member, SEASON_FROM, type SwingRule } from './roster.js';
import { loadValuePicks } from './value.job.js';

const WEATHER = [null, 'rain', 'cloudy', 'clear'] as const;
/** 화면에 보내는 개수 */
const MAX_PICKS = 12;
const MAX_SHARED = 8;
const MAX_CLOSED = 60;
/** AI들이 흔히 쓰는 손절폭 (오닐 7~8%) */
const COMMON_STOP = 0.08;
const FOLLOW = 'crew_follow';
/** 눈 훈련은 며칠에서 몇 주 안에 결과가 나오는 AI의 자리만 낸다 */
const QUIZ_AIS = CREW.filter((m): m is CrewMember & { rule: SwingRule } => m.rule.kind === 'swing');

interface Called extends ClaudeCall {
  why: Map<number, string>;
}
export interface League {
  p: Prepared;
  from: number;
  sims: Map<AiId, SimResult>;
  calls: Map<string, Called>;
  rows: CrewCall[];
}

/** AI 모의 계좌: 누가 무엇을 사고팔았고 얼마나 벌었나 (docs/crew.md). 응답 모양은 packages/contracts의 Crew* */
@Injectable()
export class CrewService implements OnApplicationBootstrap {
  private readonly matrices = new Map<Market, { stamp: number; p: Promise<Prepared | null> }>();
  private readonly leagues = new Map<Market, { key: string; league: Promise<League> }>();

  constructor(private readonly prisma: PrismaService) {}

  /** 첫 화면이 비지 않게 서버가 켜질 때 미리 읽어 둔다. 기다리지 않고, 실패하면 첫 요청이 다시 읽는다 */
  onApplicationBootstrap() {
    const warm = (m: Market) => this.league(m).catch(() => null);
    void warm('kr').then(() => warm('us'));
  }

  /** 묶음 파일이 새로 쓰이면 다시 읽는다. 동시에 여러 요청이 와도 한 번만 읽는다 */
  data(market: Market): Promise<Prepared | null> {
    const stamp = matrixStamp(market);
    const hit = this.matrices.get(market);
    if (hit?.stamp === stamp) return hit.p;
    const p = loadMatrix(market).then((m) => (m ? prepare(m) : null));
    this.matrices.set(market, { stamp, p });
    p.catch(() => this.matrices.delete(market));
    return p;
  }

  /** 모든 AI를 시즌 첫날부터 오늘까지 돌린 결과. 1초가 안 걸려서 저장하지 않고 자료가 바뀔 때만 다시 한다 */
  async league(market: Market): Promise<League> {
    const p = await this.data(market);
    if (!p) throw new ServiceUnavailableException('일봉 묶음을 아직 받지 않았어요');
    const rows = await this.prisma.crewCall.findMany({ where: { market }, orderBy: { tradeDate: 'asc' } });
    const key = `${matrixStamp(market)}/${rows.length}/${rows.at(-1)?.createdAt.getTime() ?? 0}`;
    const hit = this.leagues.get(market);
    if (hit?.key === key) return hit.league;
    const league = this.play(p, rows);
    this.leagues.set(market, { key, league });
    league.catch(() => this.leagues.delete(market));
    return league;
  }

  private async play(p: Prepared, rows: CrewCall[]): Promise<League> {
    const at = new Map(p.symbols.map((s, i) => [s, i]));
    const calls = new Map(
      rows.map((r) => {
        const buys = (r.buys as unknown as Called_[]).filter((x) => at.has(x.symbol));
        const sells = (r.sells as unknown as Called_[]).filter((x) => at.has(x.symbol));
        const why = new Map([...buys, ...sells].map((x) => [at.get(x.symbol)!, x.why]));
        return [day(r.tradeDate), { buys: buys.map((x) => at.get(x.symbol)!), sells: sells.map((x) => at.get(x.symbol)!), why }] as const;
      }),
    );
    const from = Math.max(1, p.dates.findIndex((d) => d >= SEASON_FROM));
    const to = p.dates.length - 1;
    const value = await loadValuePicks(p);
    const sims = new Map<AiId, SimResult>();
    for (const m of CREW) {
      const r = m.rule;
      if (r.kind === 'swing') sims.set(m.id, simulateSwing(p, r, from, to));
      else if (r.kind === 'index') sims.set(m.id, simulateIndex(p, r, from, to));
      else if (r.kind === 'basket') {
        const s = simulateBasket(p, r, from, to, value);
        // 가치주 목록을 아직 못 만들었으면 두더지만 쉰다 (절대 규칙 4)
        if (s.open.length || s.trades.length) sims.set(m.id, s);
      } else if (rows.length) {
        // 부엉이는 처음 고른 다음 날부터 산다. 처음 고른 밤에는 돌릴 날이 없고 계획만 나온다
        const first = p.dates.indexOf(day(rows[0].tradeDate));
        if (first >= 0) sims.set(m.id, simulateClaude(p, r, first + 1, to, calls));
      }
    }
    return { p, from, sims, calls, rows };
  }

  /** 종목 → 지금 들고 있는 AI들 */
  async holders(market: Market): Promise<Map<string, AiId[]>> {
    const { p, sims } = await this.league(market);
    const out = new Map<string, AiId[]>();
    for (const [id, s] of sims)
      for (const t of s.open) {
        if (t.sym === INDEX_SYM) continue;
        const k = p.symbols[t.sym];
        out.set(k, [...(out.get(k) ?? []), id]);
      }
    return out;
  }

  async overview(market: Market) {
    const p = await this.data(market);
    if (!p) return { market, ready: false, asOf: null, nextOpen: null, weather: null, breadth: null, index: null, dates: [], ais: [], picks: [], shared: [], mine: [], follow: null, owlNote: null };
    const lg = await this.league(market);
    const t = p.dates.length - 1;
    const idx = indexCurve(p, lg.from, t);
    const last = lg.rows.at(-1);
    return {
      market,
      ready: true,
      asOf: p.dates[t],
      nextOpen: nextOpen(market, p.dates[t]),
      weather: WEATHER[p.weather[t]],
      breadth: Number.isNaN(p.breadth[t]) ? null : p.breadth[t],
      index: { label: MARKET[market].benchmarkLabel, changePct: (p.benchmark[t] / p.benchmark[t - 1] - 1) * 100, returns: returnsOf(idx), curve: percents(idx) },
      dates: p.dates.slice(lg.from),
      ais: CREW.flatMap((m) => this.ai(lg, m)),
      picks: this.picks(lg),
      shared: await this.shared(lg),
      mine: await this.mine(lg),
      follow: (await this.follows())[market] ?? null,
      owlNote: last ? { date: day(last.tradeDate), text: last.note } : null,
    };
  }

  /** AI 한 마리의 화면 값 */
  private ai(lg: League, m: CrewMember) {
    const { p, from } = lg;
    const s = lg.sims.get(m.id);
    const t = p.dates.length - 1;
    // 아직 시작하지 않은 부엉이도 자리는 보여준다. 다른 AI는 자료가 없으면 뺀다
    if (!s && m.id !== 'owl') return [];
    const { rule: _, ...info } = m;
    const trades = s?.trades ?? [];
    const open = s?.open ?? [];
    const before = s ? Math.max(0, s.from - from) : Infinity;
    const curve = s ? percents(s.equity) : [];
    return [
      {
        ...info,
        startedAt: s && s.from <= t ? p.dates[s.from] : null,
        returns: returnsOf(s?.equity ?? new Float64Array()),
        mdd: round(drawdown(s?.equity ?? [])),
        trades: trades.length,
        winRate: trades.length ? round((trades.filter((x) => x.ret > 0).length / trades.length) * 100, 0) : null,
        holdings: open.length,
        cash: round((s?.cash ?? 1) * 100, 0),
        curve: p.dates.slice(from).map((_d, k) => (k < before ? null : (curve[k - before] ?? null))),
        bought: [...open, ...trades].filter((x) => x.entryDay === t).map((x) => this.tick(p, x)),
        sold: trades.filter((x) => x.exitDay === t).map((x) => this.tick(p, x)),
        next: this.next(lg, m),
        top: [...open].sort((a, b) => b.ret - a.ret).slice(0, 4).map((x) => this.tick(p, x)),
      },
    ];
  }

  private next(lg: League, m: CrewMember) {
    const s = lg.sims.get(m.id);
    const { p } = lg;
    if (!s) return { buys: [], sells: [], closed: false };
    const open = new Map(s.open.map((x) => [x.sym, x]));
    return {
      buys: s.plan.buys.slice(0, s.plan.free).map((b) => this.name(p, b.sym)),
      sells: s.plan.sells.flatMap((x) => (open.has(x.sym) ? { ...this.tick(p, open.get(x.sym)!), reason: x.reason } : [])),
      closed: s.plan.closed,
    };
  }

  /** AI들이 고른 종목: 내일 살 것 먼저, 없으면 마지막 장에서 산 것. 여러 마리가 고른 순 */
  private picks(lg: League) {
    const { p } = lg;
    const t = p.dates.length - 1;
    const found = new Map<number, { by: AiId[]; when: 'next' | 'today'; why: string; stop: number | null }>();
    const add = (sym: number, m: CrewMember, when: 'next' | 'today', stop: number | null, signalDay: number) => {
      const x = found.get(sym);
      if (x) {
        if (!x.by.includes(m.id)) x.by.push(m.id);
        return;
      }
      found.set(sym, { by: [m.id], when, stop, why: this.why(lg, m, sym, signalDay) });
    };
    for (const m of CREW) {
      const s = lg.sims.get(m.id);
      if (!s || m.rule.kind === 'index') continue;
      for (const b of s.plan.buys.slice(0, s.plan.free)) add(b.sym, m, 'next', stopPrice(b.stop, closeAt(p, b.sym, t)), t);
    }
    for (const m of CREW) for (const x of lg.sims.get(m.id)?.open ?? []) if (x.entryDay === t && x.sym !== INDEX_SYM) add(x.sym, m, 'today', x.stop, t - 1);
    return [...found]
      .sort((a, b) => Number(b[1].when === 'next') - Number(a[1].when === 'next') || b[1].by.length - a[1].by.length)
      .slice(0, MAX_PICKS)
      .map(([sym, x]) => ({ ...this.quote(p, sym), ...x }));
  }

  /** 가장 많은 AI가 같이 들고 있는 종목. 같으면 요즘 많이 오른 순 */
  private async shared(lg: League) {
    const { p } = lg;
    const at = new Map(p.symbols.map((s, i) => [s, i]));
    const t = p.dates.length - 1;
    const month = (sym: number) => closeAt(p, sym, t) / closeAt(p, sym, t - 21) - 1;
    return [...(await this.holders(p.market))]
      .map(([symbol, by]) => ({ sym: at.get(symbol)!, by }))
      .sort((a, b) => b.by.length - a.by.length || month(b.sym) - month(a.sym))
      .slice(0, MAX_SHARED)
      .map(({ sym, by }) => ({ ...this.quote(p, sym), by }));
  }

  /** 내 보유 종목을 AI들은 들고 있나, 흔한 손절선 아래로 내려왔나 */
  private async mine(lg: League) {
    const { p } = lg;
    const holders = await this.holders(p.market);
    const rows = await this.prisma.holding.findMany({ where: { info: { market: p.market } }, include: { info: { select: { nameKo: true, nameEn: true } } } });
    const out = [];
    for (const h of rows) {
      const sym = p.symbols.indexOf(h.symbol);
      // ETF처럼 묶음에 없는 종목은 일봉 표에서 읽는다
      const close = sym >= 0 ? closeAt(p, sym, p.dates.length - 1) : (await this.prisma.priceBar.findFirst({ where: { symbol: h.symbol }, orderBy: { date: 'desc' }, select: { close: true } }))?.close;
      if (!close) continue;
      const stop = h.avgCost * (1 - COMMON_STOP);
      out.push({ symbol: h.symbol, name: h.info.nameKo ?? h.info.nameEn, close, ret: round((close / h.avgCost - 1) * 100, 2), by: holders.get(h.symbol) ?? [], brokenStop: close <= stop ? stop : null });
    }
    return out;
  }

  async detail(market: Market, id: string) {
    const m = member(id);
    if (!m) throw new NotFoundException('없는 AI예요');
    const lg = await this.league(market);
    const { p } = lg;
    const t = p.dates.length - 1;
    const [ai] = this.ai(lg, m);
    if (!ai) throw new NotFoundException('이 AI는 아직 준비 중이에요');
    const s = lg.sims.get(m.id);
    const from = s && s.from <= t ? s.from : lg.from;
    const idx = indexCurve(p, from, t);
    const buys = s?.plan.buys.slice(0, s.plan.free) ?? [];
    const order = (sym: number, stop: number | null, why: string) => {
      const n = this.name(p, sym);
      const close = sym === INDEX_SYM ? p.benchmark[t] : closeAt(p, sym, t);
      return { symbol: n.symbol, name: n.name, close, stop: stopPrice(stop, close), why };
    };
    const open = new Map((s?.open ?? []).map((x) => [x.sym, x]));
    return {
      market,
      asOf: p.dates[t],
      nextOpen: nextOpen(market, p.dates[t]),
      ai: { ...ai, curve: ai.curve.slice(from - lg.from) },
      slots: m.rule.kind === 'basket' ? m.rule.count : m.rule.kind === 'index' ? 1 : m.rule.slots,
      index: { label: MARKET[market].benchmarkLabel, returns: returnsOf(idx), mdd: round(drawdown(idx)), curve: percents(idx) },
      dates: p.dates.slice(from),
      positions: [...(s?.open ?? [])].sort((a, b) => b.ret - a.ret).map((x) => ({ ...this.name(p, x.sym), entryDate: p.dates[x.entryDay], entry: x.entry, close: x.exit, ret: round(x.ret * 100), weight: round(x.weight * 100), stop: x.stop })),
      closed: [...(s?.trades ?? [])]
        .sort((a, b) => b.exitDay! - a.exitDay!)
        .slice(0, MAX_CLOSED)
        .map((x) => ({ ...this.name(p, x.sym), entryDate: p.dates[x.entryDay], exitDate: p.dates[x.exitDay!], entry: x.entry, exit: x.exit, ret: round(x.ret * 100), reason: x.reason! })),
      orders: {
        buys: buys.map((b) => order(b.sym, b.stop, this.why(lg, m, b.sym, t))),
        sells: (s?.plan.sells ?? []).flatMap((x) => (open.has(x.sym) ? { ...order(x.sym, null, lg.calls.get(p.dates[t])?.why.get(x.sym) ?? ''), ret: round(open.get(x.sym)!.ret * 100), reason: x.reason } : [])),
      },
      months: s ? months(p, s, idx) : [],
      notes: m.id === 'owl' ? lg.rows.slice(-10).reverse().map((r) => ({ date: day(r.tradeDate), text: r.note })) : [],
    };
  }

  /** 종목 하나를 AI들이 어떻게 하고 있나 */
  async stances(symbol: string) {
    const info = await this.prisma.symbol.findUnique({ where: { symbol }, select: { market: true } });
    const market: Market = info?.market ?? (/^\d/.test(symbol) ? 'kr' : 'us');
    const p = await this.data(market);
    const sym = p?.symbols.indexOf(symbol) ?? -1;
    if (!p || sym < 0) return { market, asOf: p?.dates.at(-1) ?? null, stances: [] };
    const lg = await this.league(market);
    const stances = CREW.flatMap((m) => {
      const s = lg.sims.get(m.id);
      if (!s || m.rule.kind === 'index') return [];
      const open = s.open.find((x) => x.sym === sym);
      const selling = s.plan.sells.find((x) => x.sym === sym);
      const buying = s.plan.buys.slice(0, s.plan.free).some((x) => x.sym === sym);
      const past = s.trades.filter((x) => x.sym === sym).at(-1);
      const base = { id: m.id, name: m.name };
      if (open) return { ...base, state: selling ? 'sell' : 'hold', ret: round(open.ret * 100), date: p.dates[open.entryDay], reason: selling?.reason ?? null };
      if (buying) return { ...base, state: 'buy', ret: null, date: null, reason: null };
      if (past) return { ...base, state: 'sold', ret: round(past.ret * 100), date: p.dates[past.exitDay!], reason: past.reason };
      return { ...base, state: 'none', ret: null, date: null, reason: null };
    });
    return { market, asOf: p.dates.at(-1)!, stances };
  }

  async setFollow(market: Market, id: string | null, budget: number) {
    if (id !== null && !member(id)) throw new BadRequestException('없는 AI예요');
    if (id !== null && !(budget > 0 && budget < 1e12)) throw new BadRequestException('금액을 확인해 주세요');
    const all = { ...(await this.follows()) };
    if (id === null) delete all[market];
    else all[market] = { id: id as AiId, budget };
    await this.prisma.setting.upsert({ where: { key: FOLLOW }, create: { key: FOLLOW, value: all }, update: { value: all } });
    return all[market] ?? null;
  }

  private async follows() {
    const row = await this.prisma.setting.findUnique({ where: { key: FOLLOW } });
    return (row?.value ?? {}) as Partial<Record<Market, { id: AiId; budget: number }>>;
  }

  /** 눈 훈련 한 문제: AI가 실제로 산 자리 하나를 골라 이름과 날짜를 가린다. 결과가 다 나온 자리만 낸다 */
  async quiz(market: Market) {
    const p = await this.data(market);
    if (!p) throw new ServiceUnavailableException('일봉 묶음을 아직 받지 않았어요');
    const D = p.dates.length;
    for (let tries = 0; tries < 400; tries++) {
      const m = QUIZ_AIS[Math.floor(Math.random() * QUIZ_AIS.length)];
      const d = 260 + Math.floor(Math.random() * (D - 330));
      const list = p.cands[m.rule.entry][d].filter((c) => c.value20 >= MARKET[market].sizes[m.rule.size]);
      if (!list.length) continue;
      const { sym } = list[Math.floor(Math.random() * list.length)];
      const t = singleTrade(p, m.rule, sym, d);
      if (!t || t.exitDay == null) continue;
      const base = p.close[sym * D + d];
      const stop = m.rule.stop === 'signalLow' ? (p.low[sym * D + d] / base) * 100 : 100 - m.rule.stop;
      return { token: Buffer.from(`${sym}.${d}.${m.id}`).toString('base64url'), ai: m.id, bars: bars(p, sym, Math.max(0, d - 100), d, base), stop };
    }
    throw new BadRequestException('낼 문제가 없어요');
  }

  async quizAnswer(market: Market, token: string) {
    const p = await this.data(market);
    const [a, b, id] = Buffer.from(String(token), 'base64url').toString().split('.');
    const [sym, d] = [Number(a), Number(b)];
    const m = QUIZ_AIS.find((x) => x.id === id);
    const t = p && m && sym >= 0 && sym < p.symbols.length && d >= 0 && d < p.dates.length ? singleTrade(p, m.rule, sym, d) : null;
    if (!p || !t) throw new BadRequestException('문제를 다시 받아 주세요');
    const end = Math.min(p.dates.length - 1, Math.max(t.exitDay! + 5, d + 20));
    const base = p.close[sym * p.dates.length + d];
    // 거래 없는 날은 봉이 없으므로 판 날의 봉 번호를 센다
    return { symbol: p.symbols[sym], name: p.names[sym], signalDate: p.dates[d], after: bars(p, sym, d + 1, end, base), exitIndex: bars(p, sym, d + 1, t.exitDay!, base).length - 1, ret: round(t.ret * 100), reason: t.reason };
  }

  private name(p: Prepared, sym: number) {
    // 지수는 살 수 있는 ETF로 적는다
    if (sym === INDEX_SYM) return { symbol: MARKET[p.market].benchmark, name: p.market === 'kr' ? 'KODEX 200' : 'S&P 500 ETF', ret: null, reason: null };
    return { symbol: p.symbols[sym], name: p.names[sym], ret: null, reason: null };
  }

  private tick(p: Prepared, x: Trade) {
    return { ...this.name(p, x.sym), ret: round(x.ret * 100), reason: x.reason };
  }

  quote(p: Prepared, sym: number) {
    const D = p.dates.length;
    const close = closeAt(p, sym, D - 1);
    const spark = Array.from(p.close.subarray(sym * D + D - 60, sym * D + D)).filter((c) => c > 0);
    return { symbol: p.symbols[sym], name: p.names[sym], close, changePct: round((close / closeAt(p, sym, D - 2) - 1) * 100, 2), spark };
  }

  /** 왜 골랐나. 주식을 몰라도 읽히게 숫자 하나씩만 */
  why(lg: League, m: CrewMember, sym: number, d: number): string {
    const { p } = lg;
    if (sym === INDEX_SYM) return '지수가 최근 10개월 평균보다 위에 있어요';
    const D = p.dates.length;
    const own = lg.calls.get(p.dates[d])?.why.get(sym);
    if (m.rule.kind === 'claude') return own ?? '';
    const c = closeAt(p, sym, d);
    const day1 = (c / closeAt(p, sym, d - 1) - 1) * 100;
    const past = (n: number) => (c / closeAt(p, sym, d - n) - 1) * 100;
    let high = 0;
    for (let i = Math.max(0, d - 251); i <= d; i++) high = Math.max(high, p.close[sym * D + i] || 0);
    if (m.rule.kind === 'swing') {
      let v = 0;
      for (let i = d - 20; i < d; i++) v += p.value[sym * D + i] || 0;
      const vr = p.value[sym * D + d] / (v / 20);
      if (m.rule.entry === 'burst') return vr >= 1.5 ? `하루에 ${pct(day1)} 튀었어요. 거래도 평소의 ${vr.toFixed(1)}배로 몰렸어요` : `하루에 ${pct(day1)} 튀었고 전날보다 거래가 늘었어요`;
      if (m.rule.entry === 'breakout') return `최근 한 달 최고가를 넘었어요. 거래는 평소의 ${vr.toFixed(1)}배예요`;
      if (m.rule.entry === 'pullback') return `석 달 동안 ${pct(past(63))}, 잠깐 쉬다가 하루에 ${pct(day1)} 다시 올랐어요`;
      return `1년 최고가에서 ${pct((c / high - 1) * 100)} 빠진 뒤 ${pct(day1)} 튀었어요`;
    }
    if (m.rule.kind === 'basket') {
      if (m.rule.pick === 'momentum') return `1년 동안 ${pct(past(252))} 올랐어요`;
      if (m.rule.pick === 'high52') return high - c < c * 0.001 ? '지금이 1년 최고가예요' : `1년 최고가까지 ${((high / c - 1) * 100).toFixed(1)}% 남았어요`;
      if (m.rule.pick === 'lowvol') return '1년 동안 가장 덜 출렁인 축이에요';
      return '값이 싸고 이익을 잘 내요';
    }
    return '';
  }
}

interface Called_ {
  symbol: string;
  why: string;
}

const day = (d: Date) => d.toISOString().slice(0, 10);
const round = (n: number, k = 1) => Math.round(n * 10 ** k) / 10 ** k;
const pct = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(Math.abs(n) >= 100 ? 0 : 1)}%`;
const percents = (eq: Float64Array) => Array.from(eq, (v) => round((v - 1) * 100, 2));
/** 엔진의 손절 표기: 음수면 산 값에서 n%, 양수면 가격 */
const stopPrice = (stop: number | null, close: number) => (stop == null ? null : stop < 0 ? close * (1 + stop / 100) : stop);

function returnsOf(eq: Float64Array) {
  const last = eq.at(-1) ?? 1;
  const back = (n: number) => (eq.length > n ? round((last / eq[eq.length - 1 - n] - 1) * 100, 2) : null);
  return { w1: back(5), m1: back(21), m3: back(63), ytd: round((last - 1) * 100, 2) };
}

function months(p: Prepared, s: SimResult, idx: Float64Array) {
  const out: { month: string; ai: number; index: number }[] = [];
  let a = 1;
  let b = 1;
  for (let i = 0; i < s.equity.length; i++) {
    const month = p.dates[s.from + i].slice(0, 7);
    if (i + 1 < s.equity.length && p.dates[s.from + i + 1].slice(0, 7) === month) continue;
    out.push({ month, ai: round((s.equity[i] / a - 1) * 100), index: round((idx[i] / b - 1) * 100) });
    a = s.equity[i];
    b = idx[i];
  }
  return out;
}

function bars(p: Prepared, sym: number, from: number, to: number, base: number) {
  const D = p.dates.length;
  const out: { o: number; h: number; l: number; c: number; v: number }[] = [];
  const x = (f: Float32Array, d: number) => round((f[sym * D + d] / base) * 100, 2);
  for (let d = from; d <= to; d++) if (p.close[sym * D + d] > 0) out.push({ o: x(p.open, d), h: x(p.high, d), l: x(p.low, d), c: x(p.close, d), v: p.value[sym * D + d] });
  return out;
}
