import { adaptBurst } from './burst.adapter.js';

describe('adaptBurst', () => {
  it('스킬 출력 한 줄 → BurstInfo. 9m_volume은 매수 트리거가 아니라 뺀다', () => {
    const [b] = adaptBurst({
      results: [
        {
          symbol: 'GTLB',
          date: '2026-12-02',
          state: 'MANUAL_REVIEW',
          rating: 'B',
          raw_setup_score: 70,
          trigger_tags: ['4pct_breakout', 'range_expansion', '9m_volume'],
          day_gain_pct: 12.9,
          volume_ratio_1d: 2.4,
          volume_ratio_20d: 3.1,
          close_location_pct: 47.9,
          prior_base_days: 4,
          risk_pct_to_stop: 8.2,
          entry_reference: 53.71,
          stop_reference: 49.29,
          soft_failure_tags: ['weak_close_location'],
          reject_reasons: [],
        },
      ],
    });
    expect(b).toMatchObject({ symbol: 'GTLB', score: 70, triggers: ['4pct_breakout', 'range_expansion'], volumeRatio: 3.1, entry: 53.71, stop: 49.29 });
  });

  it('손절 기준이 없는 줄(일봉 부족 등)은 뺀다', () => {
    expect(adaptBurst({ results: [{ symbol: 'X', date: '2026-12-02', state: 'REJECTED' }] })).toEqual([]);
    expect(adaptBurst(null)).toEqual([]);
  });
});
