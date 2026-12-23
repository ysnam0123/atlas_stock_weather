import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { ClaudeService } from '../claude/claude.service.js';
import { repoRoot } from '../common/paths.js';
import { isCommonStock } from '../jobs/kr-breadth.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SkillRunnerService } from '../skills/skill-runner.service.js';
import { krSectorKey, krSectorName } from './kr-sectors.js';
import { groupMoves, MOVE_RULES, type MarketMoves, nasdaqMoves, type NasdaqRow, type StockMove } from './market-moves.js';

export const MARKET_STORY = 'market_story';
export const MARKET_STORY_KR = 'market_story_kr';

export const NASDAQ_SCREENER = 'https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=10000&offset=0&download=true';
/** 한국 업종 등락에 넣는 종목: 보통주, 시가총액 1,000억 원 이상 */
const KR_MIN_CAP = 100e9;
const BENCHMARK = { us: { symbol: 'SPY', name: 'S&P 500' }, kr: { symbol: '069500', name: '코스피 200' } } as const;

const day = (d: Date) => d.toISOString().slice(0, 10);

export interface StoryOutput {
  summary: string;
  items: { id: string; topic: string; headline: string; why: string; sources: { title: string; url: string }[] }[];
}

const SYSTEM = `너는 Atlas의 시장 기자다. 바쁜 직장인이 "어제 시장에서 무슨 일이 있었고 왜 그랬나"를 30초 안에 알게 쓴다.
입력은 스크립트가 계산한 업종별 등락(시가총액 가중)과 업종마다 큰 종목이다. WebSearch로 그 날짜의 뉴스를 찾아 왜 움직였는지 쓴다.
검색은 업종마다 한 번, 모두 합쳐 4번 안에서 끝낸다 (그날 시장 마감 기사 하나에 여러 업종 이유가 같이 있으면 그걸 쓴다).
규칙:
- 숫자는 입력에 있는 것만 쓴다. 지어내지 않는다.
- 이유는 검색으로 확인한 사실만. 찾지 못했으면 why에 "뚜렷한 이유를 찾지 못했어요"라고 쓰고 sources는 빈 배열.
- 앞으로 오를지 내릴지 말하지 않는다. 확률, 전망, 예보 같은 말을 쓰지 않는다. 사라·팔라고 하지 않는다.
- 말투는 "~예요", "~했어요". 읽는 사람은 주식을 전혀 모른다. 전문 용어는 풀어 쓴다. 한자(美, 中 등)를 쓰지 않고 미국, 중국처럼 한글로 쓴다.
- summary: 그날 시장을 한 문장(40자 안팎).
- items: 입력의 up·down 업종 중 움직임이 크고 이야기거리가 있는 것 2~4개. id는 입력 업종 id 그대로.
  topic: 업종을 한국어로 짧게 (예: 반도체, 2차전지, 은행). 미국 업종 이름도 한국어로.
  headline: 무슨 일이었나 한 줄 (30자 안팎). why: 왜 그랬나 1~2문장 (80자 안팎). sources: 확인한 기사 1~3개 (제목, 주소).`;

const SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    items: {
      type: 'array',
      maxItems: 4,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          topic: { type: 'string' },
          headline: { type: 'string' },
          why: { type: 'string' },
          sources: {
            type: 'array',
            maxItems: 3,
            items: { type: 'object', properties: { title: { type: 'string' }, url: { type: 'string' } }, required: ['title', 'url'], additionalProperties: false },
          },
        },
        required: ['id', 'topic', 'headline', 'why', 'sources'],
        additionalProperties: false,
      },
    },
  },
  required: ['summary', 'items'],
  additionalProperties: false,
};

/**
 * 어제 시장에서 있었던 일 (2026-12-04 사용자 요청: "오늘 국장 반도체는 왜 안 좋았지?"를 홈에서 알 수 있게).
 * 1) 업종별 등락 (스크립트): 미국은 나스닥 스크리너(키 불필요) 전 종목, 한국은 kr_daily 전 종목 + DART 업종 코드
 * 2) 이유 (Claude + WebSearch, JSON 스키마 강제): 크게 움직인 업종 2~4개의 무슨 일·왜·출처
 * 장 날짜마다 한 번. Claude가 실패해도 숫자는 남아 화면에 보인다 (절대 규칙 4).
 */
@Injectable()
export class MarketStoryJob {
  private readonly logger = new Logger(MarketStoryJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly claude: ClaudeService,
    private readonly skills: SkillRunnerService,
  ) {}

  async run(market: 'us' | 'kr' = 'us') {
    const run = await this.prisma.run.create({ data: { kind: market === 'kr' ? MARKET_STORY_KR : MARKET_STORY, market } });
    const notes: string[] = [];
    try {
      const moves = market === 'kr' ? await this.krMoves(run.id, notes) : await this.usMoves(notes);
      if (!moves) throw new Error('업종 등락을 계산하지 못했어요');
      const tradeDate = new Date(`${moves.tradeDate}T00:00:00Z`);
      const existing = await this.prisma.marketStory.findUnique({ where: { market_tradeDate: { market, tradeDate } } });
      if (existing?.story) {
        notes.push(`${moves.tradeDate} 이야기는 이미 있음`);
        await this.finish(run.id, 'success', notes);
        return { runId: run.id, notes };
      }
      const movesJson = moves as unknown as Prisma.InputJsonValue;
      await this.prisma.marketStory.upsert({
        where: { market_tradeDate: { market, tradeDate } },
        create: { market, tradeDate, moves: movesJson },
        update: { moves: movesJson },
      });
      notes.push(`오른 업종 ${moves.up.length}, 내린 업종 ${moves.down.length}`);

      let status: 'success' | 'partial' = 'success';
      if (moves.up.length + moves.down.length) {
        try {
          const r = await this.claude.structuredChecked<StoryOutput>({
            system: SYSTEM,
            prompt: `${market === 'kr' ? '한국' : '미국'} 시장 ${moves.tradeDate} 장 업종 등락이에요. 왜 움직였는지 찾아 써 주세요.\n\n${JSON.stringify({ ...moves, up: moves.up.map(slim), down: moves.down.map(slim) })}`,
            schema: SCHEMA,
            tools: ['WebSearch'],
            timeoutMs: 360_000,
          }, (d) => ({ summary: d.summary, items: d.items.map((i) => ({ topic: i.topic, headline: i.headline, why: i.why })) }));
          const ids = new Set([...moves.up, ...moves.down].map((g) => g.id));
          const story = { summary: r.data.summary.trim(), items: r.data.items.filter((i) => ids.has(i.id)) };
          await this.prisma.marketStory.update({
            where: { market_tradeDate: { market, tradeDate } },
            data: {
              story: story as unknown as Prisma.InputJsonValue,
              model: r.model,
              inputTokens: r.inputTokens,
              outputTokens: r.outputTokens,
              costUsd: r.costUsd,
              createdAt: new Date(),
            },
          });
          notes.push(`이야기 ${story.items.length}개 (입력 ${r.inputTokens}, 출력 ${r.outputTokens} 토큰)`);
        } catch (err) {
          status = 'partial';
          notes.push(`Claude 실패, 숫자만 남김: ${String(err).slice(0, 200)}`);
        }
      }
      await this.finish(run.id, status, notes);
      this.logger.log(`${market} ${moves.tradeDate}: ${notes.join(' / ')}`);
      return { runId: run.id, notes };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.prisma.run.update({ where: { id: run.id }, data: { status: 'failed', finishedAt: new Date(), error: [message, ...notes].join(' / ') } });
      this.logger.error(`실패 ${run.id}: ${message}`);
      return { runId: run.id, status: 'failed', error: message };
    }
  }

  private finish(id: string, status: 'success' | 'partial', notes: string[]) {
    // 실행 기록은 다른 작업처럼 메모를 error 칸에 남긴다
    return this.prisma.run.update({ where: { id }, data: { status, finishedAt: new Date(), error: notes.join(' / ') || null } });
  }

  /** 미국: 나스닥 스크리너 한 번. 종목 업종(sector·industry)도 symbols에 저장한다 */
  private async usMoves(notes: string[]): Promise<MarketMoves | null> {
    const res = await fetch(NASDAQ_SCREENER, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`나스닥 스크리너 ${res.status}`);
    const rows = ((await res.json()) as { data?: { rows?: NasdaqRow[] } }).data?.rows ?? [];
    if (!rows.length) throw new Error('나스닥 스크리너가 빈 목록을 줬어요');
    const tagged = rows.filter((r) => r.sector || r.industry);
    await this.prisma.$executeRaw`
      UPDATE symbols SET sector = NULLIF(x.s, ''), industry = NULLIF(x.i, '')
      FROM unnest(${tagged.map((r) => r.symbol.trim())}::text[], ${tagged.map((r) => r.sector)}::text[], ${tagged.map((r) => r.industry)}::text[]) AS x(sym, s, i)
      WHERE symbols.symbol = x.sym AND symbols.market = 'us'`;
    notes.push(`나스닥 스크리너 ${rows.length}종목`);
    // 스크리너 등락은 마지막 정규장 기준이다. 장 날짜는 비교 지수(SPY) 마지막 일봉으로 정한다
    const index = await this.indexMove('us');
    if (!index) return null;
    const stocks = nasdaqMoves(rows);
    return { market: 'us', tradeDate: index.date, index: index.move, ...groupMoves(stocks, MOVE_RULES.us) };
  }

  /** 한국: kr_daily 마지막 날 전 종목. 업종 코드가 없는 종목만 DART에서 받아 symbols에 저장한다 */
  private async krMoves(runId: string, notes: string[]): Promise<MarketMoves | null> {
    const last = await this.prisma.krDaily.findFirst({ orderBy: { date: 'desc' }, select: { date: true } });
    if (!last) return null;
    const rows = (await this.prisma.krDaily.findMany({ where: { date: last.date }, select: { symbol: true, name: true, close: true, change: true, marketCap: true } })).filter(
      (r) => isCommonStock(r.symbol, r.name) && (r.marketCap ?? 0) >= KR_MIN_CAP && r.change != null,
    );
    const symbols = rows.map((r) => r.symbol);
    const known = new Map(
      (await this.prisma.symbol.findMany({ where: { symbol: { in: symbols }, market: 'kr', industry: { not: null } }, select: { symbol: true, industry: true } })).map((s) => [s.symbol, s.industry!]),
    );
    const need = symbols.filter((s) => !known.has(s));
    if (need.length) {
      try {
        const dir = join(repoRoot(), 'reports', runId, 'kr-sectors');
        await mkdir(dir, { recursive: true });
        await writeFile(join(dir, 'symbols.txt'), need.join('\n'));
        const result = await this.skills.run(runId, 'kr-sectors');
        if (result.status !== 'success') throw new Error(result.error ?? 'kr-sectors 실패');
        const codes = ((result.json as { codes?: Record<string, string> }).codes ?? {}) as Record<string, string>;
        const pairs = Object.entries(codes);
        if (pairs.length) {
          await this.prisma.$executeRaw`
            UPDATE symbols SET industry = x.c, sector = left(x.c, 2)
            FROM unnest(${pairs.map((p) => p[0])}::text[], ${pairs.map((p) => p[1])}::text[]) AS x(sym, c)
            WHERE symbols.symbol = x.sym AND symbols.market = 'kr'`;
          for (const [s, c] of pairs) known.set(s, c);
        }
        notes.push(`DART 업종 코드 ${pairs.length}/${need.length}종목 새로 받음`);
      } catch (err) {
        notes.push(`DART 업종 코드 일부 실패: ${String(err).slice(0, 150)}`);
      }
    }
    const stocks: StockMove[] = [];
    for (const r of rows) {
      const key = krSectorKey(known.get(r.symbol));
      const base = r.close - (r.change ?? 0);
      if (!key || !(base > 0)) continue;
      stocks.push({ symbol: r.symbol, name: r.name, group: key, changePct: ((r.change ?? 0) / base) * 100, marketCap: r.marketCap ?? 0 });
    }
    const date = day(last.date);
    const index = await this.indexMove('kr', last.date);
    return { market: 'kr', tradeDate: date, index: index?.move ?? null, ...groupMoves(stocks, MOVE_RULES.kr, krSectorName) };
  }

  /** 비교 지수 하루 등락. upTo가 있으면 그 날짜까지 (한국 지수는 야후라 KRX 자료보다 하루 앞설 수 있다) */
  private async indexMove(market: 'us' | 'kr', upTo?: Date) {
    const b = BENCHMARK[market];
    const bars = await this.prisma.priceBar.findMany({
      where: { symbol: b.symbol, ...(upTo ? { date: { lte: upTo } } : {}) },
      orderBy: { date: 'desc' },
      take: 2,
    });
    if (bars.length < 2) return null;
    return { date: day(bars[0].date), move: { name: b.name, changePct: Math.round((bars[0].close / bars[1].close - 1) * 10000) / 100 } };
  }
}

/** Claude 입력은 이름·등락·큰 종목만 (시가총액 숫자는 빼서 토큰을 아낀다) */
const slim = (g: MarketMoves['up'][number]) => ({ id: g.id, name: g.name, changePct: g.changePct, count: g.count, leaders: g.leaders });
