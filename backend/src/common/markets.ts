import type { PrismaService } from '../prisma/prisma.service.js';

/**
 * 보유·관심 종목 중 미국 것만. 총 투자금·AI 대결의 내 성적은 달러 기준이고, SEC·FMP·프리마켓은 미국 데이터라
 * 한국 종목(원)이 섞이면 안 된다 (Phase 9 A2). 한국 쪽은 해당 단계에서 따로 붙인다.
 */
export const US_ONLY = { info: { market: 'us' as const } };

/** 매매 기록은 symbols와 관계가 없어서, 매매한 종목 중 한국 종목 코드를 따로 찾는다 (실현 손익에서 빼려고) */
export async function krTradedSymbols(prisma: PrismaService): Promise<string[]> {
  const traded = await prisma.trade.findMany({ distinct: ['symbol'], select: { symbol: true } });
  if (!traded.length) return [];
  const kr = await prisma.symbol.findMany({
    where: { market: 'kr', symbol: { in: traded.map((t) => t.symbol) } },
    select: { symbol: true },
  });
  return kr.map((s) => s.symbol);
}
