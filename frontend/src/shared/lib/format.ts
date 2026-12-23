import type { Market } from "@atlas/contracts";

// 숫자 표시 규칙 (docs/frontend.md 코드 규칙 5). 화면은 이 함수들로만 금액·등락을 찍는다.

export const usd = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** 그 종목 시장의 통화로: 미국 $1,234.56, 한국 193,200원 */
export const money = (n: number, market: Market) => (market === "kr" ? `${Math.round(n).toLocaleString("ko-KR")}원` : usd(n));

/** 시장 이름 */
export const marketName = (market: Market) => (market === "kr" ? "한국" : "미국");

/** 입력 칸 라벨에 붙이는 단위 */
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

/** +12.3% / −4.5%. 한국식 빨강·파랑은 toneOf */
export const signed = (pct: number, digits = 1) => {
  const n = Math.abs(pct).toFixed(digits);
  // 반올림해서 0이면 기호를 붙이지 않는다 (−0.0% 방지)
  return `${Number(n) === 0 ? "" : pct > 0 ? "+" : "−"}${n}%`;
};
export const toneOf = (pct: number | null | undefined) => (pct == null || Math.abs(pct) < 0.05 ? "text-text-muted" : pct > 0 ? "text-up" : "text-down");

/** 수익률을 "100만원 맡겼다면 지금 얼마"로. 주식을 몰라도 바로 읽힌다 */
export const manwon = (pct: number) => `${Math.round(100 + pct).toLocaleString("ko-KR")}만원`;

/** 시가총액: 2,039조 / 8,300억 / $4.2조 (달러도 조·억으로) */
export function capText(cap: number, market: Market) {
  const unit = market === "kr" ? "원" : "달러";
  if (cap >= 1e12) return `${cap >= 1e13 ? Math.round(cap / 1e12).toLocaleString("ko-KR") : (cap / 1e12).toFixed(1)}조 ${unit}`;
  return `${Math.round(cap / 1e8).toLocaleString("ko-KR")}억 ${unit}`;
}

/** 기사에서 옮겨 온 나라 이름 한자를 한글로 */
const HANJA: Record<string, string> = { 美: "미국 ", 中: "중국 ", 韓: "한국 ", 日: "일본 ", 北: "북한 " };
export const plain = (text: string) => text.replace(/[美中韓日北]\s?/g, (c) => HANJA[c[0]]);
