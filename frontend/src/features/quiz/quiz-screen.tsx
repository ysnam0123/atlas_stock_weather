"use client";

import type { Market, QuizAnswer } from "@atlas/contracts";
import { useState } from "react";
import { EXIT } from "@/features/crew/labels";
import { signed, toneOf } from "@/shared/lib/format";
import { useMarket } from "@/shared/store/market";
import { Animal, ANIMAL } from "@/shared/ui/animal";
import { PageHeader } from "@/shared/ui/page-header";
import { Panel } from "@/shared/ui/panel";
import { Candles } from "./candles";
import { useQuiz, useQuizAnswer } from "./use-quiz";

interface Round {
  bought: boolean;
  ret: number;
}

/** 눈 훈련: AI가 실제로 샀던 자리를 이름과 날짜를 가리고 보여준다. 고르면 그 뒤 차트가 열린다 */
export function QuizScreen() {
  const market = useMarket((s) => s.market);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="눈 훈련" note="진짜 있었던 차트로 연습해요" />
      <Game key={market} market={market} />
    </div>
  );
}

function Game({ market }: { market: Market }) {
  const [round, setRound] = useState(0);
  const [choice, setChoice] = useState<boolean | null>(null);
  const [rounds, setRounds] = useState<Round[]>([]);
  const quiz = useQuiz(market, round);
  const answer = useQuizAnswer();
  const q = quiz.data;
  const a = choice == null ? undefined : answer.data;

  const pick = (bought: boolean) => {
    if (!q || choice != null) return;
    setChoice(bought);
    answer.mutate({ market, token: q.token }, { onSuccess: (r) => setRounds((l) => [...l, { bought, ret: r.ret }]), onError: () => setChoice(null) });
  };
  const next = () => {
    answer.reset();
    setChoice(null);
    setRound((r) => r + 1);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <Panel aria-label="문제">
        <div className="flex items-center gap-3.5">
          {q && <Animal id={q.ai} size={52} />}
          <div className="min-w-0">
            <p className="text-[19px] leading-snug font-bold tracking-[-0.01em]" role="status">
              {a ? <Result a={a} bought={choice!} /> : q ? `${ANIMAL[q.ai].name}는 여기서 샀어요. 나라면?` : quiz.isError ? "문제를 불러오지 못했어요" : "문제를 고르는 중"}
            </p>
            <p className="mt-0.5 text-[14px] text-text-secondary">
              {a ? `${a.name}, ${a.signalDate.replaceAll("-", ". ")}. 그대로 샀다면 ${signed(a.ret)}${a.reason ? ` (${EXIT[a.reason]} 팔았어요)` : ""}` : "이름과 날짜는 가렸어요. 빨강은 오른 날, 파랑은 내린 날이에요"}
            </p>
          </div>
        </div>
        <div className="mt-4 h-[320px] lg:h-[430px]">{q && <Candles quiz={q} answer={a} />}</div>
        {a ? (
          <button type="button" onClick={next} className="pressable mt-4 min-h-13 w-full rounded-full bg-primary text-[17px] font-semibold text-white hover:bg-primary-hover">
            다음 문제
          </button>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button type="button" disabled={!q || choice != null} onClick={() => pick(false)} className="pressable min-h-13 rounded-full bg-surface text-[17px] font-semibold">
              안 산다
            </button>
            <button type="button" disabled={!q || choice != null} onClick={() => pick(true)} className="pressable min-h-13 rounded-full bg-text text-[17px] font-semibold text-white">
              산다
            </button>
          </div>
        )}
      </Panel>
      <Tally rounds={rounds} />
    </div>
  );
}

function Result({ a, bought }: { a: QuizAnswer; bought: boolean }) {
  const right = bought === a.ret > 0;
  return (
    <>
      {right ? (bought ? "잘 샀어요!" : "잘 피했어요!") : bought ? "아쉬워요, 빠졌어요" : "아깝다, 올랐어요"} <span className={toneOf(a.ret)}>{signed(a.ret)}</span>
    </>
  );
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const ENOUGH = 20;

function Tally({ rounds }: { rounds: Round[] }) {
  const mine = avg(rounds.filter((r) => r.bought).map((r) => r.ret));
  const all = avg(rounds.map((r) => r.ret));
  const row = (label: string, v: number | null) => (
    <div className="flex items-baseline justify-between border-t border-border py-2.5 first:border-t-0">
      <dt className="text-[14px] text-text-secondary">{label}</dt>
      <dd className={`text-[19px] font-bold tabular-nums ${toneOf(v)}`}>{v == null ? "아직 없음" : signed(v)}</dd>
    </div>
  );
  return (
    <Panel aria-labelledby="tally-title">
      <h2 id="tally-title" className="text-[19px] font-bold tracking-[-0.02em]">
        내 눈 대 AI
      </h2>
      <dl className="mt-1.5">
        {row("내가 골라 산 것 평균", mine)}
        {row("AI처럼 전부 샀다면", all)}
      </dl>
      <div className="mt-2 flex flex-wrap gap-1.5" aria-label={`${rounds.length}문제 풀었어요`}>
        {Array.from({ length: Math.max(ENOUGH, rounds.length) }, (_, i) => {
          const r = rounds[i];
          const right = r && r.bought === r.ret > 0;
          return (
            <span key={i} className={`grid size-6 place-items-center rounded-full text-[12px] font-bold ${!r ? "bg-surface" : right ? "bg-text text-white" : "bg-text/15 text-text-secondary"}`}>
              {r ? (right ? "O" : "X") : ""}
            </span>
          );
        })}
      </div>
      <p className="mt-3 text-[14px] leading-relaxed text-text-secondary">
        {rounds.length < ENOUGH || mine == null || all == null
          ? `한두 번은 운이에요. ${ENOUGH}문제를 풀면 내 눈이 도움이 되는지 보여요.`
          : mine > all
            ? "골라 산 게 AI보다 나았어요. 내 눈이 도움이 돼요."
            : "골라 산 게 AI보다 못했어요. 규칙을 그대로 따르는 편이 나아요."}
      </p>
      <p className="mt-2 text-[13px] text-text-muted">이 점수는 저장하지 않아요. 화면을 나가면 처음부터예요.</p>
    </Panel>
  );
}
