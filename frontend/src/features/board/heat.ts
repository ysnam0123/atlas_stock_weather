import type { BoardPeriod } from "@atlas/contracts";

export const BOARD_PERIODS = [
  { value: "d1", label: "하루" },
  { value: "w1", label: "1주" },
  { value: "m1", label: "1달" },
  { value: "m3", label: "3달" },
] as const satisfies readonly { value: BoardPeriod; label: string }[];

/** 이만큼 움직이면 가장 진한 색 (%). 기간이 길수록 크게 움직인다 */
export const FULL: Record<BoardPeriod, number> = { d1: 4, w1: 8, m1: 20, m3: 35 };

/** 색 단계 (0 = 그대로, 1 = 가장 진함). 가운데는 회색, 오르면 빨강, 내리면 파랑 */
const STEPS = [0, 0.2, 0.42, 0.66, 1];

/** 등락을 바탕색과 글자색으로. 글자는 언제나 4.5:1이 넘게 진한 단계에서만 흰색 */
export function heat(pct: number | null, period: BoardPeriod): { background: string; color: string } {
  if (pct == null) return { background: "var(--color-surface)", color: "var(--color-text-muted)" };
  const k = Math.min(STEPS.length - 1, Math.round((Math.abs(pct) / FULL[period]) * (STEPS.length - 1)));
  const pole = pct > 0 ? "var(--color-up)" : "var(--color-down)";
  return { background: k === 0 ? "#E6E8EA" : `color-mix(in srgb, ${pole} ${STEPS[k] * 100}%, #E6E8EA)`, color: k === STEPS.length - 1 ? "#fff" : "var(--color-text)" };
}
