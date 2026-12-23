"use client";

import type { CrewAi, CrewId, CrewResponse } from "@atlas/contracts";
import { ChevronRight, Play, Square } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { manwon, signed, toneOf } from "@/shared/lib/format";
import { Animal, ANIMAL } from "@/shared/ui/animal";
import { Panel } from "@/shared/ui/panel";
import { Segmented } from "@/shared/ui/segmented";
import { RACE_DAYS, RACE_PERIODS, type RacePeriod, RISK } from "./labels";
import { RaceChart, rebase } from "./race-chart";

const ROW = 40;
/** 처음부터 끝까지 다시 달리는 시간 */
const REPLAY_MS = 7000;

/** 다시 달리기: 0번째 날부터 마지막 날까지 at을 밀어 준다 */
function useReplay(n: number) {
  const [at, setAt] = useState<number | null>(null);
  const frame = useRef(0);
  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    setAt(null);
  }, []);
  const play = useCallback(() => {
    cancelAnimationFrame(frame.current);
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.floor(Math.min(1, (t - t0) / REPLAY_MS) * (n - 1));
      if (k >= n - 1) return setAt(null);
      setAt(k);
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [n]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return { at, play, stop };
}

/**
 * 홈의 중심: 같은 돈으로 출발한 AI들이 지금 어디까지 갔나. 선 끝의 동물이 곧 범례다.
 * "다시 달리기"를 누르면 출발선부터 다시 달리고 순위표가 그날 순위로 자리를 바꾼다.
 */
export function Race({ data }: { data: CrewResponse }) {
  const [period, setPeriod] = useState<RacePeriod>("ytd");
  const [picked, setPicked] = useState<CrewId | null>(null);
  const [scrub, setScrub] = useState<number | null>(null);

  const from = Math.max(0, data.dates.length - 1 - RACE_DAYS[period]);
  const dates = useMemo(() => data.dates.slice(from), [data.dates, from]);
  const runners = useMemo(() => data.ais.map((a) => ({ id: a.id, values: rebase(a.curve, from) })), [data.ais, from]);
  const last = dates.length - 1;
  const replay = useReplay(dates.length);
  const at = replay.at ?? Math.min(scrub ?? last, last);

  const board = useMemo(() => {
    const valueOf = new Map(runners.map((r) => [r.id, r.values[at] ?? null]));
    return data.ais.map((ai) => ({ ai, value: valueOf.get(ai.id) ?? null })).sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
  }, [data.ais, runners, at]);
  // 고르기 전에는 따라가는 AI, 없으면 끝에서 1등인 AI
  const leader = useMemo(() => [...runners].sort((a, b) => (b.values[last] ?? -Infinity) - (a.values[last] ?? -Infinity))[0]?.id, [runners, last]);
  const focus = picked ?? data.follow?.id ?? leader ?? null;
  const ai = data.ais.find((a) => a.id === focus);

  return (
    <Panel aria-labelledby="race-title" className="@container">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h2 id="race-title" className="text-[21px] font-bold tracking-[-0.02em]">
          AI 동물 {data.ais.length}마리에게 100만원씩 맡겼다면
        </h2>
        <div className="flex items-center gap-2">
          <Segmented label="기간" options={RACE_PERIODS} value={period} onChange={(p) => (replay.stop(), setPeriod(p))} className="[&_button]:px-3" />
          <button type="button" onClick={replay.at == null ? replay.play : replay.stop} className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full bg-text px-4 text-[14px] font-medium whitespace-nowrap text-white">
            {replay.at == null ? <Play size={14} fill="currentColor" aria-hidden /> : <Square size={12} fill="currentColor" aria-hidden />}
            {replay.at == null ? "다시 달리기" : "멈추기"}
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-x-8 gap-y-5 @min-[760px]:grid-cols-[minmax(0,1fr)_280px] @min-[960px]:grid-cols-[minmax(0,1fr)_330px]">
        <div className="flex min-w-0 flex-col gap-4">
          <RaceChart dates={dates} runners={runners} focus={focus} onFocus={setPicked} at={at} onScrub={(i) => replay.at == null && setScrub(i)} className="h-[300px] @min-[760px]:h-[346px]" />
          {ai && <Focus ai={ai} />}
        </div>
        <ol aria-label="순위" className="relative" style={{ height: board.length * ROW }}>
          {board.map(({ ai: a, value }, i) => (
            <li key={a.id} className="absolute inset-x-0 top-0 transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `translateY(${i * ROW}px)`, height: ROW }}>
              <button type="button" aria-pressed={a.id === focus} onClick={() => setPicked(a.id)} className={`flex size-full items-center gap-2.5 rounded-xl px-2 text-left ${a.id === focus ? "" : "hover:bg-surface"}`} style={a.id === focus ? { background: ANIMAL[a.id].ground } : undefined}>
                <span className={`w-5 text-center text-[14px] tabular-nums ${i < 3 && value != null ? "font-bold" : "text-text-muted"}`}>{value == null ? "" : i + 1}</span>
                <Animal id={a.id} size={30} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
                  {a.name}
                  {data.follow?.id === a.id && <span className="ml-1.5 rounded-full bg-text px-1.5 py-0.5 align-[1px] text-[11px] font-medium text-white">따라가는 중</span>}
                </span>
                {value == null ? (
                  <span className="text-[13px] text-text-secondary">다음 장부터 출발</span>
                ) : (
                  <>
                    <span className="text-[15px] font-semibold tabular-nums">{manwon(value)}</span>
                    <span className={`w-14 text-right text-[13px] tabular-nums ${toneOf(value)}`}>{signed(value)}</span>
                  </>
                )}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </Panel>
  );
}

/** 고른 동물이 어떤 애인지 한 줄로 */
function Focus({ ai }: { ai: CrewAi }) {
  return (
    <Link href={`/ai/${ai.id}`} className="pressable flex items-center gap-4 rounded-[20px] p-3.5 pr-4" style={{ background: ANIMAL[ai.id].ground }}>
      <Animal id={ai.id} size={60} className="bg-white/60!" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-[17px] font-bold">{ai.name}</span>
          <span className="text-[13px] text-text-secondary">{RISK[ai.risk]}</span>
        </span>
        <span className="mt-0.5 block text-[15px] leading-snug">{ai.line}</span>
        <span className="mt-1 block text-[13px] text-text-secondary">
          {ai.startedAt == null ? "오늘 처음 골랐어요. 다음 장에서 사요" : `${ai.holdings ? `지금 ${ai.holdings}종목을 들고 있어요` : "지금은 다 팔고 쉬고 있어요"}. 제일 크게 빠졌을 때는 100만원이 ${manwon(ai.mdd)}이 됐어요`}
        </span>
      </span>
      <ChevronRight size={20} aria-hidden className="shrink-0 text-text-secondary" />
    </Link>
  );
}
