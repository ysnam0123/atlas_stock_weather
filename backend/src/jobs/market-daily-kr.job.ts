import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { KR_UNIVERSE, KR_WEATHER_RULE, krBreadth, krWeather, type KrSeries } from './kr-breadth.js';

export const MARKET_DAILY_KR = 'market_daily_kr';

/** kr_daily를 이만큼 거슬러 읽는다 (krx_daily가 받는 범위와 같다). 날씨는 200일선이 셀 수 있는 날부터 나온다 */
const LOOKBACK_DAYS = 760;

const day = (d: string) => new Date(`${d}T00:00:00Z`);

/**
 * 한국 시장 날씨: kr_daily 전 종목으로 상승추세 비율·시장 폭을 계산해 market_snapshots(market=kr)에 쓴다.
 * 1년 위치·가운데값은 앞뒤 날에 따라 바뀌므로 계산되는 날 전부를 매번 다시 쓴다 (같은 날은 덮어써서 중복 없음).
 * 계산은 kr-breadth.ts 순수 함수. 사람이 읽을 문장은 화면이 숫자로 만든다.
 */
@Injectable()
export class MarketDailyKrJob {
  private readonly logger = new Logger(MarketDailyKrJob.name);

  constructor(private readonly prisma: PrismaService) {}

  async run() {
    const run = await this.prisma.run.create({ data: { kind: MARKET_DAILY_KR, market: 'kr' } });
    const started = Date.now();
    try {
      const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000);
      // 종목마다 날짜순 배열 하나씩 (행 100만 개를 객체로 받지 않으려고 DB에서 묶는다)
      const series = await this.prisma.$queryRaw<KrSeries[]>`
        select symbol, max(name) as name,
          array_agg(to_char(date, 'YYYY-MM-DD') order by date) as dates,
          array_agg(open order by date) as open, array_agg(high order by date) as high,
          array_agg(low order by date) as low, array_agg(close order by date) as close,
          array_agg(change order by date) as change, array_agg(volume order by date) as volume,
          array_agg(value order by date) as value, array_agg("marketCap" order by date) as "marketCap"
        from kr_daily where date >= ${since}
        group by symbol`;
      const days = krWeather(krBreadth(series));
      if (!days.length) throw new Error('계산할 수 있는 날이 없습니다 (kr_daily가 200거래일보다 짧음). krx_daily를 먼저 돌리세요');

      await this.prisma.$transaction(
        days.map((d) => {
          const fields = {
            runId: run.id,
            uptrendRatio: d.ratio,
            uptrendPercentile: d.percentile,
            uptrendMedian: d.median,
            uptrendSlope: d.slope,
            universe: d.universe,
            advancers: d.advancers,
            decliners: d.decliners,
            condition: d.condition,
          };
          return this.prisma.marketSnapshot.upsert({
            where: { market_tradeDate: { market: 'kr', tradeDate: day(d.date) } },
            create: { market: 'kr', tradeDate: day(d.date), ...fields },
            update: fields,
          });
        }),
      );

      const latest = days[days.length - 1];
      const summary = { rule: { universe: KR_UNIVERSE, weather: KR_WEATHER_RULE }, symbols: series.length, days: days.length, from: days[0].date, latest };
      await this.prisma.skillOutput.create({
        data: { runId: run.id, skillId: 'kr-breadth', status: 'success', rawJson: JSON.parse(JSON.stringify(summary)) as object, durationMs: Date.now() - started },
      });
      await this.prisma.run.update({ where: { id: run.id }, data: { status: 'success', finishedAt: new Date() } });
      this.logger.log(`끝 ${run.id}: ${days.length}일, 최근 ${latest.date} ${latest.condition ?? '판정 없음'} 비율 ${(latest.ratio * 100).toFixed(1)}%`);
      return { runId: run.id, status: 'success', days: days.length, latest };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.prisma.skillOutput.create({
        data: { runId: run.id, skillId: 'kr-breadth', status: 'failed', error: message, durationMs: Date.now() - started },
      });
      await this.prisma.run.update({ where: { id: run.id }, data: { status: 'failed', finishedAt: new Date(), error: message } });
      this.logger.error(`실패 ${run.id}: ${message}`);
      return { runId: run.id, status: 'failed', error: message };
    }
  }
}
