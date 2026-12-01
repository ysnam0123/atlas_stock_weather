/** packages/contracts의 QuoteSession과 같다 (백엔드는 rootDir 제약으로 contracts를 직접 import하지 않는다) */
export type QuoteSession = 'day' | 'pre' | 'regular' | 'after';

export interface Window {
  session: QuoteSession;
  start: number;
  end: number;
}

interface Span {
  startTime?: string;
  endTime?: string;
}

/** 토스 장 운영 정보 하루치. 미국은 바로 아래에, 한국은 integrated 아래에 시간대가 있다 */
interface CalendarDay {
  dayMarket?: Span;
  preMarket?: Span;
  regularMarket?: Span;
  afterMarket?: Span;
  integrated?: { preMarket?: Span; regularMarket?: Span; afterMarket?: Span };
}

export interface MarketCalendar {
  previousBusinessDay?: CalendarDay;
  today?: CalendarDay;
  nextBusinessDay?: CalendarDay;
}

const KEYS: [keyof Omit<CalendarDay, 'integrated'>, QuoteSession][] = [
  ['dayMarket', 'day'],
  ['preMarket', 'pre'],
  ['regularMarket', 'regular'],
  ['afterMarket', 'after'],
];

/** 장 운영 정보(전 거래일·오늘·다음 거래일)를 시간대 목록으로 편다. 휴장일이면 today가 없을 수 있다 */
export function windowsOf(cal: MarketCalendar | null | undefined): Window[] {
  const out: Window[] = [];
  for (const day of [cal?.previousBusinessDay, cal?.today, cal?.nextBusinessDay]) {
    const spans = day?.integrated ?? day;
    for (const [key, session] of KEYS) {
      const s = (spans as CalendarDay | undefined)?.[key];
      const start = Date.parse(s?.startTime ?? '');
      const end = Date.parse(s?.endTime ?? '');
      if (Number.isFinite(start) && Number.isFinite(end)) out.push({ session, start, end });
    }
  }
  return out;
}

/** 시각 t(ms)가 속한 시간대. 끝 시각은 포함한다 (마감 단일가 체결이 끝 시각에 찍힌다) */
export function sessionAt(windows: Window[], t: number): QuoteSession | null {
  return windows.find((w) => t >= w.start && t <= w.end)?.session ?? null;
}
