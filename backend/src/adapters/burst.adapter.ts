import type { BurstInfo } from '../ai/strategy.js';

interface RawBurst {
  symbol?: string;
  date?: string;
  state?: string;
  rating?: string;
  raw_setup_score?: number;
  trigger_tags?: string[];
  day_gain_pct?: number;
  volume_ratio_1d?: number;
  volume_ratio_20d?: number;
  close_location_pct?: number;
  prior_base_days?: number;
  risk_pct_to_stop?: number;
  entry_reference?: number;
  stop_reference?: number;
  soft_failure_tags?: string[];
  reject_reasons?: string[];
}

/** stockbee 모멘텀 버스트 출력(scripts/skills/burst_local.py) → 종목별 BurstInfo. 손절 기준이 없는 줄은 뺀다 */
export function adaptBurst(json: unknown): BurstInfo[] {
  const results = (json as { results?: RawBurst[] } | null)?.results ?? [];
  const out: BurstInfo[] = [];
  for (const r of results) {
    if (!r || typeof r.symbol !== 'string' || !r.date || !(Number(r.entry_reference) > 0) || !(Number(r.stop_reference) > 0)) continue;
    out.push({
      symbol: r.symbol,
      date: r.date,
      state: r.state ?? 'REJECTED',
      rating: r.rating ?? 'Reject',
      score: r.raw_setup_score ?? 0,
      triggers: (r.trigger_tags ?? []).filter((t) => t !== '9m_volume'),
      dayGainPct: r.day_gain_pct ?? 0,
      volumeRatio: Math.max(r.volume_ratio_1d ?? 0, r.volume_ratio_20d ?? 0),
      closeLocationPct: r.close_location_pct ?? 0,
      baseDays: r.prior_base_days ?? 0,
      riskPctToStop: r.risk_pct_to_stop ?? 0,
      entry: r.entry_reference!,
      stop: r.stop_reference!,
      failures: r.soft_failure_tags ?? [],
      rejects: r.reject_reasons ?? [],
    });
  }
  return out;
}
