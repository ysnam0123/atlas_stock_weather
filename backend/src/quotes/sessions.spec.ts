import { sessionAt, windowsOf } from './sessions.js';

// 토스 장 운영 정보 실제 응답 모양 (2026-12-01)
const US = {
  today: {
    date: '2026-12-01',
    dayMarket: { startTime: '2026-12-01T10:00:00.000+09:00', endTime: '2026-12-01T18:00:00.000+09:00' },
    preMarket: { startTime: '2026-12-01T18:00:00.000+09:00', endTime: '2026-12-01T23:30:00.000+09:00' },
    regularMarket: { startTime: '2026-12-01T23:30:00.000+09:00', endTime: '2026-12-02T06:00:00.000+09:00' },
    afterMarket: { startTime: '2026-12-02T06:00:00.000+09:00', endTime: '2026-12-02T09:50:00.000+09:00' },
  },
};
const KR = {
  today: {
    date: '2026-12-01',
    integrated: {
      preMarket: { startTime: '2026-12-01T08:00:00.000+09:00', endTime: '2026-12-01T09:00:00.000+09:00' },
      regularMarket: { startTime: '2026-12-01T09:00:00.000+09:00', endTime: '2026-12-01T15:30:00.000+09:00' },
      afterMarket: { startTime: '2026-12-01T15:30:00.000+09:00', endTime: '2026-12-01T20:00:00.000+09:00' },
    },
  },
};
const at = (s: string) => Date.parse(s);

describe('sessionAt', () => {
  it('미국: 한국 낮은 주간거래, 저녁은 프리마켓, 밤은 정규장', () => {
    const w = windowsOf(US);
    expect(sessionAt(w, at('2026-12-01T14:00:00+09:00'))).toBe('day');
    expect(sessionAt(w, at('2026-12-01T20:00:00+09:00'))).toBe('pre');
    expect(sessionAt(w, at('2026-12-02T01:00:00+09:00'))).toBe('regular');
    expect(sessionAt(w, at('2026-12-02T07:00:00+09:00'))).toBe('after');
  });

  it('한국: integrated 아래 시간대를 읽고, 15:30 마감 체결은 정규장', () => {
    const w = windowsOf(KR);
    expect(sessionAt(w, at('2026-12-01T08:30:00+09:00'))).toBe('pre');
    expect(sessionAt(w, at('2026-12-01T15:30:00+09:00'))).toBe('regular');
    expect(sessionAt(w, at('2026-12-01T19:59:59+09:00'))).toBe('after');
    expect(sessionAt(w, at('2026-12-01T21:00:00+09:00'))).toBeNull();
  });

  it('장 운영 정보가 없거나 깨지면 시간대 없음', () => {
    expect(windowsOf(null)).toEqual([]);
    expect(windowsOf({ today: { preMarket: { startTime: 'x' } } })).toEqual([]);
  });
});
