"use client";

import type { Market } from "@atlas/contracts";
import Link from "next/link";
import { Candles } from "@/features/quiz/candles";
import { useQuiz } from "@/features/quiz/use-quiz";
import { Animal, ANIMAL } from "@/shared/ui/animal";
import { Panel } from "@/shared/ui/panel";

/** 홈의 눈 훈련 맛보기: 오늘의 차트 하나 */
export function QuizCard({ market }: { market: Market }) {
  const quiz = useQuiz(market, 0);
  return (
    <Panel aria-labelledby="quiz-title" className="flex flex-col md:max-xl:col-span-2">
      <h2 id="quiz-title" className="text-[19px] font-bold tracking-[-0.02em]">
        나라면 샀을까?
      </h2>
      <p className="mt-1 flex items-center gap-2 text-[14px] text-text-secondary">
        {quiz.data && <Animal id={quiz.data.ai} size={24} />}
        {quiz.data ? `${ANIMAL[quiz.data.ai].name}가 샀던 자리예요. 이름은 가렸어요` : "AI가 샀던 자리를 이름만 가리고 보여줘요"}
      </p>
      <div className="mt-2 min-h-[150px] flex-1">{quiz.data && <Candles quiz={quiz.data} bare />}</div>
      <Link href="/quiz" className="pressable mt-3 flex min-h-11 items-center justify-center rounded-full bg-primary text-[15px] font-semibold text-white hover:bg-primary-hover">
        눈 훈련 하러 가기
      </Link>
    </Panel>
  );
}
