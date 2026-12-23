// 한국 시간 기준 실행 시각 계산. KST는 서머타임이 없어 UTC+9 고정이다.

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface Slot {
  /** 0=일 … 6=토 (KST 요일) */
  days: number[];
  /** "HH:MM" KST */
  times: string[];
  /** 이 한국 날짜(YYYY-MM-DD)는 건너뛴다. 예: 어젯밤 미국장이 휴장이면 시장 수집을 쉬기 */
  skip?: (kstDate: string) => boolean;
}

/** 그날(KST 자정 기준)의 실행 시각들. 반환값은 KST 벽시계 기준 ms */
function slotTimesOn(slot: Slot, dayStart: number): number[] {
  const weekday = new Date(dayStart).getUTCDay();
  if (!slot.days.includes(weekday)) return [];
  if (slot.skip?.(new Date(dayStart).toISOString().slice(0, 10))) return [];
  return slot.times.map((t) => {
    const [h, m] = t.split(':').map(Number);
    return dayStart + (h * 60 + m) * 60 * 1000;
  });
}

/**
 * now 시점에 이미 지났어야 할 가장 최근 실행 시각.
 * 맥이 잠들어 크론을 놓쳐도, 깨어난 뒤 이 시각 이후 성공한 실행이 없으면 보충한다.
 */
export function latestDueSlot(slot: Slot, now: Date = new Date()): Date | null {
  const kstNow = now.getTime() + KST_OFFSET_MS;
  const kstMidnight = Math.floor(kstNow / DAY_MS) * DAY_MS;

  for (let back = 0; back < 10; back++) {
    const due = slotTimesOn(slot, kstMidnight - back * DAY_MS)
      .filter((t) => t <= kstNow)
      .sort((a, b) => b - a)[0];
    if (due !== undefined) return new Date(due - KST_OFFSET_MS);
  }
  return null;
}

/** now 이후 처음 오는 실행 시각. 홈 화면의 "다음 브리핑" 표시에 쓴다 */
export function nextSlot(slot: Slot, now: Date = new Date()): Date | null {
  const kstNow = now.getTime() + KST_OFFSET_MS;
  const kstMidnight = Math.floor(kstNow / DAY_MS) * DAY_MS;

  for (let ahead = 0; ahead < 10; ahead++) {
    const next = slotTimesOn(slot, kstMidnight + ahead * DAY_MS)
      .filter((t) => t > kstNow)
      .sort((a, b) => a - b)[0];
    if (next !== undefined) return new Date(next - KST_OFFSET_MS);
  }
  return null;
}

export interface Attempt {
  status: 'running' | 'success' | 'partial' | 'failed';
  startedAt: Date;
}

/** 곧바로 다시 해 보는 횟수. 이만큼 실패하면 그 뒤로는 띄엄띄엄 */
const QUICK_RETRIES = 3;
const RETRY_GAP_MS = 60 * 60 * 1000;
/** 한 실행 시각에서 최대 시도 횟수. 계속 안 되는 작업이 하루 종일 돌지 않게 */
const MAX_ATTEMPTS = 8;
/** 일부만 된 작업은 한 시간 뒤부터 두 번까지만 다시 (Claude 이유 찾기 실패 등). 이미 된 부분은 각 작업이 건너뛴다 */
const MAX_PARTIAL = 3;

/**
 * 이 실행 시각 뒤의 시도들을 보고 지금 돌릴지 정한다.
 * 예전에는 세 번 실패하면 다음 시각까지 포기했는데, 맥이 자다가 몇 초씩 깨는 동안 세 번을 다 써 버려서
 * 정작 켰을 때 받지 않았다 (2026-12-23). 이제는 한 시간마다 다시 해 본다.
 */
export function shouldRun(attempts: Attempt[], now: Date = new Date()): boolean {
  if (attempts.some((a) => a.status === 'success' || a.status === 'running')) return false;
  if (!attempts.length) return true;
  if (attempts.length >= MAX_ATTEMPTS) return false;
  const last = Math.max(...attempts.map((a) => a.startedAt.getTime()));
  const rested = now.getTime() - last >= RETRY_GAP_MS;
  const partial = attempts.filter((a) => a.status === 'partial').length;
  if (partial) return partial < MAX_PARTIAL && rested;
  return attempts.length < QUICK_RETRIES || rested;
}
