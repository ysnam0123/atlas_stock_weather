"use client";

import type { CrewAi, CrewId } from "@atlas/contracts";
import Link from "next/link";
import { useState } from "react";
import { manwon, signed, toneOf } from "@/shared/lib/format";
import { useSize } from "@/shared/lib/use-width";
import { useMarket } from "@/shared/store/market";
import { Animal, ANIMAL } from "@/shared/ui/animal";
import { LoadError, Skeleton } from "@/shared/ui/loading";
import { PageHeader } from "@/shared/ui/page-header";
import { Panel } from "@/shared/ui/panel";
import { dayText, RISK } from "./labels";
import { spread } from "./race-chart";
import { useCrew } from "./use-crew";

/** 100만원이 얼마까지 줄어도 참을 수 있나. 그만큼 빠진 적 있는 동물을 거른다 */
const LIMITS = [
  { value: -15, label: "85만원까지" },
  { value: -30, label: "70만원까지" },
  { value: -45, label: "55만원까지" },
  { value: -100, label: "상관없어요" },
] as const;

/** AI 동물: 누가 많이 벌었고 누가 덜 무서웠나를 지도 한 장으로 보고, 나한테 맞는 동물을 찾는다 */
export function CrewScreen() {
  const market = useMarket((s) => s.market);
  const { data, isPending, isError, refetch } = useCrew(market);
  const [limit, setLimit] = useState(-100);

  if (isPending) return <Skeleton className="mt-2 h-[80vh]" />;
  if (isError) return <LoadError what="AI 동물들을" onRetry={() => void refetch()} />;
  const ok = (a: CrewAi) => a.mdd >= limit;
  const fit = data.ais.filter(ok);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="AI 동물" note={data.asOf ? `${dayText(data.asOf)} 장 마감 기준` : undefined} />
      <Panel aria-labelledby="fit-title" className="@container">
        <div className="grid gap-6 @min-[860px]:grid-cols-[300px_minmax(0,1fr)]">
          <div>
            <h2 id="fit-title" className="text-[21px] font-bold tracking-[-0.02em]">
              나한테 맞는 동물 찾기
            </h2>
            <p className="mt-3 text-[16px] leading-snug font-medium">100만원을 맡겼는데 잠깐 줄어든다면, 얼마까지 참을 수 있어요?</p>
            <div role="radiogroup" aria-label="참을 수 있는 금액" className="mt-3 grid grid-cols-2 gap-2 @min-[860px]:grid-cols-1">
              {LIMITS.map((l) => (
                <button key={l.value} type="button" role="radio" aria-checked={limit === l.value} onClick={() => setLimit(l.value)} className={`pressable min-h-11 rounded-2xl px-4 text-left text-[15px] font-medium ${limit === l.value ? "bg-text text-white" : "bg-surface"}`}>
                  {l.label}
                </button>
              ))}
            </div>
            <p className="mt-4 text-[14px] leading-relaxed text-text-secondary" role="status">
              {fit.length === data.ais.length ? "지도에서 위에 있을수록 많이 벌었고, 오른쪽에 있을수록 덜 무서웠어요." : fit.length ? `${fit.map((a) => a.name).join(", ")}만 그 안에서 버텼어요.` : "그 안에서 버틴 동물이 없어요."}
            </p>
          </div>
          <CrewMap ais={data.ais} limit={limit} />
        </div>
      </Panel>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[...data.ais].sort((a, b) => Number(ok(b)) - Number(ok(a)) || b.returns.ytd - a.returns.ytd).map((a) => (
          <li key={a.id} className={ok(a) ? "" : "opacity-45"}>
            <CrewCard ai={a} following={data.follow?.id === a.id} />
          </li>
        ))}
        {/* 마지막 줄의 남는 칸을 채운다 */}
        <li className={`rounded-[28px] bg-surface-raised p-6 text-[14px] leading-relaxed ${data.ais.length % 2 ? "" : "md:max-xl:col-span-2"} ${["xl:col-span-3", "xl:col-span-2", ""][data.ais.length % 3]}`}>
          <p className="text-[17px] font-bold">이 숫자들, 믿어도 되나요?</p>
          <ul className="mt-2 list-disc space-y-1.5 pl-4 marker:text-text-faint">
            <li>모두 {dayText(data.dates[0] ?? "2026-01-02")}에 같은 돈으로 출발했고, 수수료와 세금은 이미 뺐어요.</li>
            <li>12월 23일 전 기록은 지난 가격에 규칙을 그대로 대 본 계산이에요. 그 뒤부터는 매일 새로 쌓여요.</li>
            <li>부엉이만 진짜 Claude가 매일 고르고, 나머지는 정해진 규칙대로만 움직여요.</li>
            <li>지금까지 잘했다고 앞으로도 잘한다는 뜻은 아니에요.</li>
          </ul>
        </li>
      </ul>
    </div>
  );
}

function CrewCard({ ai, following }: { ai: CrewAi; following: boolean }) {
  const started = ai.startedAt != null;
  return (
    <Link href={`/ai/${ai.id}`} className="pressable flex h-full flex-col overflow-hidden rounded-[28px] bg-surface-raised">
      <span className="flex items-center gap-3.5 p-4" style={{ background: ANIMAL[ai.id].ground }}>
        <Animal id={ai.id} size={68} className="bg-white/60!" />
        <span className="min-w-0">
          <span className="block text-[19px] font-bold tracking-[-0.01em]">
            {ai.name}
            {following && <span className="ml-2 rounded-full bg-text px-2 py-0.5 align-[2px] text-[12px] font-medium text-white">따라가는 중</span>}
          </span>
          <span className="block text-[14px]">{ai.tag}</span>
          <Risk level={ai.risk} />
        </span>
      </span>
      <span className="flex flex-1 flex-col p-4 pt-3.5">
        <span className="text-[15px] leading-snug">{ai.line}</span>
        <span className="mt-auto grid grid-cols-2 gap-3 pt-3.5">
          <span>
            <span className="block text-[12px] text-text-secondary">100만원이 지금</span>
            <span className="text-[19px] font-bold tabular-nums">{started ? manwon(ai.returns.ytd) : "출발 전"}</span>{" "}
            {started && <span className={`text-[13px] tabular-nums ${toneOf(ai.returns.ytd)}`}>{signed(ai.returns.ytd)}</span>}
          </span>
          <span>
            <span className="block text-[12px] text-text-secondary">제일 크게 빠졌을 때</span>
            <span className="text-[19px] font-bold tabular-nums">{started ? manwon(ai.mdd) : "아직 없음"}</span>
          </span>
        </span>
      </span>
    </Link>
  );
}

/** 과감함 1~5. 점 개수와 글자를 같이 */
export function Risk({ level }: { level: CrewAi["risk"] }) {
  return (
    <span className="mt-1.5 flex items-center gap-1.5 text-[13px]">
      <span aria-hidden className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={`h-1.5 w-3.5 rounded-full ${i <= level ? "bg-text" : "bg-text/15"}`} />
        ))}
      </span>
      {RISK[level]}
    </span>
  );
}

/** 지도: 위 = 지금 많이 벌었다, 오른쪽 = 덜 빠졌다. 참을 수 있는 선 왼쪽은 빗금 */
function CrewMap({ ais, limit }: { ais: CrewAi[]; limit: number }) {
  const [ref, { width, height }] = useSize<HTMLDivElement>();
  const list = ais.filter((a) => a.startedAt != null);
  const small = width < 480;
  const face = small ? 30 : 42;
  const pad = { l: 46, r: face / 2 + 10, t: face / 2 + 6, b: 42 };
  const xs = list.map((a) => a.mdd);
  const ys = list.map((a) => a.returns.ytd);
  const x0 = Math.min(-20, Math.floor((Math.min(...xs) - 4) / 10) * 10);
  const y0 = Math.min(-10, Math.floor((Math.min(...ys) - 4) / 20) * 20);
  const y1 = Math.max(10, Math.ceil((Math.max(...ys) + 4) / 20) * 20);
  const x = (v: number) => pad.l + ((v - x0) / (0 - x0)) * (width - pad.l - pad.r);
  const y = (v: number) => pad.t + ((y1 - v) / (y1 - y0)) * (height - pad.t - pad.b);
  // 겹치는 얼굴만 위아래로 벌린다: 가로로 가까운 것끼리 묶어서
  const placed = place(list.map((a) => ({ id: a.id, x: x(a.mdd), y: y(a.returns.ytd) })), face, pad.t - face / 2 + face / 2, height - pad.b - face / 2);
  const xTicks = Array.from({ length: Math.floor(-x0 / 10) + 1 }, (_, i) => -i * 10).filter((t) => !small || t % 20 === 0);
  const yTicks = Array.from({ length: Math.round((y1 - y0) / 20) + 1 }, (_, i) => y0 + i * 20);

  return (
    <div ref={ref} className="relative h-[340px] @min-[860px]:h-[400px]">
      {width > 0 && (
        <>
          <svg width={width} height={height} role="img" aria-label="AI 동물마다 번 돈과 제일 크게 빠졌을 때" className="absolute inset-0">
            {limit > x0 && <rect x={pad.l} y={0} width={Math.max(0, x(limit) - pad.l)} height={height - pad.b} className="fill-surface" />}
            {yTicks.map((t) => (
              <g key={t}>
                <line x1={pad.l} x2={width} y1={y(t)} y2={y(t)} className={t === 0 ? "stroke-text-faint" : "stroke-border"} strokeDasharray={t === 0 ? undefined : "2 4"} />
                <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className={`text-[11px] tabular-nums ${t === 0 ? "fill-text font-semibold" : "fill-text-muted"}`}>
                  {100 + t}만
                </text>
              </g>
            ))}
            {xTicks.map((t) => (
              <text key={t} x={x(t)} y={height - pad.b + 16} textAnchor="middle" className="fill-text-muted text-[11px] tabular-nums">
                {100 + t}만
              </text>
            ))}
            <text x={pad.l} y={height - 6} className="fill-text-secondary text-[12px]">
              많이 빠졌던 동물
            </text>
            <text x={width - 4} y={height - 6} textAnchor="end" className="fill-text-secondary text-[12px]">
              덜 빠졌던 동물
            </text>
            {limit > x0 && <line x1={x(limit)} x2={x(limit)} y1={0} y2={height - pad.b} className="stroke-text" strokeWidth={2} />}
          </svg>
          <span className="absolute top-0 left-[54px] text-[12px] text-text-secondary">위로 갈수록 지금 많이 벌었어요</span>
          {placed.map((p) => {
            const a = list.find((v) => v.id === p.id)!;
            return (
              <Link key={p.id} href={`/ai/${p.id}`} aria-label={`${a.name}, 지금 ${manwon(a.returns.ytd)}, 제일 크게 빠졌을 때 ${manwon(a.mdd)}`} title={`${a.name}: 지금 ${manwon(a.returns.ytd)}, 제일 크게 빠졌을 때 ${manwon(a.mdd)}`} className={`absolute top-0 left-0 rounded-full ${a.mdd < limit ? "opacity-35" : "hover:z-10"}`} style={{ transform: `translate(${p.x - face / 2}px, ${p.y - face / 2}px)` }}>
                <Animal id={p.id} size={face} className="ring-2 ring-surface-raised" />
              </Link>
            );
          })}
        </>
      )}
    </div>
  );
}

function place(points: { id: CrewId; x: number; y: number }[], face: number, lo: number, hi: number) {
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const out: typeof points = [];
  let group: typeof points = [];
  const flush = () => {
    const ys = spread(group.map((p) => p.y), face * 0.92, lo, hi);
    group.forEach((p, i) => out.push({ ...p, y: ys[i] }));
    group = [];
  };
  for (const p of sorted) {
    if (group.length && p.x - group.at(-1)!.x > face * 0.9) flush();
    group.push(p);
  }
  flush();
  return out;
}
