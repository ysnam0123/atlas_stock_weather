import type { Market, Quiz, QuizAnswer } from "@atlas/contracts";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";

/** round번째 문제. 답을 보기 전에 저절로 바뀌지 않게 다시 받지 않는다 */
export const useQuiz = (market: Market, round: number) =>
  useQuery({ queryKey: ["quiz", market, round], queryFn: () => api.get<Quiz>(`/crew/quiz?market=${market}`), staleTime: Infinity, refetchOnWindowFocus: false, placeholderData: keepPreviousData });

export const useQuizAnswer = () => useMutation({ mutationFn: (a: { market: Market; token: string }) => api.post<QuizAnswer>("/crew/quiz", a) });
