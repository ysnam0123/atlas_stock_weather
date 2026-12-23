"use client";

import type { CrewId } from "@atlas/contracts";
import { type PointerEvent, useMemo } from "react";
import { tradeDay } from "@/shared/lib/time";
import { useSize } from "@/shared/lib/use-width";
import { Animal, ANIMAL } from "@/shared/ui/animal";

export interface Runner {
  id: CrewId;
  /** 출발(0)부터의 수익률 %. dates와 같은 길이, 아직 출발 전이면 null */
  values: (number | null)[];
}

/**
 * 출발선을 from번째 날로 다시 맞춘다. 처음부터 보거나 그보다 늦게 시작했으면 원래 출발(0)을 그대로 쓴다.
 * 첫날 값은 이미 하루치 등락이 들어 있어서 출발선으로 쓰면 안 된다.
 */
export function rebase(curve: (number | null)[], from: number): (number | null)[] {
  const cut = curve.slice(from);
  const base = from > 0 ? (cut[0] ?? 0) : 0;
  return cut.map((v) => (v == null ? null : ((1 + v / 100) / (1 + base / 100) - 1) * 100));
}

/**
 * AI 달리기: 동물 얼굴이 선 끝에서 달린다. 고른 동물만 진하게, 나머지는 자기 색으로 흐리게.
 * 손가락이나 마우스를 올리면 그날로 돌아가고(onScrub), 순위표도 같이 바뀐다.
 */
export function RaceChart({
  dates,
  runners,
  focus,
  onFocus,
  at,
  onScrub,
  className = "h-[340px]",
}: {
  dates: string[];
  runners: Runner[];
  focus: CrewId | null;
  onFocus?: (id: CrewId) => void;
  /** 어느 날까지 그리나 */
  at: number;
  onScrub: (i: number | null) => void;
  className?: string;
}) {
  const [ref, { width, height }] = useSize<HTMLDivElement>();
  return (
    <div ref={ref} className={`relative w-full select-none ${className}`}>
      {width > 0 && <Track {...{ dates, runners, focus, onFocus, at, onScrub, width, height }} />}
    </div>
  );
}

function Track({ dates, runners, focus, onFocus, at, onScrub, width, height }: { dates: string[]; runners: Runner[]; focus: CrewId | null; onFocus?: (id: CrewId) => void; at: number; onScrub: (i: number | null) => void; width: number; height: number }) {
  const n = dates.length;
  const small = width < 520;
  const face = small ? 24 : 32;
  const pad = { top: 14, bottom: 24, left: small ? 40 : 50, right: face + (small ? 16 : 26) };
  const plotW = Math.max(10, width - pad.left - pad.right);
  const plotH = Math.max(10, height - pad.top - pad.bottom);
  const x = (i: number) => pad.left + (n > 1 ? (i / (n - 1)) * plotW : 0);

  const { lo, hi, ticks } = useMemo(() => {
    const all = runners.flatMap((r) => r.values.filter((v): v is number => v != null));
    return scale(Math.min(0, ...all), Math.max(0, ...all));
  }, [runners]);
  const y = (v: number) => pad.top + ((hi - v) / (hi - lo)) * plotH;

  const heads = runners.flatMap((r) => {
    const v = r.values[at];
    return v == null ? [] : [{ id: r.id, v, y: y(v) }];
  });
  const spots = spread(heads.map((h) => h.y), face * 0.94, face / 2, height - pad.bottom - face / 2 + 6);
  const headX = x(at);
  const faceX = headX + (small ? 8 : 16);
  const path = (values: (number | null)[]) => {
    let d = "";
    for (let i = 0; i <= at; i++) {
      const v = values[i];
      if (v != null) d += `${d ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
    }
    return d;
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    onScrub(px > pad.left + plotW + 4 ? null : Math.max(0, Math.min(n - 1, Math.round(((px - pad.left) / plotW) * (n - 1)))));
  };
  // 고른 동물을 맨 위에 그린다
  const ordered = [...runners].sort((a, b) => Number(a.id === focus) - Number(b.id === focus));
  const live = at === n - 1;

  return (
    <div className="absolute inset-0 touch-pan-y" onPointerMove={move} onPointerDown={move} onPointerLeave={() => onScrub(null)}>
      <svg width={width} height={height} role="img" aria-label={`${heads.length}마리의 수익률 선`} className="block">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={pad.left + plotW} y1={y(t)} y2={y(t)} className={t === 0 ? "stroke-text-faint" : "stroke-border"} strokeDasharray={t === 0 ? undefined : "2 4"} />
            <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className={`text-[11px] tabular-nums ${t === 0 ? "fill-text font-semibold" : "fill-text-muted"}`}>
              {100 + t}만
            </text>
          </g>
        ))}
        {dayTicks(dates, small).map((t) => (
          <text key={t.i} x={x(t.i)} y={height - 6} textAnchor={t.i === 0 ? "start" : "middle"} className="fill-text-muted text-[11px]">
            {t.label}
          </text>
        ))}
        {ordered.map((r) => {
          const on = r.id === focus;
          return <path key={r.id} d={path(r.values)} fill="none" stroke={ANIMAL[r.id].line} strokeWidth={on ? 3 : 1.5} strokeOpacity={on || focus == null ? 1 : 0.34} strokeLinejoin="round" strokeLinecap="round" />;
        })}
        {!live && <line x1={headX} x2={headX} y1={pad.top} y2={pad.top + plotH} className="stroke-text-faint" />}
        {heads.map((h, k) => (
          <path key={h.id} d={`M${headX} ${h.y}L${faceX} ${spots[k]}`} stroke={ANIMAL[h.id].line} strokeWidth={1.25} strokeOpacity={h.id === focus ? 0.9 : 0.4} fill="none" />
        ))}
      </svg>
      {!live && (
        <span className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-full bg-text px-2.5 py-1 text-[12px] font-medium whitespace-nowrap text-white tabular-nums" style={{ left: Math.max(40, Math.min(width - 40, headX)) }}>
          {tradeDay(dates[at]).month}월 {tradeDay(dates[at]).day}일
        </span>
      )}
      {heads.map((h, k) => (
        <button
          key={h.id}
          type="button"
          aria-label={`${ANIMAL[h.id].name} 고르기`}
          onClick={() => onFocus?.(h.id)}
          className={`absolute top-0 left-0 rounded-full ${h.id === focus ? "z-10 ring-[3px]" : "ring-2 ring-surface-raised"}`}
          style={{ transform: `translate(${faceX}px, ${spots[k] - face / 2}px)`, ["--tw-ring-color" as string]: h.id === focus ? ANIMAL[h.id].line : undefined }}
        >
          <Animal id={h.id} size={face} />
        </button>
      ))}
    </div>
  );
}

/** 얼굴이 겹치지 않게 위아래로 벌린다. 순서는 그대로 */
export function spread(ys: number[], gap: number, lo: number, hi: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  // 붙어 있는 얼굴끼리 묶음을 만들고, 묶음은 원래 자리들의 평균에 둔다
  const groups: { sum: number; n: number; top: number }[] = [];
  for (const o of order) {
    groups.push({ sum: o.y, n: 1, top: o.y });
    for (;;) {
      const b = groups.at(-1)!;
      const a = groups.at(-2);
      if (!a || a.top + a.n * gap <= b.top) break;
      groups.pop();
      a.sum += b.sum;
      a.n += b.n;
      a.top = a.sum / a.n - ((a.n - 1) * gap) / 2;
    }
  }
  const flat = groups.flatMap((g) => Array.from({ length: g.n }, (_, k) => g.top + k * gap));
  for (let k = 0; k < flat.length; k++) flat[k] = Math.max(flat[k], lo + k * gap);
  for (let k = flat.length - 1; k >= 0; k--) flat[k] = Math.min(flat[k], hi - (flat.length - 1 - k) * gap);
  const out = new Array<number>(ys.length);
  order.forEach((o, k) => (out[o.i] = flat[k]));
  return out;
}

/** 보기 좋은 눈금 3~6개. 0(출발)은 항상 넣는다 */
function scale(min: number, max: number) {
  const span = Math.max(4, max - min);
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((s) => span / s <= 5) ?? 1000;
  const lo = Math.floor(min / step) * step;
  const hi = Math.max(lo + step, Math.ceil(max / step) * step);
  const ticks = [];
  for (let t = lo; t <= hi + 1e-6; t += step) ticks.push(t);
  return { lo, hi, ticks };
}

/** 길면 달 이름, 짧으면 날짜 몇 개 */
function dayTicks(dates: string[], small: boolean) {
  const n = dates.length;
  if (n > 45) {
    const months = dates.flatMap((d, i) => (i > 0 && d.slice(5, 7) !== dates[i - 1].slice(5, 7) ? [{ i, label: `${tradeDay(d).month}월` }] : []));
    const every = Math.ceil(months.length / (small ? 5 : 12));
    return months.filter((_, k) => k % every === 0);
  }
  const count = Math.min(n, small ? 3 : 6);
  return Array.from({ length: count }, (_, k) => {
    const i = Math.round((k / Math.max(1, count - 1)) * (n - 1));
    return { i, label: `${tradeDay(dates[i]).month}/${tradeDay(dates[i]).day}` };
  });
}
