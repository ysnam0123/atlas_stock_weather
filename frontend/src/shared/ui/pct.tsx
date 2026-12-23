import { toneOf } from "@/shared/lib/format";

/** 등락 하나. 한국식 상승 빨강·하락 파랑에 ▲▼를 같이 써서 색만으로 구분하지 않는다 */
export function Pct({ value, digits = 1, className = "" }: { value: number | null | undefined; digits?: number; className?: string }) {
  if (value == null) return <span className={`text-text-muted ${className}`}>없음</span>;
  const flat = Math.abs(value) < 0.5 * 10 ** -digits;
  return (
    <span className={`tabular-nums whitespace-nowrap ${flat ? "text-text-muted" : toneOf(value)} ${className}`}>
      {flat ? "" : value > 0 ? "▲" : "▼"}
      {Math.abs(value).toFixed(digits)}%
    </span>
  );
}
