import type { TradeInput, TradeRow } from "@atlas/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { crewKey } from "@/features/crew/use-crew";
import { api } from "@/shared/api/client";
import { myKey } from "./use-my";

const tradesKey = ["trades"] as const;

export const useTrades = () => useQuery({ queryKey: tradesKey, queryFn: () => api.get<TradeRow[]>("/trades") });

/** 매매 기록은 보유 종목도 바꾼다 */
function useInvalidateAll() {
  const queryClient = useQueryClient();
  return () => {
    for (const key of [tradesKey, myKey, crewKey, ["symbols"]]) void queryClient.invalidateQueries({ queryKey: key });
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
