// KRX 일별매매정보를 받을 날 고르기. KST는 UTC+9 고정이다.

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** 전 거래일 자료가 08:00에 올라온다. 조금 여유를 둔다 (krxdata.py PUBLISH + PUBLISH_MARGIN) */
const PUBLISHED_AT_MIN = 8 * 60 + 30;

const ymd = (kstMs: number) => new Date(kstMs).toISOString().slice(0, 10);

/**
 * 받아야 할 날: 최근 back일 중 평일이고, 자료가 올라왔고(다음 날 08:30 이후), 아직 받아 본 적 없는 날.
 * 올라오기 전에 부르면 빈 표가 와서 휴장일로 잘못 적히므로 반드시 거른다. 오래된 날부터.
 */
export function krxPendingDays(now: Date, known: Set<string>, back: number): string[] {
  const kstNow = now.getTime() + KST_OFFSET_MS;
  const today = Math.floor(kstNow / DAY_MS) * DAY_MS;
  const minutes = (kstNow - today) / 60_000;
  // 어제 자료는 오늘 08:30 이후에야 있다
  const latest = minutes >= PUBLISHED_AT_MIN ? today - DAY_MS : today - 2 * DAY_MS;

  const days: string[] = [];
  for (let d = latest - (back - 1) * DAY_MS; d <= latest; d += DAY_MS) {
    const weekday = new Date(d).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const date = ymd(d);
    if (!known.has(date)) days.push(date);
  }
  return days;
}
