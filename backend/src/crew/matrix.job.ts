import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { adjustKrBars } from '../adapters/krx.adapter.js';
import { adaptYahooChart, type Bar, yahooChartUrl } from '../adapters/yahoo-chart.adapter.js';
import { yahooTicker } from '../adapters/symbols.adapter.js';
import { repoRoot } from '../common/paths.js';
import { isCommonStock } from '../jobs/kr-breadth.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NASDAQ_SCREENER } from '../story/market-story.job.js';
import type { NasdaqRow } from '../story/market-moves.js';
import { SkillRunnerService } from '../skills/skill-runner.service.js';
import { type BarSeries, loadMatrix, saveMatrix, toMatrix, toSeries } from './matrix-store.js';
import { MARKET, type Market } from './roster.js';
import { ValueJob } from './value.job.js';

export const MATRIX = 'matrix';
export const MATRIX_KR = 'matrix_kr';

/** 야후에 동시에 보내는 요청 수 */
const WORKERS = 6;
/** 미국 후보: 지금 하루 거래대금이 이보다 큰 보통주. 규칙의 크기 조건(20일 평균)은 엔진이 날마다 따로 본다 */
const US_MIN_VALUE = 5_000_000;
const PLAIN = /^[A-Z]{1,5}$/;
const NOT_STOCK = /\b(warrant|right|unit|preferred|depositary shares|notes?|debenture|acquisition corp)\b/i;

/**
 * AI 모의 계좌와 섹터 지도가 쓰는 전 종목 일봉 묶음을 만든다 (data/matrix).
 * 한국: kr_daily(KRX 공식, 상장폐지 종목 포함)를 수정 일봉으로. 미국: 야후 5년 일봉, 다음부터는 최근 한 달만 받아 붙인다.
 * 미국 자료에는 지금 상장된 종목만 있어서 지난 성적이 실제보다 조금 좋게 나올 수 있다.
 */
@Injectable()
export class MatrixJob {
  private readonly logger = new Logger(MatrixJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly skills: SkillRunnerService,
    private readonly value: ValueJob,
  ) {}

  async run(market: Market) {
    const run = await this.prisma.run.create({ data: { kind: market === 'kr' ? MATRIX_KR : MATRIX, market } });
    try {
      const { series, note, partial } = market === 'kr' ? await this.kr() : await this.us(run.id);
      const m = toMatrix(market, series, await this.benchmark(market));
      if (!m.dates.length) throw new Error('일봉이 없습니다');
      await saveMatrix(m);
      // 두더지 목록은 4월 말마다 한 번만 바뀐다. 실패해도 다른 AI는 멈추지 않는다 (절대 규칙 4)
      const value = await this.value.ensure(m).catch((err) => `, 가치주 목록 실패: ${String(err).slice(0, 120)}`);
      const message = `${m.symbols.length}종목, ${m.dates[0]} ~ ${m.dates.at(-1)}${note}${value}`;
      await this.prisma.run.update({ where: { id: run.id }, data: { status: partial ? 'partial' : 'success', finishedAt: new Date(), error: message } });
      this.logger.log(`끝 ${market} ${message}`);
      return { runId: run.id, message };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.prisma.run.update({ where: { id: run.id }, data: { status: 'failed', finishedAt: new Date(), error: message } });
      this.logger.error(`실패 ${market}: ${message}`);
      return { runId: run.id, message };
    }
  }

  private async benchmark(market: Market) {
    const symbol = MARKET[market].benchmark;
    const bars = await this.yahoo(market === 'kr' ? `${symbol}.KS` : symbol, '10y');
    if (bars.length < 200) throw new Error(`비교 지수(${symbol}) 일봉을 받지 못했습니다`);
    return new Map(bars.map((b) => [b.date, b.close]));
  }

  /** 한 번에 다 읽으면 메모리가 커서 종목 코드 끝에서 두 번째 자리로 나눠 읽는다 */
  private async kr() {
    const series: BarSeries[] = [];
    for (let part = 0; part < 10; part++) {
      const rows = await this.prisma.$queryRaw<{ symbol: string; name: string; dates: string[]; open: (number | null)[]; high: (number | null)[]; low: (number | null)[]; close: number[]; change: (number | null)[]; volume: number[]; value: (number | null)[]; cap: number | null }[]>`
        select symbol, (array_agg(name order by date desc))[1] as name, array_agg(to_char(date, 'YYYY-MM-DD') order by date) as dates,
          array_agg(open order by date) as open, array_agg(high order by date) as high, array_agg(low order by date) as low,
          array_agg(close order by date) as close, array_agg(change order by date) as change,
          array_agg(volume order by date) as volume, array_agg(value order by date) as value, (array_agg("marketCap" order by date desc))[1] as cap
        from kr_daily where substr(symbol, 5, 1) = ${String(part)} group by symbol`;
      for (const r of rows) {
        if (!isCommonStock(r.symbol, r.name)) continue;
        const adj = adjustKrBars(r.dates.map((date, i) => ({ date, open: r.open[i], high: r.high[i], low: r.low[i], close: r.close[i], change: r.change[i], volume: r.volume[i] })));
        const s: BarSeries = { symbol: r.symbol, name: r.name, dates: [], open: [], high: [], low: [], close: [], value: [], cap: Number(r.cap ?? 0) };
        adj.forEach((b, i) => {
          // 거래정지일은 KRX가 거래량 0과 전날 종가를 준다. 사고팔 수 없던 날이라 비운다
          if (!(r.volume[i] > 0) || !(r.open[i]! > 0)) return;
          s.dates.push(b.date);
          s.open.push(b.open);
          s.high.push(b.high);
          s.low.push(b.low);
          s.close.push(b.close);
          s.value.push(r.value[i] ?? 0);
        });
        if (s.dates.length) series.push(s);
      }
    }
    return { series, note: '', partial: false };
  }

  private async us(runId: string) {
    const old = await loadMatrix('us');
    const have = old ? toSeries(old) : new Map<string, BarSeries>();
    const universe = await this.usUniverse(runId);
    // 빠진 종목(거래가 줄거나 상장폐지)도 지우지 않는다. 앞으로는 살아남은 종목만 보는 착시가 조금씩 준다
    const names = new Map([...[...have.values()].map((s) => [s.symbol, s.name] as const), ...universe]);
    const queue = [...names.keys()];
    const failed: string[] = [];
    let next = 0;
    let full = 0;
    const work = async () => {
      while (next < queue.length) {
        const symbol = queue[next++];
        try {
          const prev = have.get(symbol);
          let bars = await this.yahoo(yahooTicker(symbol, undefined), prev ? '1mo' : '5y');
          if (prev) {
            const known = new Map(prev.dates.map((d, i) => [d, prev.close[i]]));
            const same = bars.filter((b) => known.has(b.date));
            // 분할로 과거 가격이 바뀌었거나 한 달 넘게 비었으면 통째로 다시 받는다
            if (!same.length || same.some((b) => Math.abs(b.close / known.get(b.date)! - 1) > 0.01)) bars = await this.yahoo(symbol, '5y');
            else {
              append(prev, bars.filter((b) => b.date > prev.dates.at(-1)!));
              continue;
            }
          }
          if (!bars.length) throw new Error('일봉 없음');
          const s: BarSeries = { symbol, name: names.get(symbol)!, dates: [], open: [], high: [], low: [], close: [], value: [], cap: 0 };
          append(s, bars);
          have.set(symbol, s);
          full++;
          if (full % 250 === 0) this.logger.log(`  5년치 ${full}종목`);
        } catch {
          failed.push(symbol);
        }
      }
    };
    await Promise.all(Array.from({ length: WORKERS }, work));
    if (failed.length > queue.length / 2) throw new Error(`야후 일봉 ${failed.length}/${queue.length}종목 실패`);
    const caps = await this.usCaps();
    for (const s of have.values()) s.cap = caps.get(s.symbol) ?? s.cap;
    return { series: [...have.values()], note: `, 새로 받은 ${full}종목${failed.length ? `, 실패 ${failed.length}종목` : ''}`, partial: failed.length > queue.length * 0.05 };
  }

  /** 미국 시가총액 (나스닥 스크리너, 키 불필요). 못 받으면 지난번 값을 그대로 쓴다 */
  private async usCaps(): Promise<Map<string, number>> {
    try {
      const res = await fetch(NASDAQ_SCREENER, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }, signal: AbortSignal.timeout(60_000) });
      const rows = ((await res.json()) as { data?: { rows?: NasdaqRow[] } }).data?.rows ?? [];
      return new Map(rows.filter((r) => Number(r.marketCap) > 0).map((r) => [r.symbol.trim(), Number(r.marketCap)]));
    } catch (err) {
      this.logger.warn(`시가총액을 받지 못함: ${String(err)}`);
      return new Map();
    }
  }

  /** 지금 상장된 미국 보통주 중 거래가 있는 종목 (us_closes.py: 야후 spark, 키 불필요) */
  private async usUniverse(runId: string): Promise<Map<string, string>> {
    const rows = await this.prisma.symbol.findMany({ where: { market: 'us', type: 'stock' }, select: { symbol: true, nameEn: true, nameKo: true } });
    const names = new Map(rows.filter((s) => PLAIN.test(s.symbol) && !NOT_STOCK.test(s.nameEn)).map((s) => [s.symbol, s.nameKo ?? s.nameEn]));
    const work = join(repoRoot(), 'reports', runId, 'matrix-us');
    await mkdir(work, { recursive: true });
    await writeFile(join(work, 'universe.txt'), [...names].map(([s, n]) => `${s}|${n}`).join('\n') + '\n');
    await this.skills.exec('scripts/skills/us_closes.py', ['--universe', join(work, 'universe.txt'), '--out', join(work, 'closes.json'), '--min-price', '2', '--min-volume', '50000'], 900);
    const doc = JSON.parse(await readFile(join(work, 'closes.json'), 'utf8')) as { symbols: Record<string, { price: number; volume: number }> };
    return new Map(Object.entries(doc.symbols).filter(([, v]) => v.price * v.volume >= US_MIN_VALUE).map(([s]) => [s, names.get(s) ?? s]));
  }

  private async yahoo(ticker: string, range: string): Promise<Bar[]> {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(yahooChartUrl(ticker, range), { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20_000) });
      if (res.ok) return adaptYahooChart(await res.json());
      if (res.status !== 429 || attempt >= 3) throw new Error(`HTTP ${res.status}`);
      await new Promise((r) => setTimeout(r, 5_000 * (attempt + 1)));
    }
  }
}

function append(s: BarSeries, bars: Bar[]) {
  for (const b of bars) {
    s.dates.push(b.date);
    s.open.push(b.open);
    s.high.push(b.high);
    s.low.push(b.low);
    s.close.push(b.close);
    s.value.push(b.close * b.volume);
  }
}
