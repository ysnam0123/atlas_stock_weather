"use client";

import type { Quiz, QuizAnswer } from "@atlas/contracts";
import { useSize } from "@/shared/lib/use-width";

/** 봉 차트 (산 날 가격 = 100). 답을 고르면 뒤쪽 봉이 이어진다. bare면 글자 없이 그림만 */
export function Candles({ quiz, answer, bare = false }: { quiz: Quiz; answer?: QuizAnswer; bare?: boolean }) {
  const [ref, { width, height }] = useSize<HTMLDivElement>();
  const pad = bare ? { top: 6, right: 0, bottom: 2, left: 0 } : { top: 10, right: 76, bottom: 8, left: 4 };
  const front = bare ? quiz.bars.slice(-46) : quiz.bars;
  const bars = [...front, ...(answer?.after ?? [])];
  const cut = front.length;
  // 답이 열려도 앞쪽 봉이 덜 움직이게, 뒤에 들어올 자리를 미리 비워 둔다
  const slots = bare ? cut + 14 : Math.max(bars.length, cut + 30);
  const priceH = (height - pad.top - pad.bottom) * 0.82;
  const hi = Math.max(...bars.map((b) => b.h));
  const lo = Math.min(...bars.map((b) => b.l), bare ? Infinity : quiz.stop);
  const maxV = Math.max(...bars.map((b) => b.v), 1);
  const w = (width - pad.left - pad.right) / slots;
  const x = (i: number) => pad.left + (i + 0.5) * w;
  const y = (v: number) => pad.top + ((hi - v) / (hi - lo || 1)) * priceH;
  // 두 값이 붙어 있으면 글자가 겹치지 않게 위아래로 벌린다
  const gap = Math.max(0, 16 - (y(quiz.stop) - y(100))) / 2;
  return (
    <div ref={ref} className="relative size-full">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={answer ? "산 뒤까지 열린 차트" : "산 날까지의 차트"} className="absolute inset-0">
          <rect x={x(cut - 1) + w / 2} y={0} width={Math.max(0, width - pad.right - x(cut - 1) - w / 2)} height={height} rx={10} className="fill-surface" />
          {!answer && (
            <text x={(x(cut - 1) + w / 2 + width - pad.right) / 2} y={pad.top + priceH / 2} dy="0.35em" textAnchor="middle" className="fill-text-faint text-[34px] font-bold">
              ?
            </text>
          )}
          {bars.map((b, i) => {
            const up = b.c >= b.o;
            const vh = (b.v / maxV) * (height - pad.top - pad.bottom) * 0.15;
            return (
              <g key={i} className={up ? "fill-up stroke-up" : "fill-down stroke-down"}>
                <line x1={x(i)} x2={x(i)} y1={y(b.h)} y2={y(b.l)} strokeWidth={1} />
                <rect x={x(i) - w * 0.32} width={Math.max(1, w * 0.64)} y={y(Math.max(b.o, b.c))} height={Math.max(1, Math.abs(y(b.o) - y(b.c)))} strokeWidth={0} />
                <rect x={x(i) - w * 0.32} width={Math.max(1, w * 0.64)} y={height - pad.bottom - vh} height={vh} strokeWidth={0} opacity={0.35} />
              </g>
            );
          })}
          {!bare && (
            <>
              <line x1={x(cut - 1)} x2={width - pad.right} y1={y(quiz.stop)} y2={y(quiz.stop)} className="stroke-text-muted" strokeDasharray="4 4" />
              <text x={width - pad.right + 6} y={y(quiz.stop) + gap} dy="0.32em" className="fill-text-secondary text-[12px]">
                이 밑이면 팜
              </text>
              <text x={width - pad.right + 6} y={y(100) - gap} dy="0.32em" className="fill-text-secondary text-[12px]">
                산 값
              </text>
            </>
          )}
          {answer?.exitIndex != null && answer.after[answer.exitIndex] && <circle cx={x(cut + answer.exitIndex)} cy={y(answer.after[answer.exitIndex].c)} r={7} className="fill-none stroke-text" strokeWidth={2} />}
        </svg>
      )}
    </div>
  );
}
