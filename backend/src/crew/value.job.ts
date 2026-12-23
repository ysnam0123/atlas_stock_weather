import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { repoRoot } from '../common/paths.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SkillRunnerService } from '../skills/skill-runner.service.js';
import { isMonthEnd, type Matrix, prepare, type Prepared, universe, type ValuePicks } from './engine.js';
import type { Market } from './roster.js';

const COUNT = 30;
/** 첫 신호. 2026년 1월에 시작하는 계좌는 2025년 4월 목록을 들고 있다 */
const FIRST_YEAR = 2025;

export interface Fact {
  equity: number | null;
  equityPrev: number | null;
  ni: number | null;
}

const path = (m: Market) => join(repoRoot(), 'data', 'matrix', `${m}-value.json`);

/** 저PBR 순위와 고ROE 순위를 더해 앞에서부터 (trader-kr-invest value.py). 같으면 코드 순 */
export function rankValue(rows: { symbol: string; cap: number; fact: Fact }[], count = COUNT): string[] {
  const ok = rows
    .filter((r) => r.cap > 0 && (r.fact.equity ?? 0) > 0 && r.fact.ni != null)
    .map((r) => ({ symbol: r.symbol, pbr: r.cap / r.fact.equity!, roe: r.fact.ni! / (((r.fact.equity ?? 0) + (r.fact.equityPrev ?? r.fact.equity ?? 0)) / 2) }));
  const rank = (key: (x: (typeof ok)[number]) => number) => new Map([...ok].sort((a, b) => key(a) - key(b) || (a.symbol < b.symbol ? -1 : 1)).map((x, i) => [x.symbol, i]));
  const cheap = rank((x) => x.pbr);
  const good = rank((x) => -x.roe);
  const score = (s: string) => cheap.get(s)! + good.get(s)!;
  return ok.map((x) => x.symbol).sort((a, b) => score(a) - score(b) || (a < b ? -1 : 1)).slice(0, count);
}

/** 두더지가 해마다 4월 말에 고르는 목록 (trader-kr-invest 저PBR+고ROE 30종목 연1회). 한국은 DART, 미국은 SEC 재무 */
@Injectable()
export class ValueJob {
  private readonly logger = new Logger(ValueJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly skills: SkillRunnerService,
  ) {}

  /** 아직 없는 4월 말 목록만 만든다. 돌려주는 글은 실행 기록에 붙는다 */
  async ensure(m: Matrix): Promise<string> {
    const have = await readSignals(m.market);
    const due = m.dates.filter((date, d) => date.slice(5, 7) === '04' && Number(date.slice(0, 4)) >= FIRST_YEAR && isMonthEnd(m, d) && !have[date]);
    if (!due.length) return '';
    const p = prepare(m);
    for (const date of due) {
      const picks = await this.pick(p, m.dates.indexOf(date));
      if (picks.length < COUNT) throw new Error(`${date} 가치주가 ${picks.length}개뿐`);
      have[date] = picks;
      this.logger.log(`${m.market} ${date} 가치주 ${picks.length}개`);
    }
    await writeFile(path(m.market), JSON.stringify({ signals: have }));
    return `, 가치주 목록 ${due.length}개 새로 만듦`;
  }

  private async pick(p: Prepared, d: number): Promise<string[]> {
    const year = Number(p.dates[d].slice(0, 4)) - 1;
    const symbols = universe(p, d).map((s) => p.symbols[s]);
    const info = new Map((await this.prisma.symbol.findMany({ where: { market: p.market, symbol: { in: symbols } }, select: { symbol: true, industry: true, sector: true, nameKo: true } })).map((s) => [s.symbol, s]));
    const plain = symbols.filter((s) => {
      const i = info.get(s);
      if (p.market === 'us') return i?.sector != null && !['Finance', 'Real Estate'].includes(i.sector);
      // 금융(64·65·66)과 리츠는 뺀다. 지주회사(64992)는 남긴다
      return !(i?.industry && /^6[456]/.test(i.industry) && !i.industry.startsWith('64992')) && !i?.nameKo?.includes('리츠');
    });
    const facts = p.market === 'kr' ? await this.krFacts(plain, year, p.dates[d]) : await this.usFacts(plain, year);
    const D = p.dates.length;
    const cap = (symbol: string) => {
      const s = p.symbols.indexOf(symbol);
      return (p.caps[s] * p.close[s * D + d]) / p.close[s * D + p.last[s]];
    };
    return rankValue([...facts].map(([symbol, fact]) => ({ symbol, cap: cap(symbol), fact })));
  }

  private async krFacts(symbols: string[], year: number, signal: string): Promise<Map<string, Fact>> {
    const dir = join(repoRoot(), 'reports', 'kr-value', String(year));
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'symbols.txt'), symbols.join('\n'));
    await this.skills.exec('scripts/skills/value_facts.py', ['--symbols', join(dir, 'symbols.txt'), '--year', String(year), '--out', join(dir, 'facts.json')], 1200);
    const doc = JSON.parse(await readFile(join(dir, 'facts.json'), 'utf8')) as { facts: Record<string, { equity: number | null; equity_prev: number | null; ni: number | null; filed: string | null }> };
    // 정정 보고서는 접수일이 뒤로 밀려 있다. 원래 보고서는 3월 말까지 나왔으므로 그해 안에 낸 것이면 쓴다
    return new Map(Object.entries(doc.facts).filter(([, f]) => f.filed != null && f.filed.slice(0, 4) <= signal.slice(0, 4)).map(([s, f]) => [s, { equity: f.equity, equityPrev: f.equity_prev, ni: f.ni }]));
  }

  /** SEC XBRL frames: 요청 한 번에 모든 회사의 그해 숫자 하나 */
  private async usFacts(symbols: string[], year: number): Promise<Map<string, Fact>> {
    const [tickers, equity, prev, ni] = await Promise.all([
      this.sec<Record<string, { cik_str: number; ticker: string }>>('https://www.sec.gov/files/company_tickers.json'),
      this.frame(`StockholdersEquity/USD/CY${year}Q4I`, year),
      this.frame(`StockholdersEquity/USD/CY${year - 1}Q4I`, year - 1),
      this.frame(`NetIncomeLoss/USD/CY${year}`, year),
    ]);
    const cik = new Map(Object.values(tickers).map((t) => [t.ticker, t.cik_str]));
    const out = new Map<string, Fact>();
    for (const s of symbols) {
      const id = cik.get(s);
      if (id == null || !equity.has(id) || !ni.has(id)) continue;
      out.set(s, { equity: equity.get(id)!, equityPrev: prev.get(id) ?? null, ni: ni.get(id)! });
    }
    return out;
  }

  /** 12월 결산 회사만 (규칙이 12월 결산이 아닌 회사를 뺀다) */
  private async frame(tag: string, year: number): Promise<Map<number, number>> {
    const doc = await this.sec<{ data: { cik: number; end: string; val: number }[] }>(`https://data.sec.gov/api/xbrl/frames/us-gaap/${tag}.json`);
    return new Map(doc.data.filter((r) => r.end >= `${year}-12-25` && r.end <= `${year + 1}-01-05`).map((r) => [r.cik, r.val]));
  }

  private async sec<T>(url: string): Promise<T> {
    const agent = process.env.SEC_USER_AGENT;
    if (!agent) throw new Error('SEC_USER_AGENT가 없어요 (.env)');
    const res = await fetch(url, { headers: { 'User-Agent': agent }, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`SEC ${res.status}`);
    return (await res.json()) as T;
  }
}

async function readSignals(market: Market): Promise<Record<string, string[]>> {
  if (!existsSync(path(market))) return {};
  return (JSON.parse(await readFile(path(market), 'utf8')) as { signals: Record<string, string[]> }).signals;
}

export async function loadValuePicks(p: Prepared): Promise<ValuePicks> {
  const at = new Map(p.symbols.map((s, i) => [s, i]));
  return new Map(Object.entries(await readSignals(p.market)).map(([date, list]) => [date, list.flatMap((s) => at.get(s) ?? [])]));
}
