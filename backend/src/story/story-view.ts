import { cleanName, type GroupMove, type MarketMoves } from './market-moves.js';
import type { StoryOutput } from './market-story.job.js';

/** 이야기가 없을 때 숫자만 보여줄 업종 수 (오른 쪽, 내린 쪽 각각) */
const FALLBACK_EACH = 2;

/**
 * market_stories 한 줄 → 화면 모양 (contracts MarketStory).
 * 숫자(등락·대표 종목)는 스크립트 값만 쓰고, 이름·무슨 일·왜·출처만 Claude 값을 붙인다 (절대 규칙 2).
 */
export function storyView(row: { tradeDate: Date; moves: unknown; story: unknown }) {
  const moves = row.moves as MarketMoves;
  const story = row.story as StoryOutput | null;
  const byId = new Map<string, GroupMove>([...moves.up, ...moves.down].map((g) => [g.id, g]));
  const sector = (g: GroupMove, item?: StoryOutput['items'][number]) => ({
    id: g.id,
    name: item?.topic || g.name,
    changePct: g.changePct,
    leaders: g.leaders.map((l) => ({ ...l, name: cleanName(l.name) })),
    headline: item?.headline ?? null,
    why: item?.why ?? null,
    sources: item?.sources ?? [],
  });
  const sectors = story?.items.length
    ? story.items.filter((i) => byId.has(i.id)).map((i) => sector(byId.get(i.id)!, i))
    : [...moves.down.slice(0, FALLBACK_EACH), ...moves.up.slice(0, FALLBACK_EACH)].map((g) => sector(g));
  return {
    tradeDate: row.tradeDate.toISOString().slice(0, 10),
    index: moves.index,
    advancers: moves.advancers,
    decliners: moves.decliners,
    summary: story?.summary ?? null,
    sectors,
  };
}
