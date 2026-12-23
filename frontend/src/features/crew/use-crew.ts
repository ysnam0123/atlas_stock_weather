import type { CrewDetail, CrewFollow, CrewId, CrewResponse, CrewStock, Market } from "@atlas/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/shared/api/client";

export const crewKey = ["crew"] as const;

export const useCrew = (market: Market) => useQuery({ queryKey: [...crewKey, market], queryFn: () => api.get<CrewResponse>(`/crew?market=${market}`) });

export const useCrewDetail = (market: Market, id: CrewId | null) =>
  useQuery({ queryKey: [...crewKey, market, "ai", id], queryFn: () => api.get<CrewDetail>(`/crew/${id}?market=${market}`), enabled: id != null });

export const useCrewStock = (symbol: string) => useQuery({ queryKey: [...crewKey, "stock", symbol], queryFn: () => api.get<CrewStock>(`/crew/stocks/${encodeURIComponent(symbol)}`) });

/** 따라갈 AI를 정하거나(null이면 그만두거나) 돈을 바꾼다. 주문은 하지 않는다 */
export function useFollow(market: Market) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (f: CrewFollow | null) => api.put<CrewFollow | null>("/crew/follow", { market, id: f?.id ?? null, budget: f?.budget ?? 0 }),
    onMutate: (f) => {
      const key = [...crewKey, market];
      const before = queryClient.getQueryData<CrewResponse>(key);
      if (before) queryClient.setQueryData<CrewResponse>(key, { ...before, follow: f });
      return { before };
    },
    onError: (_e, _f, ctx) => queryClient.setQueryData([...crewKey, market], ctx?.before),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...crewKey, market], exact: true }),
  });
}
