import { Injectable, Logger } from '@nestjs/common';
import { adjustKrBars } from '../adapters/krx.adapter.js';
import { yahooTicker } from '../adapters/symbols.adapter.js';
import { adaptYahooChart, type Bar, yahooChartUrl } from '../adapters/yahoo-chart.adapter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SECTOR_ETF_SYMBOLS } from '../sectors/sectors.service.js';

export const PRICES_DAILY = 'prices_daily';
/** 한국 보유·관심 종목 일봉. 한국장 마감(15:30) 뒤에 따로 돈다 */
export const PRICES_DAILY_KR = 'prices_daily_kr';

/** 야후에 한꺼번에 몰아 요청하지 않도록 종목 사이에 둔다 */
const GAP_MS = 400;

/** price_bars에 두는 한국 일봉 길이. kr_daily에는 훈련장용 5년치가 있지만 스킬 입력은 2년으로 고정한다 */
const KR_BARS_DAYS = 760;

const day = (d: string) => new Date(`${d}T00:00:00Z`);

/**
 * 보유·관심 종목과 섹터 ETF의 2년치 일봉을 price_bars에 넣는다.
 * 미국은 야후. 한국 주식은 KRX 공식 일별매매정보(kr_daily, krx_daily 작업이 받는다)를 수정 일봉으로 바꿔 쓴다 (Phase 9 B1).
 * KRX 자료는 다음 날 08:00에 올라오므로, 장 마감 뒤 저녁에는 그 사이 하루를 야후(.KS/.KQ, KRX 정규장 종가)로 채운다.
 * 토스 일봉은 NXT 20:00 가격이라 쓰지 않는다 (절대 규칙 6). 한국 ETF는 KRX 주식 자료에 없어서 야후만 쓴다.
 * 실패한 종목은 건너뛰고 나머지를 계속한다 (절대 규칙 4).
 */
@Injectable()
export class PricesService {
  private readonly logger = new Logger(PricesService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** 그 시장의 보유·관심 종목 전부. 미국은 시장 날씨와 같은 시각, 한국은 한국장 마감 뒤에 워커가 부른다 */
  async runDaily(market: 'us' | 'kr' = 'us') {
    const run = await this.prisma.run.create({ data: { kind: market === 'kr' ? PRICES_DAILY_KR : PRICES_DAILY, market } });
    const where = { info: { market } };
    const [holdings, watch] = await Promise.all([
      this.prisma.holding.findMany({ where, select: { symbol: true } }),
      this.prisma.watchItem.findMany({ where, select: { symbol: true } }),
    ]);
    // 미국은 섹터 지도용 섹터 ETF 11개 + SPY도 같이 받는다
    const tracked = [...holdings, ...watch].map((s) => s.symbol);
    const symbols = [...new Set(market === 'us' ? tracked.concat(SECTOR_ETF_SYMBOLS) : tracked)];
    const result = market === 'kr' ? await this.refreshKr(symbols) : await this.refreshYahoo(symbols);
    const status = result.failed.length === 0 ? 'success' : result.ok.length ? 'partial' : 'failed';
    await this.prisma.run.update({
      where: { id: run.id },
      data: {
        status: symbols.length === 0 ? 'success' : status,
        finishedAt: new Date(),
        error: result.failed.length ? `실패: ${result.failed.join(', ')}` : null,
      },
    });
    return { runId: run.id, ...result };
  }

  /** 종목마다 시장에 맞는 출처로 받는다 (미국 야후, 한국 KRX). 종목 상세·보유 등록처럼 종목을 섞어 부르는 곳이 쓴다 */
  async refresh(symbols: string[]) {
    const kr = new Set(
      (await this.prisma.symbol.findMany({ where: { symbol: { in: symbols }, market: 'kr' }, select: { symbol: true } })).map((s) => s.symbol),
    );
    const us = await this.refreshYahoo(symbols.filter((s) => !kr.has(s)));
    if (!kr.size) return us;
    const k = await this.refreshKr([...kr]);
    return { ok: us.ok.concat(k.ok), failed: us.failed.concat(k.failed) };
  }

  private async refreshYahoo(symbols: string[]) {
    const ok: string[] = [];
    const failed: string[] = [];
    const exchange = await this.exchanges(symbols);
    for (const [i, symbol] of symbols.entries()) {
      if (i) await new Promise((r) => setTimeout(r, GAP_MS));
      try {
        const bars = await this.yahoo(symbol, exchange.get(symbol));
        if (!bars.length) throw new Error('일봉 없음');
        // 받은 기간은 통째로 바꾼다 (배당·분할로 과거 값이 조정될 수 있다)
        await this.prisma.$transaction([
          this.prisma.priceBar.deleteMany({ where: { symbol, date: { gte: day(bars[0].date) } } }),
          this.prisma.priceBar.createMany({ data: bars.map((b) => ({ symbol, ...b, date: day(b.date) })) }),
        ]);
        ok.push(symbol);
      } catch (err) {
        failed.push(symbol);
        this.logger.warn(`${symbol} 일봉 실패: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return { ok, failed };
  }

  /**
   * 한국 종목: KRX에 있는 주식은 kr_daily 전체를 수정 일봉으로 바꿔 통째로 다시 쓴다 (분할이 있으면 과거가 다 바뀐다).
   * 그 뒤에 KRX에 아직 없는 날만 야후로 덧붙인다. 야후가 실패해도 KRX 일봉은 그대로 둔다.
   * recentFromYahoo=false: 아침 작업(AI 계좌)처럼 덧붙일 봉이 없을 때 야후를 부르지 않는다. ETF는 그래도 야후뿐이다.
   */
  async refreshKr(symbols: string[], recentFromYahoo = true) {
    const ok: string[] = [];
    const failed: string[] = [];
    const yahooOnly: string[] = [];
    const exchange = await this.exchanges(symbols);
    for (const symbol of symbols) {
      try {
        const raw = await this.prisma.krDaily.findMany({
          where: { symbol, date: { gte: new Date(Date.now() - KR_BARS_DAYS * 86_400_000) } },
          orderBy: { date: 'asc' },
          select: { date: true, open: true, high: true, low: true, close: true, change: true, volume: true },
        });
        if (!raw.length) {
          yahooOnly.push(symbol);
          continue;
        }
        const bars = adjustKrBars(raw.map((r) => ({ ...r, date: r.date.toISOString().slice(0, 10) })));
        const last = bars[bars.length - 1].date;
        const recent = !recentFromYahoo
          ? []
          : await this.yahoo(symbol, exchange.get(symbol), '5d').catch((err: unknown) => {
              this.logger.warn(`${symbol} 야후 최근 봉 실패 (KRX 일봉만 씀): ${err instanceof Error ? err.message : String(err)}`);
              return [];
            });
        const all = bars.concat(recent.filter((b) => b.date > last));
        await this.prisma.$transaction([
          this.prisma.priceBar.deleteMany({ where: { symbol } }),
          this.prisma.priceBar.createMany({ data: all.map((b) => ({ symbol, ...b, date: day(b.date) })) }),
        ]);
        ok.push(symbol);
      } catch (err) {
        failed.push(symbol);
        this.logger.warn(`${symbol} KRX 일봉 실패: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    const etf = await this.refreshYahoo(yahooOnly);
    return { ok: ok.concat(etf.ok), failed: failed.concat(etf.failed) };
  }

  /** 한국 종목은 야후 티커에 거래소 꼬리표가 필요하다 */
  private async exchanges(symbols: string[]) {
    const rows = await this.prisma.symbol.findMany({ where: { symbol: { in: symbols } }, select: { symbol: true, exchange: true } });
    return new Map(rows.map((s) => [s.symbol, s.exchange]));
  }

  private async yahoo(symbol: string, exchange: string | undefined, range?: string): Promise<Bar[]> {
    const res = await fetch(yahooChartUrl(yahooTicker(symbol, exchange), range), {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return adaptYahooChart(await res.json());
  }
}
