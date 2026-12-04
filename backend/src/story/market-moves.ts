// 어제 시장에서 있었던 일 1단계: 업종별 등락 (결정론적 계산, 절대 규칙 2). 이유는 2단계에서 Claude가 찾는다.

export interface StockMove {
  symbol: string;
  name: string;
  /** 업종 묶음 키 (미국 industry, 한국 KSIC 앞 2자리) */
  group: string;
  /** 하루 등락률 % */
  changePct: number;
  marketCap: number;
}

export interface GroupMove {
  /** 업종 묶음 키 */
  id: string;
  /** 화면·Claude에 넘길 이름 (미국은 영문 industry 그대로, 한국은 KSIC 이름) */
  name: string;
  /** 시가총액 가중 등락률 % */
  changePct: number;
  count: number;
  marketCap: number;
  /** 시가총액 큰 순 3개 */
  leaders: { symbol: string; name: string; changePct: number }[];
}

export interface MarketMoves {
  market: 'us' | 'kr';
  tradeDate: string;
  /** 비교 지수 (S&P 500 SPY, 코스피 200 KODEX 200) 하루 등락 */
  index: { name: string; changePct: number } | null;
  /** 판단한 종목 중 오른·내린 수 */
  advancers: number;
  decliners: number;
  /** 시가총액 가중 등락이 가장 큰 업종 (오른 쪽, 내린 쪽 각각 몇 개) */
  up: GroupMove[];
  down: GroupMove[];
}

export interface MoveRules {
  /** 업종으로 보려면 종목이 이만큼 있어야 한다 */
  minCount: number;
  /** 업종 시가총액 합이 이만큼은 돼야 한다 (작은 업종의 한두 종목 급등락은 시장 이야기가 아니다) */
  minGroupCap: number;
  /** 오른·내린 쪽 각각 몇 개 */
  top: number;
}

/** 시장마다 기준. 미국 달러, 한국 원 */
export const MOVE_RULES: Record<'us' | 'kr', MoveRules> = {
  us: { minCount: 5, minGroupCap: 100e9, top: 3 },
  kr: { minCount: 3, minGroupCap: 5e12, top: 3 },
};

/**
 * 업종별 시가총액 가중 등락. 오른 업종은 +0.3% 넘는 것만, 내린 업종은 −0.3% 아래만 (거의 안 움직인 업종은 이야기거리가 아니다).
 * 이름은 nameOf(그룹 키)로 붙인다.
 */
export function groupMoves(stocks: StockMove[], rules: MoveRules, nameOf: (id: string) => string = (id) => id) {
  const groups = new Map<string, StockMove[]>();
  for (const s of stocks) {
    if (!Number.isFinite(s.changePct) || !(s.marketCap > 0)) continue;
    const list = groups.get(s.group);
    if (list) list.push(s);
    else groups.set(s.group, [s]);
  }
  const moves: GroupMove[] = [];
  for (const [id, list] of groups) {
    const cap = list.reduce((a, s) => a + s.marketCap, 0);
    if (list.length < rules.minCount || cap < rules.minGroupCap) continue;
    const changePct = list.reduce((a, s) => a + s.changePct * s.marketCap, 0) / cap;
    const leaders = [...list]
      .sort((a, b) => b.marketCap - a.marketCap)
      .slice(0, 3)
      .map((s) => ({ symbol: s.symbol, name: s.name, changePct: round2(s.changePct) }));
    moves.push({ id, name: nameOf(id), changePct: round2(changePct), count: list.length, marketCap: cap, leaders });
  }
  const up = moves.filter((m) => m.changePct > 0.3).sort((a, b) => b.changePct - a.changePct).slice(0, rules.top);
  const down = moves.filter((m) => m.changePct < -0.3).sort((a, b) => a.changePct - b.changePct).slice(0, rules.top);
  const valid = stocks.filter((s) => Number.isFinite(s.changePct));
  return {
    up,
    down,
    advancers: valid.filter((s) => s.changePct > 0).length,
    decliners: valid.filter((s) => s.changePct < 0).length,
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** 나스닥 스크리너 한 줄 (api.nasdaq.com/api/screener/stocks) */
export interface NasdaqRow {
  symbol: string;
  name: string;
  pctchange: string;
  marketCap: string;
  sector: string;
  industry: string;
}

/** 나스닥 스크리너 → 종목 등락. 시가총액 20억 달러 미만과 업종이 빈 종목은 뺀다 (소형주 급등락은 시장 이야기가 아니다) */
export function nasdaqMoves(rows: NasdaqRow[], minCap = 2e9): StockMove[] {
  const out: StockMove[] = [];
  for (const r of rows) {
    const cap = Number(r.marketCap);
    const pct = Number(String(r.pctchange).replace('%', ''));
    if (!r.industry || !(cap >= minCap) || !Number.isFinite(pct)) continue;
    out.push({ symbol: r.symbol.trim(), name: cleanName(r.name), group: r.industry, changePct: pct, marketCap: cap });
  }
  return out;
}

/** "Agilent Technologies Inc. Common Stock" → "Agilent Technologies Inc." */
export const cleanName = (name: string) =>
  name
    .replace(/\s+(Class [A-C] )?(Common Stock|Ordinary Shares|Common Shares|American Depositary Shares|Depositary Shares)\b.*$/i, '')
    .trim();
