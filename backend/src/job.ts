import './common/env.js';
import { Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AI_DAILY, AI_DAILY_KR, AiDailyJob } from './ai/ai-daily.job.js';
import { BACKFILL_UPTREND, BackfillUptrendJob } from './jobs/backfill-uptrend.job.js';
import { COMMENTARY_DAILY, CommentaryJob } from './claude/commentary.job.js';
import { EARNINGS_CALENDAR, EarningsCalendarJob } from './jobs/earnings-calendar.job.js';
import { JobsModule } from './jobs/jobs.module.js';
import { KRX_DAILY, KRX_HISTORY, KrxDailyJob } from './jobs/krx-daily.job.js';
import { MARKET_DAILY, MarketDailyJob } from './jobs/market-daily.job.js';
import { MARKET_DAILY_KR, MarketDailyKrJob } from './jobs/market-daily-kr.job.js';
import { PRICES_DAILY, PRICES_DAILY_KR, PricesService } from './jobs/prices.service.js';
import { STOCK_INTEL_KR, StockIntelKrJob } from './jobs/stock-intel-kr.job.js';
import { STOCK_INTEL, StockIntelJob } from './jobs/stock-intel.job.js';
import { SYMBOLS_KR, SymbolsKrJob } from './jobs/symbols-kr.job.js';
import { SYMBOLS_WEEKLY, SymbolsWeeklyJob } from './jobs/symbols-weekly.job.js';
import { MATRIX, MATRIX_KR, MatrixJob } from './crew/matrix.job.js';
import { OWL, OWL_KR, OwlJob } from './crew/owl.job.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { MARKET_STORY, MARKET_STORY_KR, MarketStoryJob } from './story/market-story.job.js';

// 작업 하나를 지금 바로 실행하고 끝낸다: pnpm --filter backend job market_daily
@Module({ imports: [PrismaModule, JobsModule] })
class JobCliModule {}

const kind = process.argv[2];
const app = await NestFactory.createApplicationContext(JobCliModule, { logger: ['log', 'warn', 'error'] });

const jobs: Record<string, () => Promise<unknown>> = {
  [MARKET_DAILY]: () => app.get(MarketDailyJob).run(),
  [BACKFILL_UPTREND]: () => app.get(BackfillUptrendJob).run(),
  [SYMBOLS_WEEKLY]: () => app.get(SymbolsWeeklyJob).run(),
  [SYMBOLS_KR]: () => app.get(SymbolsKrJob).run(),
  [PRICES_DAILY]: () => app.get(PricesService).runDaily(),
  [PRICES_DAILY_KR]: () => app.get(PricesService).runDaily('kr'),
  [MARKET_DAILY_KR]: () => app.get(MarketDailyKrJob).run(),
  [KRX_DAILY]: () => app.get(KrxDailyJob).run(),
  [KRX_HISTORY]: () => app.get(KrxDailyJob).runHistory(),
  [AI_DAILY]: () => app.get(AiDailyJob).run(),
  [AI_DAILY_KR]: () => app.get(AiDailyJob).run('kr'),
  [EARNINGS_CALENDAR]: () => app.get(EarningsCalendarJob).run(),
  [COMMENTARY_DAILY]: () => app.get(CommentaryJob).run(),
  [MARKET_STORY]: () => app.get(MarketStoryJob).run('us'),
  [MARKET_STORY_KR]: () => app.get(MarketStoryJob).run('kr'),
  [MATRIX]: () => app.get(MatrixJob).run('us'),
  [MATRIX_KR]: () => app.get(MatrixJob).run('kr'),
  [OWL]: () => app.get(OwlJob).run('us'),
  [OWL_KR]: () => app.get(OwlJob).run('kr'),
  [STOCK_INTEL]: () => app.get(StockIntelJob).run(),
  [STOCK_INTEL_KR]: () => app.get(StockIntelKrJob).run(),
};

try {
  const job = kind ? jobs[kind] : undefined;
  if (job) {
    Logger.log(JSON.stringify(await job()), 'job');
  } else {
    Logger.error(`알 수 없는 작업: ${kind ?? '(없음)'}. 가능한 값: ${Object.keys(jobs).join(', ')}`, 'job');
    process.exitCode = 1;
  }
} finally {
  await app.close();
}
