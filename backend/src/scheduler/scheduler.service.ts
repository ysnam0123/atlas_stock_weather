import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, Interval } from '@nestjs/schedule';
import { BACKFILL_UPTREND, BackfillUptrendJob } from '../jobs/backfill-uptrend.job.js';
import { MARKET_DAILY, MarketDailyJob } from '../jobs/market-daily.job.js';
import { MARKET_DAILY_KR, MarketDailyKrJob } from '../jobs/market-daily-kr.job.js';
import { EARNINGS_CALENDAR, EarningsCalendarJob } from '../jobs/earnings-calendar.job.js';
import { KRX_DAILY, KrxDailyJob } from '../jobs/krx-daily.job.js';
import { PRICES_DAILY, PRICES_DAILY_KR, PricesService } from '../jobs/prices.service.js';
import { STOCK_INTEL_KR, StockIntelKrJob } from '../jobs/stock-intel-kr.job.js';
import { STOCK_INTEL, StockIntelJob } from '../jobs/stock-intel.job.js';
import { SYMBOLS_KR, SymbolsKrJob } from '../jobs/symbols-kr.job.js';
import { SYMBOLS_WEEKLY, SymbolsWeeklyJob } from '../jobs/symbols-weekly.job.js';
import { MATRIX, MATRIX_KR, MatrixJob } from '../crew/matrix.job.js';
import { OWL, OWL_KR, OwlJob } from '../crew/owl.job.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MARKET_STORY, MARKET_STORY_KR, MarketStoryJob } from '../story/market-story.job.js';
import { latestDueSlot, shouldRun, type Slot } from './slots.js';
import { isUsTradingDay, usSessionBefore } from './us-market-calendar.js';

/**
 * TraderMonty CSV는 한국 시간 11~13시에 전날 미국장 데이터로 갱신된다 (2026-11 확인).
 * 그래서 13:30에 받고, 늦게 올라오는 날을 위해 18:00에 한 번 더 받는다.
 * 같은 거래일은 덮어쓰므로 두 번 돌아도 중복되지 않는다.
 */
export const MARKET_DAILY_SLOT: Slot = {
  days: [2, 3, 4, 5, 6],
  times: ['13:30', '18:00'],
  // 어젯밤 미국장이 휴장이면 새 데이터가 없다 (추수감사절 등)
  skip: (kstDate) => !isUsTradingDay(usSessionBefore(kstDate)),
};

/** 워커가 꺼져 있던 날의 상승추세·섹터 값을 주 1회 메운다 (시장 점수는 못 메운다) */
const BACKFILL_UPTREND_SLOT: Slot = { days: [0], times: ['10:00'] };

/** 종목 목록(Nasdaq Trader + 한투 마스터 한글명)은 주 1회면 충분하다 */
const SYMBOLS_WEEKLY_SLOT: Slot = { days: [0], times: ['09:00'] };

/**
 * KRX 공식 일봉(전 종목): 전 거래일 자료가 08:00에 올라온다. 화~토 08:40, 늦게 올라오는 날을 위해 12:00에 한 번 더.
 * 받을 날이 없으면 한국 보유·관심 일봉만 다시 만든다 (저녁에 덧붙인 야후 봉을 KRX 값으로 바꾸기)
 */
export const KRX_DAILY_SLOT: Slot = { days: [2, 3, 4, 5, 6], times: ['08:40', '12:00'] };

/**
 * 한국 보유·관심 종목 일봉: 한국장 15:30 마감 뒤 월~금 16:30. KRX 자료가 오기 전까지 그날 봉만 야후로 채운다.
 * 휴장일에 돌아도 같은 봉을 다시 받을 뿐이다.
 * 한국 종목 목록(토스)은 주 1회
 */
const PRICES_DAILY_KR_SLOT: Slot = { days: [1, 2, 3, 4, 5], times: ['16:30'] };
const SYMBOLS_KR_SLOT: Slot = { days: [0], times: ['09:10'] };

/** 한국 종목 소식(DART): 공시는 장중에도 나오지만 대부분 18시 전에 들어온다. 평일 18:30에 하루치를 받는다 */
const STOCK_INTEL_KR_SLOT: Slot = { days: [1, 2, 3, 4, 5], times: ['18:30'] };

/**
 * 맥은 뚜껑을 닫고 자는 동안에도 15분마다 2~20초씩 깬다(DarkWake). 그때 작업을 시작하면 반드시 실패한다.
 * 심장 박동이 끊겼다 이어지면 "방금 깼다"로 보고, 이만큼 계속 깨어 있을 때만 밀린 작업을 시작한다.
 */
const HEARTBEAT_MS = 10_000;
const AWAKE_FOR_MS = 45_000;

@Injectable()
export class SchedulerService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SchedulerService.name);
  private ticking = false;
  private lastBeat = Date.now();
  /** 잠에서 깬 시각. 충분히 깨어 있는 게 확인되면 null */
  private wokeAt: number | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly marketDaily: MarketDailyJob,
    private readonly backfillUptrend: BackfillUptrendJob,
    private readonly symbolsWeekly: SymbolsWeeklyJob,
    private readonly symbolsKr: SymbolsKrJob,
    private readonly prices: PricesService,
    private readonly earnings: EarningsCalendarJob,
    private readonly stockIntel: StockIntelJob,
    private readonly stockIntelKr: StockIntelKrJob,
    private readonly krxDaily: KrxDailyJob,
    private readonly marketDailyKr: MarketDailyKrJob,
    private readonly marketStory: MarketStoryJob,
    private readonly matrix: MatrixJob,
    private readonly owl: OwlJob,
  ) {}

  async onApplicationBootstrap() {
    // 워커가 실행 도중 죽었으면 running으로 남는다. 그대로 두면 그 시각은 영영 보충되지 않는다.
    const { count } = await this.prisma.run.updateMany({
      where: { status: 'running' },
      data: { status: 'failed', finishedAt: new Date(), error: '워커 재시작으로 중단됨' },
    });
    if (count) this.logger.warn(`중단된 실행 ${count}건을 failed로 정리`);

    // 워커를 켜자마자 놓친 실행을 보충한다
    void this.tick();
  }

  /** 잠들었다 깬 걸 알아채고, 진짜로 켜진 거면 10분을 기다리지 않고 바로 밀린 작업을 돌린다 */
  @Interval(HEARTBEAT_MS)
  heartbeat() {
    const now = Date.now();
    if (now - this.lastBeat > HEARTBEAT_MS * 3) this.wokeAt = now;
    this.lastBeat = now;
    if (this.wokeAt === null || now - this.wokeAt < AWAKE_FOR_MS) return;
    this.wokeAt = null;
    this.logger.log('맥이 깨어남. 밀린 작업을 확인');
    void this.tick();
  }

  /** 정각 크론 대신 10분마다 "밀린 게 있나"를 본다. 맥이 잠들었다 깨어나도 따라잡는다. */
  @Cron('*/10 * * * *', { timeZone: 'Asia/Seoul' })
  async tick() {
    // 심장 박동보다 크론이 먼저 불릴 수 있어서, 박동이 끊긴 상태인지도 같이 본다
    if (this.ticking || this.wokeAt !== null || Date.now() - this.lastBeat > HEARTBEAT_MS * 3) return;
    this.ticking = true;
    try {
      await this.ensure(MARKET_DAILY, MARKET_DAILY_SLOT, () => this.marketDaily.run());
      // 보유·관심 종목 일봉: 시장 날씨와 같은 시각. 실패해도 시장 날씨와 따로 다시 시도한다
      await this.ensure(PRICES_DAILY, MARKET_DAILY_SLOT, () => this.prices.runDaily());
      await this.ensure(KRX_DAILY, KRX_DAILY_SLOT, () => this.krxDaily.run());
      // 한국 날씨: KRX 일봉 다음. krx_daily가 일부 실패해도 받은 날까지로 계산한다
      await this.ensure(MARKET_DAILY_KR, KRX_DAILY_SLOT, () => this.marketDailyKr.run());
      // 전 종목 일봉 묶음: KRX 일봉 다음. AI 모의 계좌와 섹터 지도가 전부 여기서 나온다
      await this.ensure(MATRIX_KR, KRX_DAILY_SLOT, () => this.matrix.run('kr'));
      // 어제 한국 시장에서 있었던 일: KRX 일봉 다음 (업종 등락 + Claude가 이유 검색)
      await this.ensure(MARKET_STORY_KR, KRX_DAILY_SLOT, () => this.marketStory.run('kr'));
      // 부엉이: 일봉 묶음과 시장 소식이 나온 뒤 Claude가 하루 한 번 고른다
      await this.ensure(OWL_KR, KRX_DAILY_SLOT, () => this.owl.run('kr'));
      await this.ensure(PRICES_DAILY_KR, PRICES_DAILY_KR_SLOT, () => this.prices.runDaily('kr'));
      // 실적 일정: FMP 요청 1회
      await this.ensure(EARNINGS_CALENDAR, MARKET_DAILY_SLOT, () => this.earnings.run());
      // 미국 일봉 묶음: 최근 한 달 봉만 받아 붙인다. 2,700종목이라 몇 분 걸린다
      await this.ensure(MATRIX, MARKET_DAILY_SLOT, () => this.matrix.run('us'));
      // 어젯밤 미국 시장에서 있었던 일: 일봉(SPY) 다음. 장 날짜마다 한 번
      await this.ensure(MARKET_STORY, MARKET_DAILY_SLOT, () => this.marketStory.run('us'));
      await this.ensure(OWL, MARKET_DAILY_SLOT, () => this.owl.run('us'));
      // 내 종목 소식: 뉴스·공시, 분기 실적, 의원 거래 신고
      await this.ensure(STOCK_INTEL, MARKET_DAILY_SLOT, () => this.stockIntel.run());
      await this.ensure(STOCK_INTEL_KR, STOCK_INTEL_KR_SLOT, () => this.stockIntelKr.run());
      await this.ensure(BACKFILL_UPTREND, BACKFILL_UPTREND_SLOT, () => this.backfillUptrend.run());
      await this.ensure(SYMBOLS_WEEKLY, SYMBOLS_WEEKLY_SLOT, () => this.symbolsWeekly.run());
      await this.ensure(SYMBOLS_KR, SYMBOLS_KR_SLOT, () => this.symbolsKr.run());
    } catch (err) {
      this.logger.error(err instanceof Error ? err.stack : String(err));
    } finally {
      this.ticking = false;
    }
  }

  private async ensure(kind: string, slot: Slot, job: () => Promise<unknown>) {
    const due = latestDueSlot(slot);
    if (!due) return;

    const since = await this.prisma.run.findMany({
      where: { kind, startedAt: { gte: due } },
      select: { status: true, startedAt: true },
    });
    if (!shouldRun(since)) return;

    this.logger.log(`${kind}: ${due.toISOString()} 실행분이 없어 지금 실행`);
    await job();
  }
}
