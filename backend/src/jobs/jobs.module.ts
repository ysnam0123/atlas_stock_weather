import { Module } from '@nestjs/common';
import { AiDailyJob } from '../ai/ai-daily.job.js';
import { ClaudeService } from '../claude/claude.service.js';
import { CommentaryJob } from '../claude/commentary.job.js';
import { SkillRunnerService } from '../skills/skill-runner.service.js';
import { BackfillUptrendJob } from './backfill-uptrend.job.js';
import { EarningsCalendarJob } from './earnings-calendar.job.js';
import { KrxDailyJob } from './krx-daily.job.js';
import { MarketDailyJob } from './market-daily.job.js';
import { MarketDailyKrJob } from './market-daily-kr.job.js';
import { PricesService } from './prices.service.js';
import { StockIntelKrJob } from './stock-intel-kr.job.js';
import { StockIntelJob } from './stock-intel.job.js';
import { SymbolsKrJob } from './symbols-kr.job.js';
import { SymbolsWeeklyJob } from './symbols-weekly.job.js';
import { CrewService } from '../crew/crew.service.js';
import { MatrixJob } from '../crew/matrix.job.js';
import { OwlJob } from '../crew/owl.job.js';
import { ValueJob } from '../crew/value.job.js';
import { MarketStoryJob } from '../story/market-story.job.js';

@Module({
  providers: [CrewService, MatrixJob, OwlJob, ValueJob, SkillRunnerService, MarketDailyJob, BackfillUptrendJob, SymbolsWeeklyJob, SymbolsKrJob, PricesService, AiDailyJob, EarningsCalendarJob, ClaudeService, CommentaryJob, StockIntelJob, StockIntelKrJob, KrxDailyJob, MarketDailyKrJob, MarketStoryJob],
  exports: [CrewService, MatrixJob, OwlJob, MarketStoryJob, KrxDailyJob, MarketDailyKrJob, ClaudeService, SkillRunnerService, StockIntelJob, StockIntelKrJob, CommentaryJob, EarningsCalendarJob, MarketDailyJob, BackfillUptrendJob, SymbolsWeeklyJob, SymbolsKrJob, PricesService, AiDailyJob],
})
export class JobsModule {}
