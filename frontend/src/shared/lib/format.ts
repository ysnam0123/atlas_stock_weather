import type { Market } from "@atlas/contracts";

// 숫자 표시 규칙 (docs/frontend.md 코드 규칙 5). 화면은 이 함수들로만 금액·등락을 찍는다.

export const usd = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** 그 종목 시장의 통화로: 미국 $1,234.56, 한국 193,200원 */
export const money = (n: number, market: Market) => (market === "kr" ? `${Math.round(n).toLocaleString("ko-KR")}원` : usd(n));

/** 입력 칸 라벨에 붙이는 단위 */
/** 시장 이름 (날씨 패널, 평가 요약) */
export const marketName = (market: Market) => (market === "kr" ? "한국" : "미국");

export const unitLabel = (market: Market) => (market === "kr" ? "원" : "$");

/** 등락은 기호를 같이 붙인다 (색만으로 구분하지 않는다) */
export function changeText(pct: number | null) {
  if (pct == null) return null;
  if (Math.abs(pct) < 0.005) return { text: "0.00%", tone: "text-text-muted" };
  return pct > 0
    ? { text: `▲${pct.toFixed(2)}%`, tone: "text-up" }
    : { text: `▼${Math.abs(pct).toFixed(2)}%`, tone: "text-down" };
}

export const displayName = (x: { nameKo: string | null; nameEn: string }) => x.nameKo ?? x.nameEn;
