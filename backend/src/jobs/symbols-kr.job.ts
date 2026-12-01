import { Injectable, Logger } from '@nestjs/common';
import { adaptTossListed, type TossListedStock } from '../adapters/symbols.adapter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TossClient } from '../quotes/toss.client.js';

export const SYMBOLS_KR = 'symbols_kr';

const CHUNK = 2000;
/** 종목 정보(영문명) 한 번 호출에 넣을 수 있는 종목 수 */
const INFO_BATCH = 200;
/** 토스 종목 그룹 초당 한도에 여유를 둔다 */
const GAP_MS = 350;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 한국 종목 목록 (Phase 9 A2): 토스 전 종목(코스피·코스닥의 주식·ETF)을 symbols에 market=kr로 넣는다.
 * 이름은 원래 한글이라 번역이 필요 없다. 영문명(검색용)은 종목 정보에서 붙이고, 실패하면 한글명만으로 계속한다.
 * 사용자 별칭(aliases)은 덮어쓰지 않는다.
 */
@Injectable()
export class SymbolsKrJob {
  private readonly logger = new Logger(SymbolsKrJob.name);
  private readonly toss = new TossClient();

  constructor(private readonly prisma: PrismaService) {}

  async run() {
    const run = await this.prisma.run.create({ data: { kind: SYMBOLS_KR, market: 'kr' } });
    try {
      if (!TossClient.configured()) throw new Error('토스 키가 없어요 (.env TOSS_CLIENT_ID, TOSS_CLIENT_SECRET)');
      const listed: { exchange: 'KOSPI' | 'KOSDAQ'; rows: TossListedStock[] }[] = [];
      for (const exchange of ['KOSPI', 'KOSDAQ'] as const) {
        for (const securityType of ['STOCK', 'ETF']) {
          const rows = await this.toss.get<TossListedStock[]>('/api/v1/stocks/all', { market: exchange, securityType });
          listed.push({ exchange, rows: rows ?? [] });
          await sleep(1_100); // 전 종목 목록은 초당 1번
        }
      }

      const symbols = listed.flatMap((l) => l.rows.map((r) => r.symbol));
      const englishName = new Map<string, string>();
      let infoError: string | null = null;
      try {
        for (let i = 0; i < symbols.length; i += INFO_BATCH) {
          const info = await this.toss.get<{ symbol: string; englishName?: string | null }[]>('/api/v1/stocks', {
            symbols: symbols.slice(i, i + INFO_BATCH).join(','),
          });
          for (const r of info ?? []) if (r.englishName) englishName.set(r.symbol, r.englishName);
          await sleep(GAP_MS);
        }
      } catch (err) {
        infoError = err instanceof Error ? err.message : String(err);
        this.logger.warn(`영문명 실패, 한글명만 넣음: ${infoError}`);
      }

      const all = listed.flatMap((l) => adaptTossListed(l.rows, l.exchange, englishName));
      for (let i = 0; i < all.length; i += CHUNK) {
        const chunk = all.slice(i, i + CHUNK);
        await this.prisma.$executeRaw`
          INSERT INTO symbols (symbol, market, exchange, "nameEn", "nameKo", type, aliases, "updatedAt")
          SELECT s, 'kr'::"Market", e, n, k, t::"SymbolType", '{}', now()
          FROM unnest(
            ${chunk.map((r) => r.symbol)}::text[],
            ${chunk.map((r) => r.exchange)}::text[],
            ${chunk.map((r) => r.nameEn)}::text[],
            ${chunk.map((r) => r.nameKo)}::text[],
            ${chunk.map((r) => r.type)}::text[]
          ) AS x(s, e, n, k, t)
          ON CONFLICT (symbol) DO UPDATE SET
            market = EXCLUDED.market,
            exchange = EXCLUDED.exchange,
            "nameEn" = EXCLUDED."nameEn",
            "nameKo" = EXCLUDED."nameKo",
            type = EXCLUDED.type,
            "updatedAt" = now()`;
      }

      const summary = {
        symbols: all.length,
        kospi: all.filter((r) => r.exchange === 'KOSPI').length,
        kosdaq: all.filter((r) => r.exchange === 'KOSDAQ').length,
        etf: all.filter((r) => r.type === 'etf').length,
        withEnglishName: englishName.size,
        infoError,
      };
      await this.prisma.run.update({
        where: { id: run.id },
        data: { status: infoError ? 'partial' : 'success', finishedAt: new Date(), error: infoError },
      });
      this.logger.log(`끝 ${run.id} ${JSON.stringify(summary)}`);
      return { runId: run.id, ...summary };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.prisma.run.update({ where: { id: run.id }, data: { status: 'failed', finishedAt: new Date(), error: message } });
      this.logger.error(`실패 ${run.id}: ${message}`);
      return { runId: run.id, status: 'failed', error: message };
    }
  }
}
