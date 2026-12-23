import { Injectable, Logger } from '@nestjs/common';
import { adaptKrxDaily, KRX_BOARDS, krxUrl, type KrDailyRow } from '../adapters/krx.adapter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { krxPendingDays } from './krx-days.js';
import { PricesService } from './prices.service.js';

export const KRX_DAILY = 'krx_daily';

/**
 * 달력 기준 약 2년(거래일 약 490일). 한국 날씨 1년치를 그리려면 그 앞에 200일선을 셀 거래일이 더 필요하다.
 * 처음 한 번은 약 1,000번 부르고(하루 한도 10,000), 그 뒤로는 하루에 2번씩만 부른다.
 */
const BACKFILL_DAYS = 760;
/** 훈련장(lab)용 과거: 2022년 하락장과 그 앞 200일선 준비 기간까지 약 5년. 처음 한 번만 받는다 (약 1,600번 호출) */
export const KRX_HISTORY = 'krx_history';
const HISTORY_DAYS = 1_900;
/** KRX 응답이 한 번에 2~3초 걸려서 여러 날을 동시에 받는다 (krxdata.py WORKERS와 같다) */
const WORKERS = 6;

const day = (d: string) => new Date(`${d}T00:00:00Z`);

/**
 * KRX 유가증권·코스닥 일별매매정보 → kr_daily (전 종목, 원래 가격 그대로).
 * 아직 받지 않은 날만 부르고(휴장일도 기록해 두고 다시 부르지 않는다), 끝나면 한국 보유·관심 종목 일봉을 다시 만든다.
 * 원본은 kr_daily 자체가 거의 그대로라, skill_outputs에는 요약만 남긴다 (backfill_uptrend와 같은 방식).
 * 하루가 실패해도 나머지 날은 계속 받는다 (절대 규칙 4). 실패한 날은 다음 실행에서 다시 받는다.
 */
@Injectable()
export class KrxDailyJob {
  private readonly logger = new Logger(KrxDailyJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly prices: PricesService,
  ) {}

  /** 훈련장이 쓸 5년치를 채운다. 이미 받은 날은 건너뛴다 */
  runHistory() {
    return this.run(HISTORY_DAYS);
  }

  async run(backfillDays = BACKFILL_DAYS) {
    const run = await this.prisma.run.create({ data: { kind: KRX_DAILY, market: 'kr' } });
    const started = Date.now();
    const key = process.env.KRX_API_KEY?.trim();
    if (!key) return this.finish(run.id, started, 'failed', 'KRX_API_KEY가 .env에 없습니다', null);

    const since = new Date(Date.now() - backfillDays * 86_400_000);
    const known = await this.prisma.krxDay.findMany({ where: { date: { gte: since } }, select: { date: true } });
    const pending = krxPendingDays(new Date(), new Set(known.map((k) => k.date.toISOString().slice(0, 10))), backfillDays);
    this.logger.log(`받을 날 ${pending.length}일 (${pending[0] ?? '-'} ~ ${pending[pending.length - 1] ?? '-'})`);

    const fetched: string[] = [];
    const holidays: string[] = [];
    const failed: { date: string; error: string }[] = [];
    let rows = 0;
    let next = 0;
    const worker = async () => {
      while (next < pending.length) {
        const date = pending[next++];
        try {
          const data = await this.fetchDay(date, key);
          await this.prisma.$transaction([
            this.insertRows(data),
            this.prisma.krxDay.upsert({
              where: { date: day(date) },
              create: { date: day(date), rows: data.length },
              update: { rows: data.length, fetchedAt: new Date() },
            }),
          ]);
          (data.length ? fetched : holidays).push(date);
          rows += data.length;
          const done = fetched.length + holidays.length;
          if (done % 25 === 0) this.logger.log(`  ${done} / ${pending.length}일 받음`);
        } catch (err) {
          failed.push({ date, error: err instanceof Error ? err.message : String(err) });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(WORKERS, pending.length) }, worker));

    // 새 날이 없어도 저녁에 덧붙인 야후 봉을 KRX 공식 값으로 바꿔야 하므로 일봉은 매번 다시 만든다
    const tracked = await this.trackedSymbols();
    const bars = tracked.length ? await this.prices.refreshKr(tracked) : { ok: [], failed: [] };

    const summary = {
      endpoint: KRX_BOARDS.map((b) => krxUrl(b.endpoint, 'YYYYMMDD')),
      pendingDays: pending.length,
      fetchedDays: fetched.length,
      holidays: holidays.sort(),
      rows,
      failed: failed.sort((a, b) => a.date.localeCompare(b.date)),
      priceBars: bars,
    };
    const status = failed.length === 0 && bars.failed.length === 0 ? 'success' : fetched.length || holidays.length || bars.ok.length ? 'partial' : 'failed';
    const error = failed.length ? `${failed.length}일 실패: ${failed[0].error}` : bars.failed.length ? `일봉 실패: ${bars.failed.join(', ')}` : null;
    return this.finish(run.id, started, status, error, summary);
  }

  /** 그날 두 시장 전 종목. 휴장일이면 빈 배열 */
  private async fetchDay(date: string, key: string): Promise<KrDailyRow[]> {
    const out: KrDailyRow[] = [];
    for (const b of KRX_BOARDS) {
      const res = await fetch(krxUrl(b.endpoint, date), {
        headers: { AUTH_KEY: key, Accept: 'application/json' },
        signal: AbortSignal.timeout(60_000),
      });
      if (res.status === 401 || res.status === 403) {
        throw new Error(`KRX가 키를 받지 않았습니다 (HTTP ${res.status}). '${b.service}' 이용신청 승인을 확인하세요`);
      }
      if (!res.ok) throw new Error(`KRX ${b.endpoint} HTTP ${res.status}`);
      out.push(...adaptKrxDaily(await res.json(), date, b.board));
    }
    return out;
  }

  /**
   * 하루치(약 2,800줄)를 한 문장으로 넣는다. createMany는 줄 수마다 다른 쿼리가 돼서 수백 일을 넣으면
   * Prisma 쿼리 계획이 쌓여 메모리가 바닥난다 (2026-12-02 100일째에 2GB). 배열 13개로 모양을 고정한다.
   */
  private insertRows(rows: KrDailyRow[]) {
    const col = <K extends keyof KrDailyRow>(k: K) => rows.map((r) => r[k]);
    return this.prisma.$executeRaw`
      insert into kr_daily (date, symbol, name, board, open, high, low, close, change, volume, value, "marketCap", shares)
      select * from unnest(
        ${col('date')}::date[], ${col('symbol')}::text[], ${col('name')}::text[], ${col('board')}::text[],
        ${col('open')}::float8[], ${col('high')}::float8[], ${col('low')}::float8[], ${col('close')}::float8[],
        ${col('change')}::float8[], ${col('volume')}::float8[], ${col('value')}::float8[], ${col('marketCap')}::float8[],
        ${col('shares')}::float8[])
      on conflict do nothing`;
  }

  private async trackedSymbols() {
    const where = { info: { market: 'kr' as const } };
    const [h, w] = await Promise.all([
      this.prisma.holding.findMany({ where, select: { symbol: true } }),
      this.prisma.watchItem.findMany({ where, select: { symbol: true } }),
    ]);
    return [...new Set([...h, ...w].map((s) => s.symbol))];
  }

  private async finish(runId: string, started: number, status: 'success' | 'partial' | 'failed', error: string | null, summary: object | null) {
    await this.prisma.skillOutput.create({
      data: {
        runId,
        skillId: 'krx-daily',
        status: status === 'failed' ? 'failed' : 'success',
        rawJson: summary ?? undefined,
        error,
        durationMs: Date.now() - started,
      },
    });
    await this.prisma.run.update({ where: { id: runId }, data: { status, finishedAt: new Date(), error } });
    this.logger.log(`끝 ${runId} ${status}${error ? ` (${error})` : ''}`);
    return { runId, status, error, ...summary };
  }
}
