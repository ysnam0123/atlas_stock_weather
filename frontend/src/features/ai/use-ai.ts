import type { AiDuelResponse, FxResponse, Market, TradeInput, TradeRow } from "@atlas/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { myKey } from "@/features/my/use-my";
import { api } from "@/shared/api/client";

export const aiKey = ["ai"] as const;
export const tradesKey = ["trades"] as const;

/** 시장별 AI 계좌. 한국은 따로 열고 따로 돈다 (docs/ai-duel.md 한국 계좌) */
export function useAiDuel(market: Market = "us", enabled = true) {
  return useQuery({
    queryKey: [...aiKey, market],
    queryFn: () => api.get<AiDuelResponse>(market === "kr" ? "/ai?market=kr" : "/ai"),
    enabled,
    // AI가 도는 동안(스캔 몇 분)은 10초마다 다시 본다
    refetchInterval: (q) => (q.state.data?.lastRun?.status === "running" ? 10_000 : false),
  });
}

/** 원/달러 종가 환율. 미국·한국 AI 잔고를 원화로 합칠 때 */
export function useFx() {
  return useQuery({ queryKey: ["fx"], queryFn: () => api.get<FxResponse>("/quotes/fx"), staleTime: 60 * 60_000 });
}

export function useStartAiAccount(market: Market) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (startCapital: number) => api.post<{ id: string }>("/ai/account", { startCapital, market }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiKey }),
  });
}

export function useRunAi(market: Market) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ accepted: string }>(market === "kr" ? "/ai/run?market=kr" : "/ai/run"),
    // 실행이 시작돼 running 기록이 생길 즈음 다시 받는다
    onSuccess: () => setTimeout(() => queryClient.invalidateQueries({ queryKey: aiKey }), 1500),
  });
}

export function useTrades() {
  return useQuery({ queryKey: tradesKey, queryFn: () => api.get<TradeRow[]>("/trades") });
}

/** 매매 기록은 보유 종목·AI 성적에도 영향을 준다 */
function useInvalidateAll() {
  const queryClient = useQueryClient();
  return () => {
    for (const key of [tradesKey, myKey, aiKey, ["symbols"]]) void queryClient.invalidateQueries({ queryKey: key });
  };
}

export function useAddTrade() {
  const done = useInvalidateAll();
  return useMutation({ mutationFn: (input: TradeInput) => api.post("/trades", input), onSuccess: done });
}

export function useDeleteTrade() {
  const done = useInvalidateAll();
  return useMutation({ mutationFn: (id: string) => api.delete(`/trades/${id}`), onSuccess: done });
}
