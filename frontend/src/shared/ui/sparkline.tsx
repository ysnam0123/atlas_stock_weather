/**
 * 작은 선 그래프 (축 없음). 끝점에 점, guide가 있으면 점선 기준선. color를 주면 선과 점을 그 색으로 (AI 동물 색).
 * 값이 2개 미만이면 그리지 않는다.
 */
export function Sparkline({
  values,
  guide,
  label,
  min = Math.min(...values),
  max = Math.max(...values),
  className = "h-11",
  color,
}: {
  values: number[];
  guide?: number | null;
  /** 그래프가 말하는 것 한 줄 (스크린 리더) */
  label: string;
  min?: number;
  max?: number;
  className?: string;
  color?: string;
}) {
  if (values.length < 2) return null;
  const W = 300;
  const H = 56;
  const span = max - min || 1;
  const y = (v: number) => H - 4 - ((v - min) / span) * (H - 8);
  const points = values.map((v, i) => `${((i / (values.length - 1)) * W).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = values.at(-1)!;
  // 가로로 늘어나는 그래프라 끝점은 SVG 밖의 둥근 점으로 얹는다 (SVG 원은 찌그러진다)
  return (
    <div role="img" aria-label={label} className={`relative ${className}`}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden className="block size-full overflow-visible">
        {guide != null && <line x1="0" x2={W} y1={y(guide)} y2={y(guide)} className="stroke-text-faint/50" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
        <polyline points={points} fill="none" className="stroke-text-faint" style={{ stroke: color }} strokeWidth={color ? 2 : 1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span aria-hidden className="absolute right-0 size-2 translate-x-1/2 -translate-y-1/2 rounded-full bg-primary" style={{ top: `${(y(last) / H) * 100}%`, background: color }} />
    </div>
  );
}
