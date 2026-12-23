import { Injectable, Logger } from '@nestjs/common';
import { ClaudeService } from '../claude/claude.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CrewService, type League } from './crew.service.js';
import { closeAt, INDEX_SYM } from './engine.js';
import { type ClaudeRule, CREW, MARKET, type Market, member } from './roster.js';
import { sectorGroup } from './sector-groups.js';

export const OWL = 'owl_daily';
export const OWL_KR = 'owl_daily_kr';

/** 한 번에 읽히는 후보 수. 토큰을 아끼려고 묶는다 */
const MAX_CANDIDATES = 24;
const MAX_BUYS = 3;

interface Output {
  buys: { symbol: string; why: string }[];
  sells: { symbol: string; why: string }[];
  note: string;
}

const SYSTEM = `너는 Atlas의 AI 모의 투자자 "부엉이"다. 규칙대로만 움직이는 다른 동물들의 추천과 어제 시장 소식을 읽고, 모의 계좌로 무엇을 살지 스스로 판단한다. 진짜 돈이 아니라 모의 계좌다.
입력 JSON: 시장 상태, 어제 시장 소식, 동물들의 최근 성적, 후보 종목(추천한 동물과 숫자), 내가 모의로 들고 있는 종목.
판단하는 법:
- 후보에 있는 종목만 산다. 하루에 많아야 ${MAX_BUYS}개. 마땅한 게 없으면 안 사도 된다. 안 사는 것도 좋은 판단이다.
- 한 업종에 몰지 않는다. 소식으로 하루 튄 종목은 그 소식이 오래갈 이유가 있을 때만 산다.
- 시장이 비(약한 상태)면 더 까다롭게 고른다.
- 들고 있는 종목은 산 이유가 사라졌을 때만 판다. −8% 손절은 따로 자동으로 한다.
쓰는 법:
- 읽는 사람은 주식을 전혀 모른다. 전문 용어를 쓰지 않는다. 한자를 쓰지 않는다. "~해요"체.
- why: 산(판) 이유 한 문장, 60자 안팎. 입력에 있는 숫자와 사실만.
- note: 오늘 어떤 생각을 했는지 두 문장, 100자 안팎.
- 앞으로 오를지 내릴지 말하지 않는다. 확률, 전망, 예보 같은 말을 쓰지 않는다. 읽는 사람에게 사라·팔라고 하지 않는다. 내 모의 계좌 이야기만 한다.`;

const item = { type: 'object', properties: { symbol: { type: 'string' }, why: { type: 'string' } }, required: ['symbol', 'why'], additionalProperties: false };
const SCHEMA = {
  type: 'object',
  properties: { buys: { type: 'array', items: item }, sells: { type: 'array', items: item }, note: { type: 'string' } },
  required: ['buys', 'sells', 'note'],
  additionalProperties: false,
};

/** 부엉이: 하루 한 번 Claude가 다른 AI들의 추천을 읽고 고른다. 웹 검색은 하지 않는다 (이미 받아 둔 시장 소식을 쓴다) */
@Injectable()
export class OwlJob {
  private readonly logger = new Logger(OwlJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly claude: ClaudeService,
    private readonly crew: CrewService,
  ) {}

  async run(market: Market) {
    const run = await this.prisma.run.create({ data: { kind: market === 'kr' ? OWL_KR : OWL, market } });
    const finish = (status: 'success' | 'failed', error: string) => this.prisma.run.update({ where: { id: run.id }, data: { status, finishedAt: new Date(), error } });
    try {
      const lg = await this.crew.league(market);
      const date = lg.p.dates.at(-1)!;
      const tradeDate = new Date(`${date}T00:00:00Z`);
      if (lg.rows.some((r) => r.tradeDate.getTime() === tradeDate.getTime())) {
        await finish('success', `${date} 판단은 이미 있음`);
        return { runId: run.id, message: '이미 있음' };
      }
      const input = await this.input(lg, tradeDate);
      const r = await this.claude.structuredChecked<Output>({ system: SYSTEM, prompt: JSON.stringify(input.prompt), schema: SCHEMA }, (d) => d);
      // 후보에 없는 종목, 들고 있지 않은 종목은 버린다
      // 개수는 여기서 자른다. 스키마에 maxItems를 두면 못 맞췄을 때 한 턴 더 돌다 턴 상한에 걸린다 (2026-12-23)
      const buys = r.data.buys.filter((b) => input.candidates.has(b.symbol)).slice(0, MAX_BUYS);
      const sells = r.data.sells.filter((b) => input.held.has(b.symbol));
      await this.prisma.crewCall.create({
        data: { market, tradeDate, buys: buys as unknown as Prisma.InputJsonValue, sells: sells as unknown as Prisma.InputJsonValue, note: r.data.note.trim(), model: r.model, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: r.costUsd },
      });
      const message = `${date} 매수 ${buys.length}, 매도 ${sells.length} (입력 ${r.inputTokens}, 출력 ${r.outputTokens} 토큰)`;
      await finish('success', message);
      this.logger.log(`${market} ${message}`);
      return { runId: run.id, message };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await finish('failed', message.slice(0, 500));
      this.logger.error(`실패 ${market}: ${message}`);
      return { runId: run.id, message };
    }
  }

  private async input(lg: League, tradeDate: Date) {
    const { p, sims } = lg;
    const market = p.market;
    const D = p.dates.length;
    const t = D - 1;
    // 자리가 없거나 시장 때문에 쉬는 AI의 후보도 넣는다. 살지는 부엉이가 정한다
    const found = new Map<number, string[]>();
    for (const m of CREW) {
      const s = sims.get(m.id);
      if (m.rule.kind === 'index' || m.rule.kind === 'claude') continue;
      const list = m.rule.kind === 'swing' ? p.cands[m.rule.entry][t].filter((c) => c.value20 >= MARKET[market].sizes.large).slice(0, 7).map((c) => c.sym) : (s?.plan.buys.slice(0, 5).map((b) => b.sym) ?? []);
      for (const sym of list) found.set(sym, [...(found.get(sym) ?? []), `${m.name}: ${this.crew.why(lg, m, sym, t)}`]);
    }
    const owl = sims.get('owl');
    const rule = member('owl')!.rule as ClaudeRule;
    const held = new Map((owl?.open ?? []).filter((x) => x.sym !== INDEX_SYM).map((x) => [p.symbols[x.sym], x]));
    const list = [...found].filter(([sym]) => !held.has(p.symbols[sym])).sort((a, b) => b[1].length - a[1].length).slice(0, MAX_CANDIDATES);
    const symbols = [...list.map(([sym]) => p.symbols[sym]), ...held.keys()];
    const industry = new Map((await this.prisma.symbol.findMany({ where: { symbol: { in: symbols } }, select: { symbol: true, industry: true } })).map((x) => [x.symbol, x.industry]));
    const change = (sym: number, n: number) => round((closeAt(p, sym, t) / closeAt(p, sym, t - n) - 1) * 100);
    const facts = (sym: number) => ({ symbol: p.symbols[sym], name: p.names[sym], sector: sectorGroup(market, p.symbols[sym], p.names[sym], industry.get(p.symbols[sym])), d1: change(sym, 1), w1: change(sym, 5), m1: change(sym, 21), m3: change(sym, 63), y1: change(sym, 252) });
    const story = (await this.prisma.marketStory.findUnique({ where: { market_tradeDate: { market, tradeDate } } }))?.story as { summary: string; items: { topic: string; headline: string; why: string }[] } | null | undefined;
    const month = (id: string) => {
      const eq = sims.get(id as never)?.equity;
      return eq && eq.length > 21 ? round((eq[eq.length - 1] / eq[eq.length - 22] - 1) * 100) : null;
    };
    return {
      candidates: new Set(list.map(([sym]) => p.symbols[sym])),
      held: new Set(held.keys()),
      prompt: {
        market: market === 'kr' ? '한국' : '미국',
        date: p.dates[t],
        weather: ['모름', '비 (약함)', '흐림', '맑음 (강함)'][p.weather[t]],
        risingStocksPct: round(p.breadth[t] * 100),
        indexChange: { d1: round((p.benchmark[t] / p.benchmark[t - 1] - 1) * 100), m1: round((p.benchmark[t] / p.benchmark[t - 21] - 1) * 100) },
        news: story ? { summary: story.summary, items: story.items.map((i) => ({ topic: i.topic, headline: i.headline, why: i.why })) } : null,
        animals: CREW.filter((m) => m.id !== 'owl').map((m) => ({ name: m.name, style: m.line, lastMonthPct: month(m.id) })),
        candidates: list.map(([sym, by]) => ({ ...facts(sym), by })),
        holdings: [...held.values()].map((x) => ({ ...facts(x.sym), boughtOn: p.dates[x.entryDay], returnPct: round(x.ret * 100), boughtBecause: lg.calls.get(p.dates[x.entryDay - 1])?.why.get(x.sym) ?? null })),
        freeSlots: rule.slots - held.size,
      },
    };
  }
}

const round = (n: number) => Math.round(n * 10) / 10;
