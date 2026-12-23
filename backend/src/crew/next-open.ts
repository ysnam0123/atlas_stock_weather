import { isUsTradingDay } from '../scheduler/us-market-calendar.js';
import type { Market } from './roster.js';

/**
 * 한국 정규장 휴장일 (주말 제외). "언제 살 종목인지" 글자에만 쓰고 계산에는 쓰지 않는다.
 * 2027년 임시공휴일은 정해지면 넣는다 (TODO.md).
 */
const KR_HOLIDAYS = new Set([
  '2026-12-25', '2026-12-31',
  '2027-01-01', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-05', '2027-05-13', '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-04', '2027-10-11', '2027-12-27', '2027-12-31',
]);

const isOpenDay = (market: Market, date: string) => {
  if (market === 'us') return isUsTradingDay(date);
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return weekday % 6 !== 0 && !KR_HOLIDAYS.has(date);
};

/** asOf 다음 거래일의 정규장 시작 시각 (AI들이 시가에 사고파는 때). ISO 문자열 */
export function nextOpen(market: Market, asOf: string): string {
  const d = new Date(`${asOf}T00:00:00Z`);
  do d.setUTCDate(d.getUTCDate() + 1);
  while (!isOpenDay(market, d.toISOString().slice(0, 10)));
  const date = d.toISOString().slice(0, 10);
  if (market === 'kr') return new Date(`${date}T09:00:00+09:00`).toISOString();
  // 뉴욕 9시 30분. 서머타임이면 −4시간, 아니면 −5시간
  const summer = new Date(`${date}T09:30:00-04:00`);
  const hour = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(summer);
  return (Number(hour) === 9 ? summer : new Date(`${date}T09:30:00-05:00`)).toISOString();
}
