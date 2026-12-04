import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import type { AiAccount, Prisma } from '../generated/prisma/client.js';
import { repoRoot } from '../common/paths.js';
import { adaptBurst } from '../adapters/burst.adapter.js';
import { adaptVcp } from '../adapters/vcp.adapter.js';
import type { KrSeries } from '../jobs/kr-breadth.js';
import { PricesService } from '../jobs/prices.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SkillRunnerService } from '../skills/skill-runner.service.js';
import {
  type Bar,
  type BurstInfo,
  type BuyEvaluation,
  CHALLENGER,
  type Condition,
  EXIT_LABEL,
  evaluateChallenger,
  evaluateHolding,
  marketGate,
  monthDay,
  sizeChallenger,
  stepChallenger,
  type VcpInfo,
} from './strategy.js';
import { CANSLIM, evaluatePrincipled, fillPrincipled, PLANNER, type PartialSale, sizePrincipled, stepPrincipled } from './strategy-v2.js';
import { type CloseSeries, krCloseSeries, pickStage2 } from './universe.js';
import { krTradedSymbols, US_ONLY } from '../common/markets.js';
import { type AiMarket, type AiMarketRules, aiMarket, US_AI } from './markets.js';

export const AI_DAILY = 'ai_daily';
/** 한국 계좌. KRX 일봉·한국 날씨 다음에 돈다 (Phase 9 B3) */
export const AI_DAILY_KR = 'ai_daily_kr';

/** 미국 벤치마크. 한국은 markets.ts KR_AI.benchmark */
export const BENCHMARK = US_AI.benchmark;
const PLAIN_TICKER = /^[A-Z]{1,5}(\.[A-Z])?$/;
/** 변동성 상품(ETN)은 주식이 아니라 후보에서 뺀다 */
const NOT_STOCK = /\b(ETN|iPath|Exchange Traded Notes?|VIX)\b/i;
/** 한국 1단계: 1년 상대 강도(252거래일)와 200일선 상승(222거래일)을 볼 만큼 */
const KR_LOOKBACK_DAYS = 400;
const DAY_MS = 86_400_000;

const day = (d: Date) => d.toISOString().slice(0, 10);
const toDate = (s: string) => new Date(`${s}T00:00:00Z`);

/**
 * AI 모의 계좌 하루 처리 (docs/ai-duel.md). 규칙마다 계좌가 따로다: v1 도전형(모멘텀 버스트), v2 원칙형(미너비니 + 오닐).
 * 미국과 한국은 계좌·날씨·비교 지수가 따로다 (run('kr')). 규칙은 같고 호가·표기·비용만 markets.ts로 바뀐다.
 * 계좌마다: 1) 어제 낸 매수 계획을 오늘 봉으로 체결  2) 새 봉으로 손절·익절·청산  3) 계좌 가치
 * 공통: 4) 후보 고르기(1단계 종가 → 2단계 스킬 판정) → 계좌마다 자기 규칙으로 판단·계획  5) 내 보유 종목 매도 신호  6) 내 계좌 가치
 * 실패한 단계는 건너뛰고 나머지를 계속한다 (절대 규칙 4).
 */
@Injectable()
export class AiDailyJob {
  private readonly logger = new Logger(AiDailyJob.name);
  private readonly running = new Set<AiMarket>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly prices: PricesService,
    private readonly skills: SkillRunnerService,
  ) {}

  private async bars(symbol: string): Promise<Bar[]> {
    const rows = await this.prisma.priceBar.findMany({ where: { symbol }, orderBy: { date: 'asc' } });
    return rows.map((r) => ({ date: day(r.date), open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume }));
  }

  /**
   * 그 시장의 마지막 장 날짜. 한국은 KRX 자료가 있는 마지막 날이다: 비교 지수(KODEX 200)는 야후라 저녁이면 그날 봉이 먼저 오는데,
   * 그 날짜로 처리일을 밀면 다음 날 KRX 봉(같은 날)을 건너뛰게 된다
   */
  private async lastSession(px: AiMarketRules): Promise<string | undefined> {
    const benchmark = (await this.bars(px.benchmark)).at(-1)?.date;
    if (px.market !== 'kr') return benchmark;
    const krx = await this.prisma.krxDay.findFirst({ where: { rows: { gt: 0 } }, orderBy: { date: 'desc' } });
    const k = krx ? day(krx.date) : undefined;
    return benchmark && k && benchmark < k ? benchmark : k;
  }

  /** 그 시장 종목 일봉 갱신. 한국은 KRX 수정 일봉 (아침에 돌아서 야후로 덧붙일 봉이 없다) */
  private refreshBars(px: AiMarketRules, symbols: string[]) {
    return px.market === 'kr' ? this.prices.refreshKr(symbols, false) : this.prices.refresh(symbols);
  }

  async run(market: AiMarket = 'us') {
    if (this.running.has(market)) return { status: 'skipped', reason: '이미 실행 중' };
    this.running.add(market);
    const px = aiMarket(market);
    const run = await this.prisma.run.create({ data: { kind: market === 'kr' ? AI_DAILY_KR : AI_DAILY, market } });
    const notes: string[] = [];
    try {
      const accounts = await this.prisma.aiAccount.findMany({ where: { active: true, market }, orderBy: { ruleVersion: 'asc' } });
      const weathers = await this.prisma.marketSnapshot.findMany({
        where: { market, condition: { not: null } },
        orderBy: { tradeDate: 'desc' },
        take: 300,
        select: { tradeDate: true, condition: true, exposureCeiling: true },
      });
      const weather = weathers[0];
      const condition = (weather?.condition ?? null) as Condition | null;
      const conditionOn = new Map(weathers.map((w) => [day(w.tradeDate), w.condition as Condition]));

      if (!accounts.length) notes.push('AI 계좌가 없어 체결·신호를 건너뜀');

      // 1~3) 계좌마다 체결·청산·계좌 가치
      const symbols = new Set<string>([px.benchmark]);
      for (const a of accounts) {
        const [open, planned] = await Promise.all([
          this.prisma.aiPosition.findMany({ where: { accountId: a.id, status: 'open' }, select: { symbol: true } }),
          this.prisma.aiSignal.findMany({ where: { accountId: a.id, status: 'planned' }, select: { symbol: true } }),
        ]);
        for (const x of [...open, ...planned]) symbols.add(x.symbol);
      }
      await this.refreshBars(px, [...symbols]);
      for (const a of accounts) {
        await this.fill(a, px);
        await this.manage(a, px, conditionOn);
        await this.snapshot(a.id, px);
      }

      // 4) 새 후보 (고르기는 한 번, 판단은 계좌마다)
      if (accounts.length) {
        try {
          const found = await this.scan(run.id, accounts, condition, weather?.exposureCeiling ?? null, px);
          notes.push(`추세 후보 ${found.trend}개(VCP), 버스트 후보 ${found.burst}개 판단`);
        } catch (err) {
          notes.push(`후보 고르기 실패: ${String(err)}`);
          this.logger.warn(`후보 고르기 실패: ${String(err)}`);
        }
      }

      // 5) 내 종목 매도 신호(원칙형 규칙), 6) 내 계좌 가치 (총 투자금이 달러라 미국만)
      for (const a of accounts.filter((x) => x.ruleVersion === 'v2')) await this.myHoldingSignals(a, px);
      if (market === 'us') await this.mySnapshot();

      await this.prisma.run.update({
        where: { id: run.id },
        data: { status: notes.some((n) => n.includes('실패')) ? 'partial' : 'success', finishedAt: new Date(), error: notes.join(' / ') || null },
      });
      return { runId: run.id, notes };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.prisma.run.update({ where: { id: run.id }, data: { status: 'failed', finishedAt: new Date(), error: message } });
      this.logger.error(`실패 ${run.id}: ${message}`);
      return { runId: run.id, status: 'failed', error: message };
    } finally {
      this.running.delete(market);
    }
  }

  /**
   * 매수 계획(planned)은 신호 다음 거래일 하루만 유효하다.
   * 도전형: 그날 시가에 산다 (시가가 손절가 이하면 사지 않음). 원칙형: 조건부 매수가를 넘으면 산다, 최고 매수가보다 높게는 안 산다.
   */
  private async fill(account: AiAccount, px: AiMarketRules) {
    const planned = await this.prisma.aiSignal.findMany({ where: { accountId: account.id, status: 'planned' }, orderBy: { date: 'asc' } });
    const fmt = px.fmt;
    for (const s of planned) {
      const next = (await this.bars(s.symbol)).find((b) => b.date > day(s.date));
      if (!next) continue; // 아직 다음 봉이 없다
      const stop = s.stopPrice;
      let price: number | null = null;
      let skip: string | null = null;
      if (stop == null) skip = '손절가가 없어 사지 않음';
      else if (account.ruleVersion === 'v2') {
        const r = fillPrincipled(s.triggerPrice ?? s.closePrice, s.limitPrice ?? Number.POSITIVE_INFINITY, next);
        if (r == null) {
          await this.prisma.aiSignal.update({
            where: { id: s.id },
            data: { status: 'expired', note: `${next.date}에 ${fmt(s.triggerPrice ?? s.closePrice)}를 넘지 않아 주문 취소` },
          });
          continue;
        }
        if ('skip' in r) skip = `${next.date} 시가 ${fmt(next.open)}가 최고 매수가 ${fmt(s.limitPrice!)}보다 높아 추격하지 않음`;
        else price = r.price;
      } else if (next.open <= stop) skip = `${next.date} 시가 ${fmt(next.open)}가 손절가 ${fmt(stop)} 이하라 사지 않음`;
      else price = next.open;

      const { cash } = await this.prisma.aiAccount.findUniqueOrThrow({ where: { id: account.id } });
      // 한국은 살 때 수수료가 붙는다 (markets.ts)
      const unit = price != null ? price * (1 + px.buyCost) : 0;
      const shares = price != null ? Math.min(s.shares ?? 0, Math.floor(cash / unit)) : 0;
      if (!skip && price != null && price <= stop!) skip = `체결가 ${fmt(price)}가 손절가 이하라 사지 않음`;
      if (!skip && shares <= 0) skip = '현금이 모자라 사지 않음';
      if (skip || price == null) {
        await this.prisma.aiSignal.update({ where: { id: s.id }, data: { status: 'skipped', note: skip } });
        continue;
      }

      const position = await this.prisma.aiPosition.create({
        data: {
          accountId: account.id,
          signalId: s.id,
          symbol: s.symbol,
          shares,
          initialShares: shares,
          entryDate: toDate(next.date),
          entryPrice: price,
          stopPrice: stop!,
          status: 'open',
        },
      });
      await this.prisma.$transaction([
        this.prisma.aiAccount.update({ where: { id: account.id }, data: { cash: { decrement: shares * unit } } }),
        this.prisma.aiSignal.update({
          where: { id: s.id },
          data: { status: 'filled', positionId: position.id, note: `${next.date} ${price === next.open ? '시가' : '조건 가격'} ${fmt(price)}에 ${shares}주 체결` },
        }),
      ]);
    }
  }

  /**
   * 보유 포지션에 아직 처리하지 않은 봉(마지막 처리일 다음부터)을 하나씩 적용한다. 새로 체결된 포지션은 체결일 봉부터.
   * 같은 봉을 두 번 적용하지 않아 원칙형의 본전·추적 손절·일부 익절 상태가 유지된다.
   */
  private async manage(account: AiAccount, px: AiMarketRules, conditionOn: Map<string, Condition>) {
    const positions = await this.prisma.aiPosition.findMany({ where: { accountId: account.id, status: 'open' } });
    const processed = account.lastProcessedDate ? day(account.lastProcessedDate) : '';
    for (const p of positions) {
      const bars = await this.bars(p.symbol);
      const entryIdx = bars.findIndex((b) => b.date >= day(p.entryDate));
      if (entryIdx < 0) continue;
      let stop = p.stopPrice;
      let breakeven = p.breakeven;
      let pending = p.pendingExit;
      let shares = p.shares;
      let partialPnl = p.partialPnl;
      const partials = (p.partials as { date: string; shares: number; price: number; reason: string }[] | null) ?? [];
      let cashIn = 0;
      let exit: { date: string; price: number; reason: string } | null = null;

      for (let i = entryIdx; i < bars.length; i++) {
        const bar = bars[i];
        // 이미 처리한 봉은 건너뛴다. 새로 체결된 포지션의 체결일은 늘 마지막 처리일 뒤라 여기서 걸리지 않는다
        if (bar.date <= processed) continue;
        // 체결일에는 전날 정한 대기 청산이 있을 수 없다
        const pend = i === entryIdx ? null : pending;

        if (account.ruleVersion === 'v2') {
          const peak = Math.max(p.entryPrice, ...bars.slice(entryIdx, i).map((b) => b.high));
          const step = stepPrincipled(
            { entryPrice: p.entryPrice, stopPrice: stop, breakeven, pendingExit: pend, peak, initialShares: p.initialShares ?? p.shares, shares, partialsDone: partials.map((x) => x.reason) },
            bar,
            conditionOn.get(bar.date) ?? null,
          );
          if (step.kind === 'exit') {
            exit = { date: bar.date, price: step.price, reason: step.reason };
            break;
          }
          for (const sale of step.partials) {
            const r = this.sell(sale, p.entryPrice, px);
            shares -= sale.shares;
            partialPnl += r.pnl;
            cashIn += r.proceeds;
            partials.push({ date: bar.date, ...sale });
          }
          stop = step.stop;
          breakeven = step.breakeven;
          pending = step.pending;
        } else {
          const step = stepChallenger({ entryPrice: p.entryPrice, stopPrice: stop, pendingExit: pend }, bar, bars[i - 1]?.close ?? p.entryPrice, i - entryIdx + 1);
          if (step.kind === 'exit') {
            exit = { date: bar.date, price: step.price, reason: step.reason };
            break;
          }
          pending = step.kind === 'pending' ? step.reason : null;
        }
      }

      const state = { stopPrice: stop, breakeven, shares, partialPnl, partials: partials as unknown as Prisma.InputJsonValue };
      if (exit) {
        // 손익은 비용을 뺀 값 (한국: 수수료 양쪽, 매도 거래세). 일부 익절 손익을 더한다
        const r = this.sell({ shares, price: exit.price }, p.entryPrice, px);
        await this.prisma.$transaction([
          this.prisma.aiPosition.update({
            where: { id: p.id },
            data: { ...state, status: 'closed', exitDate: toDate(exit.date), exitPrice: exit.price, exitReason: exit.reason, pnl: partialPnl + r.pnl, pendingExit: null },
          }),
          this.prisma.aiAccount.update({ where: { id: account.id }, data: { cash: { increment: cashIn + r.proceeds } } }),
        ]);
      } else {
        await this.prisma.$transaction([
          this.prisma.aiPosition.update({ where: { id: p.id }, data: { ...state, pendingExit: pending } }),
          this.prisma.aiAccount.update({ where: { id: account.id }, data: { cash: { increment: cashIn } } }),
        ]);
      }
    }
  }

  /** 판 돈과 손익 (비용 뺀 값) */
  private sell(sale: Pick<PartialSale, 'shares' | 'price'>, entry: number, px: AiMarketRules) {
    const proceeds = sale.price * sale.shares * (1 - px.sellCost);
    return { proceeds, pnl: proceeds - entry * sale.shares * (1 + px.buyCost) };
  }

  /** 마지막 종가 기준 AI 계좌 가치. 처리한 날짜도 여기서 앞으로 민다 */
  private async snapshot(accountId: string, px: AiMarketRules) {
    const account = await this.prisma.aiAccount.findUniqueOrThrow({ where: { id: accountId } });
    const positions = await this.prisma.aiPosition.findMany({ where: { accountId, status: 'open' } });
    const date = await this.lastSession(px);
    if (!date) return;
    let positionsValue = 0;
    for (const p of positions) {
      const last = (await this.bars(p.symbol)).at(-1);
      positionsValue += (last?.close ?? p.entryPrice) * p.shares;
    }
    const equity = account.cash + positionsValue;
    await this.prisma.aiEquity.upsert({
      where: { accountId_date: { accountId, date: toDate(date) } },
      create: { accountId, date: toDate(date), cash: account.cash, positionsValue, equity },
      update: { cash: account.cash, positionsValue, equity },
    });
    await this.prisma.aiAccount.update({ where: { id: accountId }, data: { lastProcessedDate: toDate(date) } });
  }

  /**
   * 후보 고르기 (docs/ai-duel.md 후보).
   * 1단계: 시장 전체 종가 → 추세 템플릿을 거의 통과한 종목(상대 강도 순)과 오늘 크게 오른 종목(거래대금 순)
   * 2단계: 그 종목만 2년 일봉 → 추세 쪽은 vcp-screener, 버스트 쪽은 모멘텀 버스트 스킬 → 계좌마다 자기 규칙으로 판단
   */
  private async scan(runId: string, accounts: AiAccount[], condition: Condition | null, ceiling: number | null, px: AiMarketRules) {
    const date = await this.lastSession(px);
    if (!date) throw new Error('장 날짜를 모름 (비교 지수 일봉 없음)');
    const series = px.market === 'kr' ? await this.krSeries(date) : await this.usSeries(runId);
    const stage2 = pickStage2(series, px.market === 'us');
    const watch = await this.prisma.watchItem.findMany({ where: { info: { market: px.market } }, select: { symbol: true } });
    const all = [...new Set([...stage2.trend, ...stage2.burst, ...watch.map((w) => w.symbol)])];
    this.logger.log(`1단계 ${series.length}종목 → 추세 ${stage2.trend.length}, 버스트 ${stage2.burst.length}`);
    await this.refreshBars(px, all);

    const v1 = accounts.filter((a) => a.ruleVersion === 'v1');
    const v2 = accounts.filter((a) => a.ruleVersion === 'v2');
    // 원칙형: 관심 종목도 같이 돌린다 (홈·종목 화면의 "지금 사도 되는 자리인가")
    const vcp = v2.length || watch.length ? await this.vcp(runId, [...stage2.trend, ...watch.map((w) => w.symbol)], px) : new Map<string, VcpInfo>();
    const trend = stage2.trend.map((s) => [s, vcp.get(s)] as const).filter((x): x is readonly [string, VcpInfo] => !!x[1]);
    const bursts = v1.length ? (await this.burst(runId, stage2.burst, date, condition, px)).filter((b) => b.date === date) : [];

    for (const a of v1) {
      const evals = bursts
        .map((b) => ({ symbol: b.symbol, e: evaluateChallenger(b, condition, ceiling, px), score: b.score, rejected: b.rejects.length > 0 }))
        .filter((x) => x.e.verdict === 'buy' || (!x.rejected && x.score >= CHALLENGER.watchScore))
        .sort((x, y) => y.score - x.score);
      await this.judge(a, evals, date, ceiling);
    }
    for (const a of v2) {
      // 추세 템플릿도 못 넘은 종목은 관찰로도 남기지 않는다 (관찰 목록이 의미 없어진다)
      const evals = trend
        .map(([symbol, v]) => ({ symbol, e: evaluatePrincipled(v, condition, px), score: v.score, template: v.template?.passed === true }))
        .filter((x): x is { symbol: string; e: BuyEvaluation; score: number; template: boolean } => x.e != null && (x.e.verdict !== 'watch' || x.template))
        .sort((x, y) => y.score - x.score);
      await this.judge(a, evals, date, ceiling);
    }
    return { trend: trend.length, burst: bursts.length };
  }

  /** 미국 1단계: us-closes(trader-scanner 야후 spark)로 보통주 전체 1년 종가 */
  private async usSeries(runId: string): Promise<CloseSeries[]> {
    const symbols = await this.prisma.symbol.findMany({ where: { type: 'stock' }, select: { symbol: true, nameEn: true } });
    const dir = join(repoRoot(), 'reports', runId, 'us-closes');
    await mkdir(dir, { recursive: true });
    await writeFile(
      join(dir, 'universe.txt'),
      symbols
        .filter((s) => PLAIN_TICKER.test(s.symbol) && !NOT_STOCK.test(s.nameEn))
        .map((s) => `${s.symbol}|${s.nameEn}`)
        .join('\n') + '\n',
    );
    const result = await this.skills.run(runId, 'us-closes');
    if (result.status !== 'success') throw new Error(result.error ?? '미국 종가 받기 실패');
    // 종가 파일은 크다 (수천 종목 × 1년, 가격 자료일 뿐 분석 결과가 아니다). skill_outputs에는 요약(summary.json)만 남는다
    const doc = JSON.parse(await readFile(join(dir, 'closes.json'), 'utf8')) as {
      as_of: string | null;
      symbols: Record<string, { dates: string[]; closes: number[]; price: number; volume: number }>;
    };
    return Object.entries(doc.symbols)
      .filter(([, v]) => v.dates.at(-1) === doc.as_of)
      .map(([symbol, v]) => ({ symbol, closes: v.closes, value: v.price * v.volume }));
  }

  /** 한국 1단계: kr_daily 전 종목 (네트워크 없음) */
  private async krSeries(date: string): Promise<CloseSeries[]> {
    const since = new Date(Date.now() - KR_LOOKBACK_DAYS * DAY_MS);
    // 종목마다 날짜순 배열 하나씩 (행 수십만 개를 객체로 받지 않으려고 DB에서 묶는다)
    const series = await this.prisma.$queryRaw<KrSeries[]>`
      select symbol, max(name) as name,
        array_agg(to_char(date, 'YYYY-MM-DD') order by date) as dates,
        array_agg(open order by date) as open, array_agg(high order by date) as high,
        array_agg(low order by date) as low, array_agg(close order by date) as close,
        array_agg(change order by date) as change, array_agg(volume order by date) as volume,
        array_agg(value order by date) as value, array_agg("marketCap" order by date) as "marketCap"
      from kr_daily where date >= ${since}
      group by symbol`;
    return krCloseSeries(series, date);
  }

  /** 2단계 일봉 파일 (스킬 실행기 입력). 비교 지수는 실행기가 "SPY" 자리에서 읽는다 */
  private async writeBars(runId: string, skillId: string, symbols: string[], extra: Record<string, unknown> = {}) {
    const bars: Record<string, Bar[]> = {};
    for (const symbol of new Set(symbols)) {
      const b = await this.bars(symbol);
      if (b.length) bars[symbol] = b;
    }
    const dir = join(repoRoot(), 'reports', runId, skillId);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'bars.json'), JSON.stringify({ ...extra, bars }));
    return bars;
  }

  /**
   * vcp-screener (scripts/skills/vcp_local.py, FMP 대신 우리 일봉). 추세 템플릿 7개도 여기서 판정한다.
   * 실패하면 원칙형은 그날 후보 없이 지나간다 (절대 규칙 4). 원본은 SkillRunner가 skill_outputs에 남긴다
   */
  private async vcp(runId: string, symbols: string[], px: AiMarketRules): Promise<Map<string, VcpInfo>> {
    try {
      const benchmark = await this.bars(px.benchmark);
      const bars = await this.writeBars(runId, 'vcp-screener', symbols);
      if (benchmark.length) bars.SPY = benchmark;
      await writeFile(join(repoRoot(), 'reports', runId, 'vcp-screener', 'bars.json'), JSON.stringify({ bars }));
      const result = await this.skills.run(runId, 'vcp-screener');
      if (result.status !== 'success') throw new Error(result.error ?? 'VCP 스크리너 실패');
      const map = adaptVcp(result.json);
      this.logger.log(`VCP ${map.size}종목, 유효 ${[...map.values()].filter((v) => v.valid).length}개`);
      return map;
    } catch (err) {
      this.logger.warn(`VCP 건너뜀: ${String(err).slice(0, 200)}`);
      return new Map();
    }
  }

  /** 모멘텀 버스트 (scripts/skills/burst_local.py). 시장 관문은 그날 날씨. 실패하면 도전형은 그날 후보 없이 지나간다 */
  private async burst(runId: string, symbols: string[], date: string, condition: Condition | null, px: AiMarketRules): Promise<BurstInfo[]> {
    if (!symbols.length) return [];
    try {
      await this.writeBars(runId, 'momentum-burst', symbols, { as_of: date });
      const result = await this.skills.run(runId, 'momentum-burst', {}, ['--market', px.market, '--market-gate', marketGate(condition)]);
      if (result.status !== 'success') throw new Error(result.error ?? '모멘텀 버스트 실패');
      const list = adaptBurst(result.json);
      this.logger.log(`버스트 ${list.length}종목, ${CHALLENGER.minScore}점 이상 ${list.filter((b) => b.score >= CHALLENGER.minScore && !b.rejects.length).length}개`);
      return list;
    } catch (err) {
      this.logger.warn(`버스트 건너뜀: ${String(err).slice(0, 200)}`);
      return [];
    }
  }

  /**
   * 한 계좌의 판단을 신호로 남기고, 매수면 수량까지 계획한다 (다음 거래일 하루만 유효).
   * 수량: 도전형 위험 1%·종목당 10%·열린 위험 8%, 원칙형 위험 0.5% × 등급·종목당 10%·열린 위험 6%. 둘 다 현금과 비중 상한 안에서.
   */
  private async judge(account: AiAccount, evals: { symbol: string; e: BuyEvaluation; score: number }[], date: string, ceiling: number | null) {
    const v2 = account.ruleVersion === 'v2';
    const fresh = await this.prisma.aiAccount.findUniqueOrThrow({ where: { id: account.id } });
    const latestEquity = await this.prisma.aiEquity.findFirst({ where: { accountId: account.id }, orderBy: { date: 'desc' } });
    const equity = latestEquity?.equity ?? fresh.cash;
    const [openPositions, pendingOrders] = await Promise.all([
      this.prisma.aiPosition.findMany({ where: { accountId: account.id, status: 'open' } }),
      this.prisma.aiSignal.findMany({ where: { accountId: account.id, status: 'planned' } }),
    ]);
    // 아직 체결 안 된 계획도 현금·비중·위험을 잡아 둔다
    const reserved = pendingOrders.reduce((sum, o) => sum + (o.shares ?? 0) * (o.limitPrice ?? o.triggerPrice ?? o.closePrice), 0);
    let cash = Math.max(0, fresh.cash - reserved);
    let invested = (latestEquity?.positionsValue ?? 0) + reserved;
    // 열린 위험: 손절가까지 잃을 수 있는 돈 (본전 위로 올린 포지션은 0)
    let heat =
      (openPositions.reduce((sum, p) => sum + p.shares * Math.max(0, p.entryPrice - p.stopPrice), 0) +
        pendingOrders.reduce((sum, o) => sum + (o.riskAmount ?? 0), 0)) /
      equity;
    const busy = new Set([...openPositions, ...pendingOrders].map((x) => x.symbol));

    for (const { symbol, e, score } of evals) {
      let status: string = e.verdict === 'buy' ? 'planned' : e.verdict === 'hold' ? 'held' : 'watch';
      let shares: number | null = null;
      let riskAmount: number | null = null;
      let note: string | null = null;
      if (e.verdict === 'buy') {
        const entry = e.limitPrice ?? e.triggerPrice;
        const room = ceiling != null ? Math.max(0, (equity * ceiling) / 100 - invested) : equity;
        const sized = v2
          ? Math.min(sizePrincipled({ equity, worst: entry, stop: e.stopPrice, score, heatUsedPct: heat * 100 }).shares, Math.floor(cash / entry), Math.floor(room / entry))
          : sizeChallenger({ equity, cash, entry, stop: e.stopPrice, room, heatUsed: heat });
        if (busy.has(symbol)) {
          status = 'skipped';
          note = '이미 보유 중이거나 매수 계획이 걸려 있음';
        } else if (sized <= 0) {
          status = 'skipped';
          note = `열린 위험 한도(${v2 ? PLANNER.maxHeatPct : CHALLENGER.maxHeatPct * 100}%), 비중 상한 또는 현금 때문에 살 수량이 없음`;
        } else {
          shares = sized;
          riskAmount = shares * (entry - e.stopPrice);
          cash -= shares * entry;
          invested += shares * entry;
          heat += riskAmount / equity;
          busy.add(symbol);
        }
      }

      await this.prisma.aiSignal.upsert({
        where: { accountId_date_symbol_side: { accountId: account.id, date: toDate(date), symbol, side: 'buy' } },
        create: {
          accountId: account.id,
          date: toDate(date),
          symbol,
          side: 'buy',
          setups: e.setups,
          verdict: e.verdict,
          status,
          checks: e.checks as unknown as Prisma.InputJsonValue,
          closePrice: e.closePrice,
          triggerPrice: e.triggerPrice,
          limitPrice: e.limitPrice,
          score,
          stopPrice: e.stopPrice,
          targetPrice: null,
          shares,
          riskAmount,
          reasonKo: e.reasonKo,
          exitPlanKo: e.exitPlanKo,
          note,
        },
        update: {},
      });
    }
  }

  /**
   * 내 보유 종목을 원칙형 규칙으로 본다. 종가가 손절가 이하면 매도 신호를 남긴다 (선택은 사용자).
   * 손절가를 정하지 않았으면 평단 −8%를 손절가로 본다 (오닐 7~8% 손절).
   */
  private async myHoldingSignals(account: AiAccount, px: AiMarketRules) {
    const holdings = await this.prisma.holding.findMany({ where: { info: { market: px.market } } });
    for (const h of holdings) {
      const bars = await this.bars(h.symbol);
      const last = bars.at(-1);
      if (!last) continue;
      const defaultStop = h.stopPrice == null;
      const stop = h.stopPrice ?? px.floor(h.avgCost * (1 - CANSLIM.holdingStopPct));
      const sell = evaluateHolding({ bars, stopPrice: stop, stopNote: defaultStop ? '정한 손절가가 없어 평단의 −8%' : undefined, prices: px });
      if (!sell) continue;
      const { detail } = sell;
      // 오늘 처음 걸렸으면 할 일, 오래전부터면 이미 지난 일로 쓴다. 들고 갈지는 사용자가 정한다 (절대 규칙 7)
      const reasonKo =
        sell.days <= 1
          ? `내 보유 종목이에요. ${detail}. AI 규칙이라면 다음 거래일 시가에 정리합니다.`
          : `내 보유 종목이에요. ${detail}. AI 규칙이라면 ${monthDay(sell.since)} 다음 거래일 시가에 이미 정리했을 자리예요. 계속 들고 갈지는 직접 정해 주세요.`;
      await this.prisma.aiSignal.upsert({
        where: { accountId_date_symbol_side: { accountId: account.id, date: toDate(last.date), symbol: h.symbol, side: 'sell' } },
        create: {
          accountId: account.id,
          date: toDate(last.date),
          symbol: h.symbol,
          side: 'sell',
          setups: [sell.reason],
          verdict: 'sell',
          status: 'done',
          checks: [{ key: sell.reason, label: EXIT_LABEL[sell.reason], pass: false, detail }] as Prisma.InputJsonValue,
          closePrice: last.close,
          stopPrice: stop,
          reasonKo,
          note: sell.days <= 1 ? '내 보유 종목' : `내 보유 종목, ${sell.days}거래일째`,
        },
        update: {},
      });
    }
  }

  /** 내 계좌 가치 = 총 투자금 + 실현 손익 + (보유 평가금 − 원금). 총 투자금이 없으면 기록하지 않는다 */
  private async mySnapshot() {
    const capital = await this.prisma.setting.findUnique({ where: { key: 'capital' } });
    if (typeof capital?.value !== 'number') return;
    const date = (await this.bars(BENCHMARK)).at(-1)?.date;
    if (!date) return;
    const krTraded = await krTradedSymbols(this.prisma);
    const [holdings, realized] = await Promise.all([
      this.prisma.holding.findMany({ where: US_ONLY }),
      this.prisma.trade.aggregate({ where: { symbol: { notIn: krTraded } }, _sum: { realizedPnl: true } }),
    ]);
    let marketValue = 0;
    let cost = 0;
    for (const h of holdings) {
      const last = (await this.bars(h.symbol)).at(-1);
      marketValue += (last?.close ?? h.avgCost) * h.shares;
      cost += h.avgCost * h.shares;
    }
    const realizedPnl = realized._sum.realizedPnl ?? 0;
    const equity = capital.value + realizedPnl + (marketValue - cost);
    await this.prisma.myEquity.upsert({
      where: { date: toDate(date) },
      create: { date: toDate(date), equity, marketValue, realizedPnl },
      update: { equity, marketValue, realizedPnl },
    });
  }
}
