import type { VcpInfo } from '../ai/strategy.js';

interface RawVcp {
  symbol?: string;
  price?: number;
  composite_score?: number;
  rating?: string;
  valid_vcp?: boolean;
  execution_state?: string;
  distance_from_pivot_pct?: number;
  pivot_proximity?: { pivot_price?: number | null };
  vcp_pattern?: { num_contractions?: number; pivot_price?: number | null; contractions?: { low_price?: number | null }[] };
  trend_template?: { passed?: boolean; criteria_passed?: number; criteria_total?: number };
  relative_strength?: { rs_rank_estimate?: number | null };
}

/** vcp-screener 출력(results) → 종목별 VcpInfo. 피벗이 없는 줄은 뺀다. 손절 기준은 마지막 수축 저점 (breakout-trade-planner) */
export function adaptVcp(json: unknown): Map<string, VcpInfo> {
  const results = ((json as { results?: RawVcp[] } | null)?.results ?? []).filter((r) => r && typeof r.symbol === 'string');
  const out = new Map<string, VcpInfo>();
  for (const r of results) {
    const pivot = r.vcp_pattern?.pivot_price ?? r.pivot_proximity?.pivot_price;
    if (typeof pivot !== 'number' || !Number.isFinite(pivot) || pivot <= 0) continue;
    const t = r.trend_template;
    out.set(r.symbol!, {
      valid: r.valid_vcp === true,
      state: r.execution_state ?? 'Unknown',
      rating: r.rating ?? '',
      score: r.composite_score ?? 0,
      pivot,
      lastLow: r.vcp_pattern?.contractions?.at(-1)?.low_price ?? null,
      contractions: r.vcp_pattern?.num_contractions ?? 0,
      distancePct: r.distance_from_pivot_pct ?? 0,
      template: t ? { passed: t.passed === true, criteria: t.criteria_passed ?? 0, total: t.criteria_total ?? 7 } : null,
      rsRank: r.relative_strength?.rs_rank_estimate ?? null,
      close: r.price ?? pivot,
    });
  }
  return out;
}
