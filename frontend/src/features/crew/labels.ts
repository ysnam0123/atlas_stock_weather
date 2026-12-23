import type { CrewExit, CrewReturns, Market } from "@atlas/contracts";
import { formatKstRelative, tradeDay } from "@/shared/lib/time";

/** 왜 팔았나. "~해서" 꼴이라 "팔았어요" 앞에 붙는다 */
export const EXIT: Record<CrewExit, string> = {
  stop: "더 잃지 않으려고",
  trail: "많이 오른 뒤 꺾여서",
  profit: "목표만큼 벌어서",
  spike: "하루에 크게 튀어서",
  noFollow: "사흘째 안 올라서",
  time: "정한 기간이 지나서",
  mean: "평균 가격까지 돌아와서",
  rain: "시장이 나빠져서",
  swap: "순위에서 밀려나서",
  timing: "시장 분위기가 꺾여서",
  choice: "산 이유가 사라져서",
  delisted: "거래가 멈춰서",
};

export const RISK = ["", "아주 안전", "안전한 편", "중간", "과감한 편", "아주 과감"] as const;

export type RacePeriod = keyof CrewReturns;
export const RACE_PERIODS = [
  { value: "w1", label: "1주" },
  { value: "m1", label: "1달" },
  { value: "m3", label: "3달" },
  { value: "ytd", label: "올해" },
] as const satisfies readonly { value: RacePeriod; label: string }[];
/** 기간마다 몇 거래일 전에서 출발하나. ytd는 처음부터 */
export const RACE_DAYS: Record<RacePeriod, number> = { w1: 5, m1: 21, m3: 63, ytd: Infinity };

/** "12월 22일" */
export const dayText = (date: string) => {
  const t = tradeDay(date);
  return `${t.month}월 ${t.day}일`;
};

/** 다음 거래일 시가가 언제인지와, 이미 지났는지. "오늘 오후 11시 30분" */
export function openText(nextOpen: string, now: Date) {
  const at = new Date(nextOpen);
  return { text: formatKstRelative(at, now), past: at <= now };
}

/** 따라 살 때 몇 주인가 = 돈 ÷ 칸 수 ÷ 가격, 버림. 스크립트가 주는 값만 쓰는 단순 나눗셈 */
export const sharesFor = (budget: number, slots: number, price: number) => Math.floor(budget / slots / price);

/** 따라 하기에 넣을 돈 (그 시장 통화) */
export const BUDGETS: Record<Market, number[]> = { kr: [1_000_000, 3_000_000, 10_000_000], us: [1_000, 3_000, 10_000] };
export const budgetText = (n: number, market: Market) => (market === "kr" ? `${(n / 10_000).toLocaleString("ko-KR")}만원` : `$${n.toLocaleString("en-US")}`);
