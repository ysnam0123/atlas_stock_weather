import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import type { AiAccount, Prisma } from '../generated/prisma/client.js';
import { repoRoot } from '../common/paths.js';
import { adaptVcp } from '../adapters/vcp.adapter.js';
import { PricesService } from '../jobs/prices.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SkillRunnerService } from '../skills/skill-runner.service.js';
import {
  type Bar,
  type Condition,
  ENTRY,
  EXIT_LABEL,
  evaluateBuy,
  evaluateHolding,
  monthDay,
  fillBuyStop,
  RULES,
  sizePosition,
  sma,
  stepPosition,
  type VcpInfo,
  vcpActive,
} from './strategy.js';
import { ema, evaluateBuyV2, riskPctV2, RULES_V2, sizePositionV2, stepPositionV2 } from './strategy-v2.js';
import { krTradedSymbols, US_ONLY } from '../common/markets.js';
import { type AiMarket, type AiMarketRules, aiMarket, US_AI } from './markets.js';

export const AI_DAILY = 'ai_daily';
/** 한국 계좌. KRX 일봉·한국 날씨 다음에 돈다 (Phase 9 B3) */
export const AI_DAILY_KR = 'ai_daily_kr';

/** 스캐너 결과 중 일봉을 받아 판단할 종목 수 */
const MAX_CANDIDATES = 30;
/** 미국 벤치마크. 한국은 markets.ts KR_AI.benchmark */
export const BENCHMARK = US_AI.benchmark;
const PLAIN_TICKER = /^[A-Z]{1,5}(\.[A-Z])?$/;
/** 변동성 상품(ETN)은 주식이 아니라 추세 추종 대상에서 뺀다 */
const NOT_STOCK = /\b(ETN|iPath|Exchange Traded Notes?|VIX)\b/i;
const TREND_SETUPS = new Set(['breakout_20d', 'bull_flag']);
const DAY_MS = 86_400_000;

const day = (d: Date) => d.toISOString().slice(0, 10);
const toDate = (s: string) => new Date(`${s}T00:00:00Z`);

interface Candidate {
  hit: ScanHit;
  bars: Bar[];
  daysToEarnings: number | null;
  vcp: VcpInfo | null;
}

interface ScanHit {
  symbol: string;
  setups: string[];
  price: number;
  close_date: string;
  rsi?: number | null;
  volume?: number;
  /** trader-kr-scanner: 그날 거래대금 (원) */
  value_krw?: number;
}

/**
 * AI 모의 계좌 하루 처리 (docs/ai-duel.md). 규칙 버전(v1, v2)마다 계좌가 따로 있고 같은 스캔 결과를 쓴다.
 * 미국과 한국은 계좌·스캐너·날씨·비교 지수가 따로다 (run('kr')). 규칙은 같고 호가·표기·비용만 markets.ts로 바뀐다.
 * 계좌마다: 1) 어제 낸 매수 신호를 오늘 시가에 체결  2) 새 봉으로 손절·청산  3) 계좌 가치
 * 공통: 4) 스캐너로 셋업 찾기 → 계좌마다 자기 규칙으로 판단·계획  5) 내 보유 종목 매도 신호  6) 내 계좌 가치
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
      const weather = await this.prisma.marketSnapshot.findFirst({
        where: { market, condition: { not: null } },
        orderBy: { tradeDate: 'desc' },
      });
      const condition = (weather?.condition ?? null) as Condition | null;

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
        await this.manage(a, px);
        await this.snapshot(a.id, px);
      }

      // 4) 새 셋업 (스캔은 한 번, 판단은 계좌마다)
      if (accounts.length) {
        try {
          const found = await this.scan(run.id, accounts, condition, weather?.exposureCeiling ?? null, px);
          notes.push(`셋업 ${found}개 판단 (${accounts.map((a) => a.ruleVersion).join(', ')})`);
        } catch (err) {
          notes.push(`스캔 실패: ${String(err)}`);
          this.logger.warn(`스캔 실패: ${String(err)}`);
        }
      }

      // 5) 내 종목 매도 신호, 6) 내 계좌 가치 (총 투자금이 달러라 미국만)
      for (const a of accounts) await this.myHoldingSignals(a, px);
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
   * 조건부 매수 주문(planned)을 신호 다음 거래일부터 봉 하나씩 본다 (strategy.ts ENTRY).
   * 고가가 조건 가격을 넘은 첫날 체결: 시가가 이미 위면 시가, 장중에 넘으면 조건 가격.
   * v2는 시가가 조건 가격보다 3% 넘게 높게 시작하면 추격하지 않는다. 3거래일 안에 못 넘으면 취소.
   */
  private async fill(account: AiAccount, px: AiMarketRules) {
    const planned = await this.prisma.aiSignal.findMany({
      where: { accountId: account.id, status: 'planned' },
      orderBy: { date: 'asc' },
    });
    for (const s of planned) {
      const bars = await this.bars(s.symbol);
      const after = bars.filter((b) => b.date > day(s.date)).slice(0, ENTRY.validDays);
      // 예전(다음 날 시가) 방식으로 계획된 신호는 신호 종가를 조건 가격으로 본다
      const trigger = s.triggerPrice ?? s.closePrice;
      const usd = px.fmt;

      let next: Bar | null = null;
      let price: number | null = null;
      let skip: string | null = null;
      for (const bar of after) {
        if (account.ruleVersion === 'v2' && bar.open > trigger * (1 + RULES_V2.maxGapPct)) {
          skip = `${bar.date} 시가 ${usd(bar.open)}가 조건 가격 ${usd(trigger)}보다 ${((bar.open / trigger - 1) * 100).toFixed(1)}% 높게 시작해 추격하지 않음`;
          break;
        }
        price = fillBuyStop(trigger, bar);
        if (price != null) {
          next = bar;
          break;
        }
      }
      if (!skip && !next) {
        if (after.length < ENTRY.validDays) continue; // 아직 기다리는 중
        await this.prisma.aiSignal.update({
          where: { id: s.id },
          data: { status: 'expired', note: `${ENTRY.validDays}거래일 안에 ${usd(trigger)}를 넘지 않아 주문 취소` },
        });
        continue;
      }

      const { cash } = await this.prisma.aiAccount.findUniqueOrThrow({ where: { id: account.id } });
      // 한국은 살 때 수수료가 붙는다 (markets.ts)
      const unit = price != null ? price * (1 + px.buyCost) : 0;
      const shares = price != null ? Math.min(s.shares ?? 0, Math.floor(cash / unit)) : 0;
      if (!skip) {
        if (s.stopPrice == null || price! <= s.stopPrice) skip = `체결가 ${usd(price!)}가 손절가 아래라 사지 않음`;
        else if (account.ruleVersion === 'v1' && s.targetPrice == null) skip = '목표가가 없어 사지 않음';
        else if (shares <= 0) skip = '현금이 모자라 사지 않음';
      }
      if (skip || !next || price == null) {
        await this.prisma.aiSignal.update({ where: { id: s.id }, data: { status: 'skipped', note: skip } });
        continue;
      }

      const position = await this.prisma.aiPosition.create({
        data: {
          accountId: account.id,
          signalId: s.id,
          symbol: s.symbol,
          shares,
          entryDate: toDate(next.date),
          entryPrice: price,
          stopPrice: s.stopPrice!,
          targetPrice: s.targetPrice,
          status: 'open',
        },
      });
      await this.prisma.$transaction([
        this.prisma.aiAccount.update({ where: { id: account.id }, data: { cash: { decrement: shares * unit } } }),
        this.prisma.aiSignal.update({
          where: { id: s.id },
          data: { status: 'filled', positionId: position.id, note: `${next.date} ${price === next.open ? '시가' : '조건 가격'} ${usd(price)}에 ${shares}주 체결` },
        }),
      ]);
    }
  }

  /**
   * 보유 포지션에 아직 처리하지 않은 봉(마지막 처리일 다음부터)을 하나씩 적용한다.
   * 새로 체결된 포지션은 체결일 봉부터. 같은 봉을 두 번 적용하지 않아 v2의 본전 보호 상태가 유지된다.
   */
  private async manage(account: AiAccount, px: AiMarketRules) {
    const positions = await this.prisma.aiPosition.findMany({ where: { accountId: account.id, status: 'open' } });
    const processed = account.lastProcessedDate ? day(account.lastProcessedDate) : '';
    for (const p of positions) {
      const bars = await this.bars(p.symbol);
      const entryIdx = bars.findIndex((b) => b.date >= day(p.entryDate));
      if (entryIdx < 0) continue;
      let stop = p.stopPrice;
      let breakeven = p.breakeven;
      let pending = p.pendingExit;

      for (let i = entryIdx; i < bars.length; i++) {
        const bar = bars[i];
        // 이미 처리한 봉은 건너뛴다. 새로 체결된 포지션의 체결일은 늘 마지막 처리일 뒤라 여기서 걸리지 않는다
        if (bar.date <= processed) continue;
        const closes = bars.slice(0, i + 1).map((b) => b.close);
        const barsHeld = i - entryIdx;
        // 체결일에는 전날 정한 대기 청산이 있을 수 없다
        const pend = i === entryIdx ? null : pending;

        const step =
          account.ruleVersion === 'v2'
            ? stepPositionV2(
                // 본전 보호 전에는 손절가가 처음 정한 값 그대로라 1R 계산에 그대로 쓴다 (보호 뒤에는 1R을 보지 않는다)
                { entryPrice: p.entryPrice, stopPrice: stop, initialStop: stop, breakeven, pendingExit: pend },
                bar,
                { ma50: sma(closes, 50), ema21: ema(closes, RULES_V2.emaPeriod) },
                barsHeld,
              )
            : stepPosition(
                { entryPrice: p.entryPrice, stopPrice: stop, targetPrice: p.targetPrice ?? Number.POSITIVE_INFINITY, pendingExit: pend },
                bar,
                sma(closes, 50),
                barsHeld,
              );

        if (step.kind === 'exit') {
          // 손익은 비용을 뺀 값 (한국: 수수료 양쪽, 매도 거래세)
          const proceeds = step.price * p.shares * (1 - px.sellCost);
          const pnl = proceeds - p.entryPrice * p.shares * (1 + px.buyCost);
          await this.prisma.$transaction([
            this.prisma.aiPosition.update({
              where: { id: p.id },
              data: { status: 'closed', exitDate: toDate(bar.date), exitPrice: step.price, exitReason: step.reason, pnl, pendingExit: null, stopPrice: stop, breakeven },
            }),
            this.prisma.aiAccount.update({ where: { id: account.id }, data: { cash: { increment: proceeds } } }),
          ]);
          pending = null;
          break;
        }
        if (step.kind === 'breakeven') {
          stop = step.stop;
          breakeven = true;
          pending = null;
          continue;
        }
        pending = step.kind === 'pending' ? step.reason : null;
      }
      await this.prisma.aiPosition.updateMany({
        where: { id: p.id, status: 'open' },
        data: { pendingExit: pending, stopPrice: stop, breakeven },
      });
    }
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

  /** 스캐너로 셋업을 찾고(한 번), 계좌마다 자기 규칙으로 판단한다 */
  private async scan(runId: string, accounts: AiAccount[], condition: Condition | null, ceiling: number | null, px: AiMarketRules) {
    const hits = px.market === 'kr' ? await this.krHits(runId) : await this.usHits(runId);

    // 추세 추종 셋업(매수 후보)을 먼저, 남는 자리는 거래대금 큰 순으로 채운다.
    // 거래대금만 보면 폭락장에는 대형주 과매도만 남고 돌파 셋업이 잘린다
    const tradedValue = (h: ScanHit) => h.value_krw ?? h.price * (h.volume ?? 0);
    const isTrend = (h: ScanHit) => h.setups.some((x) => TREND_SETUPS.has(x));
    const ranked = hits
      .sort((a, b) => Number(isTrend(b)) - Number(isTrend(a)) || tradedValue(b) - tradedValue(a))
      .slice(0, MAX_CANDIDATES);
    await this.refreshBars(px, ranked.map((h) => h.symbol));
    const vcp = await this.vcp(runId, ranked.map((h) => h.symbol), px);

    const candidates: Candidate[] = [];
    // 실적 일정은 FMP(미국)뿐이다. 한국은 모름(막지 않음)
    const earnings =
      px.market === 'us'
        ? await this.prisma.calendarEvent.findMany({
            where: { type: 'earnings', symbol: { in: ranked.map((h) => h.symbol) }, date: { gte: new Date(Date.now() - DAY_MS) } },
            orderBy: { date: 'asc' },
          })
        : [];
    for (const hit of ranked) {
      const bars = await this.bars(hit.symbol);
      if (bars.length < 30 || bars.at(-1)!.date !== hit.close_date) continue;
      const next = earnings.find((e) => e.symbol === hit.symbol);
      const daysToEarnings = next ? Math.round((next.date.getTime() - toDate(hit.close_date).getTime()) / DAY_MS) : null;
      // 유효한 VCP가 돌파 직전·돌파 중이면 셋업에 더한다 (조건부 매수가는 피벗)
      const v = vcp.get(hit.symbol) ?? null;
      if (vcpActive(v) && !hit.setups.includes('vcp')) hit.setups = ['vcp', ...hit.setups];
      candidates.push({ hit, bars, daysToEarnings, vcp: v });
    }
    // 상대 강도는 종목과 같은 날까지로 잰다 (한국 비교 지수는 야후라 하루 앞설 수 있다)
    const until = await this.lastSession(px);
    const benchmark = (await this.bars(px.benchmark)).filter((b) => !until || b.date <= until);

    for (const account of accounts) await this.judge(account, candidates, benchmark, condition, ceiling, px);
    return candidates.length;
  }

  /** 한국: trader-kr-scanner가 KRX 전 종목 일봉으로 셋업을 찾는다 (보통주·거래 가능만, 토스 확인) */
  private async krHits(runId: string): Promise<ScanHit[]> {
    const result = await this.skills.run(runId, 'trader-kr-scanner');
    if (result.status !== 'success') throw new Error(result.error ?? '한국 스캐너 실패');
    return ((result.json as { hits?: ScanHit[] })?.hits ?? []).filter((h) => h.setups?.length);
  }

  /** 미국: trader-scanner에 보통주 목록(ETN 등 제외)을 넘긴다 */
  private async usHits(runId: string): Promise<ScanHit[]> {
    const symbols = await this.prisma.symbol.findMany({ where: { type: 'stock' }, select: { symbol: true, nameEn: true } });
    const dir = join(repoRoot(), 'reports', runId, 'trader-scanner');
    await mkdir(dir, { recursive: true });
    await writeFile(
      join(dir, 'universe.txt'),
      symbols
        .filter((s) => PLAIN_TICKER.test(s.symbol) && !NOT_STOCK.test(s.nameEn))
        .map((s) => `${s.symbol}|${s.nameEn}`)
        .join('\n') + '\n',
    );
    const result = await this.skills.run(runId, 'trader-scanner');
    if (result.status !== 'success') throw new Error(result.error ?? '스캐너 실패');
    return ((result.json as { hits?: ScanHit[] })?.hits ?? []).filter((h) => h.setups?.length);
  }

  /**
   * vcp-screener를 후보 + 관심 종목에 돌린다 (scripts/skills/vcp_local.py, FMP 대신 우리 일봉).
   * 실패하면 VCP 없이 계속한다 (절대 규칙 4). 원본은 SkillRunner가 skill_outputs에 남긴다
   */
  private async vcp(runId: string, symbols: string[], px: AiMarketRules): Promise<Map<string, VcpInfo>> {
    try {
      const watch = await this.prisma.watchItem.findMany({ where: { info: { market: px.market } }, select: { symbol: true } });
      const bars: Record<string, Bar[]> = {};
      for (const symbol of new Set([...symbols, ...watch.map((w) => w.symbol)])) {
        const b = await this.bars(symbol);
        if (b.length) bars[symbol] = b;
      }
      // 실행기는 상대 강도 비교 지수를 "SPY" 자리에서 읽는다. 한국은 코스피 200(KODEX 200)을 그 자리에 둔다
      const benchmark = await this.bars(px.benchmark);
      if (benchmark.length) bars.SPY = benchmark;
      const dir = join(repoRoot(), 'reports', runId, 'vcp-screener');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, 'bars.json'), JSON.stringify({ bars }));
      const result = await this.skills.run(runId, 'vcp-screener');
      if (result.status !== 'success') throw new Error(result.error ?? 'VCP 스크리너 실패');
      const map = adaptVcp(result.json);
      this.logger.log(`VCP ${map.size}종목, 셋업으로 쓸 수 있는 것 ${[...map.values()].filter(vcpActive).length}개`);
      return map;
    } catch (err) {
      this.logger.warn(`VCP 건너뜀: ${String(err).slice(0, 200)}`);
      return new Map();
    }
  }

  /** 한 계좌의 규칙으로 후보를 판단하고, 매수면 수량까지 계획한다 */
  private async judge(
    account: AiAccount,
    candidates: Candidate[],
    spy: Bar[],
    condition: Condition | null,
    ceiling: number | null,
    px: AiMarketRules,
  ) {
    const v2 = account.ruleVersion === 'v2';
    const fresh = await this.prisma.aiAccount.findUniqueOrThrow({ where: { id: account.id } });
    const latestEquity = await this.prisma.aiEquity.findFirst({ where: { accountId: account.id }, orderBy: { date: 'desc' } });
    const equity = latestEquity?.equity ?? fresh.cash;
    let invested = latestEquity?.positionsValue ?? 0;
    const [openPositions, pendingOrders] = await Promise.all([
      this.prisma.aiPosition.findMany({ where: { accountId: account.id, status: 'open' }, select: { symbol: true } }),
      this.prisma.aiSignal.findMany({ where: { accountId: account.id, status: 'planned' } }),
    ]);
    // 아직 체결 안 된 조건부 주문도 현금과 자리를 잡아 둔다
    const reserved = pendingOrders.reduce((sum, o) => sum + (o.shares ?? 0) * (o.triggerPrice ?? o.closePrice), 0);
    let cash = Math.max(0, fresh.cash - reserved);
    invested += reserved;
    let openCount = openPositions.length + pendingOrders.length;
    const busy = new Set([...openPositions, ...pendingOrders].map((x) => x.symbol));
    const recent = await this.prisma.aiPosition.findMany({
      where: { accountId: account.id, status: 'closed' },
      orderBy: { exitDate: 'desc' },
      take: RULES_V2.lossStreak,
      select: { exitReason: true },
    });
    const riskPct = v2 ? riskPctV2(recent.map((r) => r.exitReason ?? '')) : RULES.riskPct;
    const maxNew = v2 ? RULES_V2.maxNewPerDay : RULES.maxNewPerDay;
    let newBuys = 0;

    for (const { hit, bars, daysToEarnings, vcp } of candidates) {
      const e = v2
        ? evaluateBuyV2({ setups: hit.setups, rsi: hit.rsi ?? null, bars, benchmark: spy, condition, daysToEarnings, vcp, prices: px })
        : evaluateBuy({ setups: hit.setups, rsi: hit.rsi ?? null, bars, condition, vcp, prices: px });

      let status: string = e.verdict === 'buy' ? 'planned' : e.verdict === 'hold' ? 'held' : 'watch';
      let shares: number | null = null;
      let note: string | null = null;
      if (e.verdict === 'buy' && e.stopPrice != null) {
        // 수량은 조건부 매수가 기준. 권장 비중 상한 안에서만 산다
        const entry = e.triggerPrice;
        const room = ceiling != null ? Math.max(0, (equity * ceiling) / 100 - invested) : equity;
        const sized = v2
          ? sizePositionV2({ equity, cash, entry, stop: e.stopPrice, riskPct })
          : sizePosition({ equity, cash, entry, stop: e.stopPrice });
        shares = Math.min(sized, Math.floor(room / entry));
        if (busy.has(hit.symbol)) {
          status = 'skipped';
          note = '이미 보유 중이거나 조건부 주문이 걸려 있음';
          shares = null;
        } else if (newBuys >= maxNew) {
          status = 'skipped';
          note = `하루 ${maxNew}종목까지만 삽니다`;
        } else if (v2 && openCount >= RULES_V2.maxPositions) {
          status = 'skipped';
          note = `보유 ${RULES_V2.maxPositions}종목이 꽉 차서 사지 않음`;
        } else if (shares <= 0) {
          status = 'skipped';
          note = '권장 비중 상한 또는 현금 때문에 살 수량이 없음';
        } else {
          newBuys++;
          openCount++;
          cash -= shares * entry;
          invested += shares * entry;
          busy.add(hit.symbol);
          if (v2 && riskPct < RULES_V2.riskPct) note = `최근 ${RULES_V2.lossStreak}번 연속 손절이라 위험을 ${riskPct * 100}%로 줄임`;
        }
      }

      await this.prisma.aiSignal.upsert({
        where: { accountId_date_symbol_side: { accountId: account.id, date: toDate(hit.close_date), symbol: hit.symbol, side: 'buy' } },
        create: {
          accountId: account.id,
          date: toDate(hit.close_date),
          symbol: hit.symbol,
          side: 'buy',
          setups: hit.setups,
          verdict: e.verdict,
          status,
          checks: e.checks as unknown as Prisma.InputJsonValue,
          closePrice: e.closePrice,
          triggerPrice: e.triggerPrice,
          stopPrice: e.stopPrice,
          targetPrice: e.targetPrice,
          shares,
          riskAmount: shares && e.stopPrice != null ? shares * (e.triggerPrice - e.stopPrice) : null,
          reasonKo: e.reasonKo,
          exitPlanKo: e.exitPlanKo,
          note,
        },
        update: {},
      });
    }
  }

  /**
   * 내 보유 종목을 그 계좌의 규칙으로 본다. 팔 자리면 매도 신호를 남긴다 (선택은 사용자).
   * v2는 손절가가 없으면 평단가 −8%를 손절가로 본다 (오닐 원칙).
   */
  private async myHoldingSignals(account: AiAccount, px: AiMarketRules) {
    const holdings = await this.prisma.holding.findMany({ where: { info: { market: px.market } } });
    for (const h of holdings) {
      const bars = await this.bars(h.symbol);
      const last = bars.at(-1);
      if (!last) continue;
      // 손절가를 정하지 않았으면 v2는 평단 −8%를 손절가로 본다 (호가에 맞춰 내림)
      const defaultStop = h.stopPrice == null && account.ruleVersion === 'v2';
      const stop = h.stopPrice ?? (defaultStop ? px.floor(h.avgCost * (1 - RULES_V2.maxLossPct)) : null);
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
