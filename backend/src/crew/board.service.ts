import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CrewService } from './crew.service.js';
import type { Prepared } from './engine.js';
import { MARKET, type Market } from './roster.js';
import { OTHER, sectorGroup, TWIN } from './sector-groups.js';

/** 1일, 1주, 1달, 3달 */
const PERIODS = { d1: 1, w1: 5, m1: 21, m3: 63 } as const;
type Period = keyof typeof PERIODS;
type Change = Record<Period, number | null>;

/** 지도에 그리는 종목 수: 섹터마다 시가총액 큰 순. 나머지는 섹터를 누르면 다 나온다 */
const PER_SECTOR = 14;
/** 지도에 넣는 최소 시가총액. 아주 작은 회사가 등락 순위를 어지럽히지 않게 */
const MIN_CAP: Record<Market, number> = { kr: 100e9, us: 2e9 };

export interface Stock {
  symbol: string;
  name: string;
  cap: number;
  close: number;
  change: Change;
  by: string[];
}

/** 섹터 지도: 섹터마다 어떤 종목이 들어 있고 얼마나 움직였나. 전부 계산이다 */
@Injectable()
export class BoardService {
  private readonly cache = new Map<Market, { stamp: string; stocks: Map<string, Stock[]> }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly crew: CrewService,
  ) {}

  async board(market: Market) {
    const p = await this.crew.data(market);
    if (!p) return { market, asOf: null, index: null, advancers: 0, decliners: 0, sectors: [] };
    const groups = await this.groups(market, p);
    const all = [...groups.values()].flat();
    return {
      market,
      asOf: p.dates.at(-1)!,
      index: { label: MARKET[market].benchmarkLabel, change: changeOf((d) => p.benchmark[d], p.dates.length) },
      advancers: all.filter((s) => (s.change.d1 ?? 0) > 0).length,
      decliners: all.filter((s) => (s.change.d1 ?? 0) < 0).length,
      sectors: [...groups].map(([name, stocks]) => ({ ...summary(name, stocks), stocks: stocks.slice(0, PER_SECTOR) })).sort((a, b) => Number(a.name === OTHER) - Number(b.name === OTHER) || b.cap - a.cap),
    };
  }

  /** 섹터 하나의 모든 종목 */
  async sector(market: Market, name: string) {
    const p = await this.crew.data(market);
    const stocks = p && (await this.groups(market, p)).get(name);
    if (!p || !stocks) throw new NotFoundException('없는 섹터예요');
    return { market, asOf: p.dates.at(-1)!, ...summary(name, stocks), stocks };
  }

  /** 종목 하나의 섹터 이름 */
  async sectorOf(market: Market, symbol: string): Promise<string | null> {
    const p = await this.crew.data(market);
    if (!p) return null;
    for (const [name, stocks] of await this.groups(market, p)) if (stocks.some((s) => s.symbol === symbol)) return name;
    return null;
  }

  private async groups(market: Market, p: Prepared): Promise<Map<string, Stock[]>> {
    const held = await this.crew.holders(market);
    const stamp = `${p.dates.at(-1)}/${p.symbols.length}/${[...held].map(([s, by]) => s + by.length).join()}`;
    const hit = this.cache.get(market);
    if (hit?.stamp === stamp) return hit.stocks;
    const D = p.dates.length;
    const industry = new Map((await this.prisma.symbol.findMany({ where: { market }, select: { symbol: true, industry: true } })).map((s) => [s.symbol, s.industry]));
    const out = new Map<string, Stock[]>();
    p.symbols.forEach((symbol, s) => {
      const c = p.close[s * D + D - 1];
      if (!(c > 0) || !(p.caps[s] >= MIN_CAP[market]) || TWIN.has(symbol)) return;
      const name = p.names[s];
      const stock: Stock = { symbol, name, cap: p.caps[s], close: c, change: changeOf((d) => p.close[s * D + d], D), by: held.get(symbol) ?? [] };
      const g = sectorGroup(market, symbol, name, industry.get(symbol));
      const list = out.get(g);
      if (list) list.push(stock);
      else out.set(g, [stock]);
    });
    for (const list of out.values()) list.sort((a, b) => b.cap - a.cap);
    this.cache.set(market, { stamp, stocks: out });
    return out;
  }
}

function changeOf(at: (d: number) => number, D: number): Change {
  const now = at(D - 1);
  const pct = (n: number) => {
    // 그날 거래가 없었으면 그 앞 날로
    for (let d = D - 1 - n; d >= 0 && d > D - 8 - n; d--) if (at(d) > 0) return (now / at(d) - 1) * 100;
    return null;
  };
  return { d1: pct(PERIODS.d1), w1: pct(PERIODS.w1), m1: pct(PERIODS.m1), m3: pct(PERIODS.m3) };
}

/** 섹터 등락 = 섹터 시가총액이 그동안 몇 % 바뀌었나 */
function summary(name: string, stocks: Stock[]) {
  const cap = stocks.reduce((a, s) => a + s.cap, 0);
  const mean = (k: Period) => {
    const ok = stocks.filter((s) => s.change[k] != null);
    const now = ok.reduce((a, s) => a + s.cap, 0);
    const then = ok.reduce((a, s) => a + s.cap / (1 + s.change[k]! / 100), 0);
    return then ? (now / then - 1) * 100 : null;
  };
  return {
    name,
    cap,
    count: stocks.length,
    up: stocks.filter((s) => (s.change.d1 ?? 0) > 0).length,
    down: stocks.filter((s) => (s.change.d1 ?? 0) < 0).length,
    change: { d1: mean('d1'), w1: mean('w1'), m1: mean('m1'), m3: mean('m3') } as Change,
  };
}
