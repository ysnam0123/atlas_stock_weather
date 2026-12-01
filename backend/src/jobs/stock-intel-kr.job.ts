import { Injectable, Logger } from '@nestjs/common';
import { adaptKrDisclosures, adaptKrEarnings, adaptKrInsider, type KrNewsRow } from '../adapters/kr-intel.adapter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SkillRunnerService } from '../skills/skill-runner.service.js';

export const STOCK_INTEL_KR = 'stock_intel_kr';

const KR_ONLY = { info: { market: 'kr' as const } };

/**
 * 한국 종목 소식 (Phase 9 A4, 평일 저녁 한 번). 내 한국 보유·관심 종목만.
 * 1) DART 공시 (trader-kr-news)  2) 분기 실적 (trader-kr-earnings)  3) 임원·주요주주 보고 (trader-kr-insider)
 * 공시 제목은 원래 한국어라 Claude 번역을 쓰지 않는다. 단계 하나가 실패해도 나머지는 계속한다 (절대 규칙 4).
 */
@Injectable()
export class StockIntelKrJob {
  private readonly logger = new Logger(StockIntelKrJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly skills: SkillRunnerService,
  ) {}

  async run() {
    const run = await this.prisma.run.create({ data: { kind: STOCK_INTEL_KR, market: 'kr' } });
    const notes: string[] = [];
    let failed = 0;
    const step = async (name: string, fn: () => Promise<string>) => {
      try {
        notes.push(await fn());
      } catch (err) {
        failed++;
        notes.push(`${name} 실패: ${String(err).slice(0, 160)}`);
        this.logger.warn(`${name} 실패: ${String(err)}`);
      }
    };

    const [h, w] = await Promise.all([
      this.prisma.holding.findMany({ where: KR_ONLY, select: { symbol: true, info: { select: { type: true } } } }),
      this.prisma.watchItem.findMany({ where: KR_ONLY, select: { symbol: true, info: { select: { type: true } } } }),
    ]);
    const tracked = new Map([...h, ...w].map((x) => [x.symbol, x.info.type]));
    const symbols = [...tracked.keys()];

    if (!process.env.DART_API_KEY) {
      failed = 3;
      notes.push('DART_API_KEY가 없어요 (.env)');
    } else if (symbols.length) {
      const save = async (rows: KrNewsRow[]) => (await this.prisma.newsItem.createMany({ data: rows, skipDuplicates: true })).count;

      await step('공시', async () => {
        const r = await this.skills.run(run.id, 'trader-kr-news', {}, symbols);
        if (r.status !== 'success') throw new Error(r.error ?? '스킬 실패');
        const rows = adaptKrDisclosures(r.json);
        return `공시 ${rows.length}건 중 새로 ${await save(rows)}건`;
      });

      // ETF는 DART에 분기 재무제표가 없다
      const stocks = symbols.filter((s) => tracked.get(s) === 'stock');
      if (stocks.length) {
        await step('실적', async () => {
          const r = await this.skills.run(run.id, 'trader-kr-earnings', {}, stocks);
          if (r.status !== 'success') throw new Error(r.error ?? '스킬 실패');
          const rows = adaptKrEarnings(r.json);
          const bySymbol = [...new Set(rows.map((x) => x.symbol))];
          await this.prisma.$transaction([
            this.prisma.earningsFact.deleteMany({ where: { symbol: { in: bySymbol } } }),
            this.prisma.earningsFact.createMany({ data: rows }),
          ]);
          return `분기 실적 ${bySymbol.length}종목 ${rows.length}분기`;
        });
      }

      await step('임원·주요주주', async () => {
        const r = await this.skills.run(run.id, 'trader-kr-insider', {}, symbols);
        if (r.status !== 'success') throw new Error(r.error ?? '스킬 실패');
        const rows = adaptKrInsider(r.json);
        return `임원·주요주주 보고 ${rows.length}건 중 새로 ${await save(rows)}건`;
      });
    } else {
      notes.push('한국 보유·관심 종목 없음');
    }

    const status = failed === 0 ? 'success' : failed >= 3 ? 'failed' : 'partial';
    await this.prisma.run.update({ where: { id: run.id }, data: { status, finishedAt: new Date(), error: notes.join(' / ') } });
    this.logger.log(`끝 ${run.id} ${status}: ${notes.join(' / ')}`);
    return { runId: run.id, status, notes };
  }
}
