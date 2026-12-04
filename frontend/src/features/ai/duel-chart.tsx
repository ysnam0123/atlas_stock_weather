"use client";

import type { AiDuelResponse } from "@atlas/contracts";
import { useSize } from "@/shared/lib/use-width";
import { tradeDay } from "@/shared/lib/time";

/** 최소 높이. 넓은 화면에서는 옆 성적 패널 높이까지 늘어난다 */
const MIN_H = 200;
const PAD = { top: 12, right: 56, bottom: 24, left: 40 };

/** 계열은 넷뿐이라 색을 고정한다. 범례 + 끝 라벨로 색만으로 구분하지 않는다 */
const LINES = [
  { key: "v1", label: "AI v1", className: "stroke-primary", fill: "fill-primary", dot: "bg-primary" },
  { key: "v2", label: "AI v2", className: "stroke-sector-healthcare", fill: "fill-sector-healthcare", dot: "bg-sector-healthcare" },
  { key: "me", label: "나", className: "stroke-text", fill: "fill-text", dot: "bg-text" },
  { key: "spy", label: "지수", className: "stroke-text-muted", fill: "fill-text-muted", dot: "bg-text-muted" },
] as const;

const fmt = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`;

/**
 * 대결 시작 = 0%. AI v1, AI v2, 나, 비교 지수(미국 S&P 500, 한국 코스피 200) 수익률 곡선.
 * 부모가 높이를 주면(flex 열) 그만큼 채운다. 그림은 절대 위치라 부모 높이를 밀어 올리지 않는다.
 */
export function DuelChart({ series, benchmarkLabel }: { series: AiDuelResponse["series"]; benchmarkLabel: string }) {
  const lineLabel = (l: (typeof LINES)[number]) => (l.key === "spy" ? benchmarkLabel : l.label);
  const [ref, size] = useSize<HTMLDivElement>();
  const width = size.width;
  const H = Math.max(MIN_H, size.height);
  const values = series.flatMap((p) => [p.v1, p.v2, p.me, p.spy]).filter((v): v is number => v != null);
  const lo = Math.min(-1, ...values);
  const hi = Math.max(1, ...values);
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (series.length > 1 ? (i / (series.length - 1)) * plotW : plotW);
  const y = (v: number) => PAD.top + ((hi - v) / (hi - lo)) * plotH;

  const lines = LINES.flatMap((l) => {
    const pts = series.map((p, i) => [i, p[l.key]] as const).filter((p): p is readonly [number, number] => p[1] != null);
    if (!pts.length) return [];
    const [li, lv] = pts[pts.length - 1];
    return [{ ...l, d: pts.map(([i, v], k) => `${k ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(""), ex: x(li), ey: y(lv), value: lv, showLabel: true }];
  });
  const placed: number[] = [];
  for (const l of [...lines].sort((a, b) => a.ey - b.ey)) {
    if (placed.some((py) => Math.abs(py - l.ey) < 13)) l.showLabel = false;
    else placed.push(l.ey);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-text-secondary" aria-hidden>
        {LINES.map((l) => (
          <span key={l.key} className="inline-flex items-center gap-1.5">
            <span className={`h-0.5 w-4 rounded-full ${l.dot}`} />
            {lineLabel(l)}
          </span>
        ))}
      </div>
      <div ref={ref} className="relative mt-2 min-h-[200px] flex-1">
        {series.length < 2 ? (
          <p className="py-8 text-center text-[14px] text-text-muted">장이 하루 이상 지나야 곡선이 생겨요</p>
        ) : (
          width > 0 && (
            <svg width={width} height={H} role="img" className="absolute inset-0" aria-label={`AI v1, AI v2, 나, ${benchmarkLabel} 수익률 비교`}>
              {[lo, 0, hi].map((t) => (
                <g key={t}>
                  <line x1={PAD.left} x2={PAD.left + plotW} y1={y(t)} y2={y(t)} className={t === 0 ? "stroke-text-muted" : "stroke-border"} strokeWidth={1} />
                  <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-text-muted text-[11px] tabular-nums">
                    {fmt(t)}
                  </text>
                </g>
              ))}
              {lines.map((l) => (
                <g key={l.key}>
                  <path d={l.d} fill="none" className={l.className} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  <circle cx={l.ex} cy={l.ey} r={4} className={`${l.fill} stroke-bg`} strokeWidth={2} />
                  {/* 끝 라벨이 겹치면 범례에 맡긴다 */}
                  {l.showLabel && (
                    <text x={l.ex + 8} y={l.ey} dy="0.32em" className="fill-text text-[11px] tabular-nums">
                      {lineLabel(l)} {fmt(l.value)}
                    </text>
                  )}
                </g>
              ))}
              <text x={PAD.left} y={H - 6} className="fill-text-muted text-[11px]">
                {tradeDay(series[0].date).month}월 {tradeDay(series[0].date).day}일
              </text>
              <text x={PAD.left + plotW} y={H - 6} textAnchor="end" className="fill-text-muted text-[11px]">
                {tradeDay(series.at(-1)!.date).month}월 {tradeDay(series.at(-1)!.date).day}일
              </text>
            </svg>
          )
        )}
      </div>
    </div>
  );
}
