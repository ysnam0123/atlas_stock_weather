import { krxPendingDays } from './krx-days.js';

// KST 벽시계 → Date
const kst = (s: string) => new Date(`${s}+09:00`);

describe('krxPendingDays', () => {
  it('08:30 전에는 그저께까지만 (어제 자료는 아직 없다)', () => {
    // 2026-12-02(수) 08:00 → 12-01(화) 자료는 아직
    expect(krxPendingDays(kst('2026-12-02T08:00:00'), new Set(), 3)).toEqual(['2026-11-30']);
  });

  it('08:30 이후에는 어제까지, 주말은 건너뛴다', () => {
    expect(krxPendingDays(kst('2026-12-02T09:00:00'), new Set(), 5)).toEqual(['2026-11-27', '2026-11-30', '2026-12-01']);
  });

  it('이미 받은 날(휴장일 포함)은 빼고 오래된 날부터', () => {
    const known = new Set(['2026-11-30']);
    expect(krxPendingDays(kst('2026-12-02T09:00:00'), known, 5)).toEqual(['2026-11-27', '2026-12-01']);
  });

  it('월요일 아침엔 금요일 자료까지', () => {
    expect(krxPendingDays(kst('2026-12-07T09:00:00'), new Set(), 3)).toEqual(['2026-12-04']);
  });
});
