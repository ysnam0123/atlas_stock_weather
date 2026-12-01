import type { Market, MyHolding, MySummary, StopMethod } from "@atlas/contracts";
import { money } from "@/shared/lib/format";

// 금액·등락 표시는 shared/lib/format으로 옮겼다. 예전 import를 위해 다시 내보낸다 (리팩토링 때 import를 바꾸고 지운다)
export { changeText, displayName, money, unitLabel, usd } from "@/shared/lib/format";

export const STOP_METHOD_LABEL: Record<StopMethod | "manual", string> = {
  percent: "비율형",
  atr: "변동성형",
  support: "차트형",
  manual: "직접 입력",
};

/** 손절가 근접 경고 기준 (종가가 손절가보다 이만큼 이내로 위에 있으면) */
export const STOP_NEAR_PCT = 5;

export type StopTone = "alert" | "near" | "ok" | "none";

/** 보유 종목의 손절가 상태 한 줄. 상태만 말하고 사라·팔라고 하지 않는다 */
export function stopStatus(h: MyHolding): { tone: StopTone; text: string } {
  if (h.stopPrice == null) return { tone: "none", text: "손절가 없음" };
  if (h.lastClose == null || h.stopDistancePct == null) return { tone: "none", text: `손절가 ${money(h.stopPrice, h.market)}` };
  if (h.stopDistancePct <= 0) return { tone: "alert", text: "손절가 아래로 마감" };
  return {
    tone: h.stopDistancePct < STOP_NEAR_PCT ? "near" : "ok",
    text: `손절가까지 ${h.stopDistancePct.toFixed(1)}%`,
  };
}

export const STOP_TONE_CLASS: Record<StopTone, string> = {
  alert: "bg-primary text-white",
  near: "bg-primary-tint text-primary-hover",
  ok: "bg-surface text-text-secondary",
  none: "bg-surface text-text-muted",
};

/** 시장 하나의 보유 합계 한 줄. 통화가 달라 미국·한국을 따로 적는다. count는 그 시장 보유 종목 수 */
export function summaryLine(s: MySummary, market: Market, count: number) {
  // 손절가가 하나도 없으면 위험을 계산할 수 없다. 0으로 보이면 안전해 보인다
  const risk = s.noStopCount === count ? "모름" : money(s.openRisk, market);
  return `${market === "kr" ? "한국" : "미국"} 평가 ${money(s.marketValue, market)}, 열린 위험 ${risk}`;
}
