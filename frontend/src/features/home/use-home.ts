import type { HomeResponse, Market } from "@atlas/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/shared/api/client";

export const homeKey = ["home"] as const;

/** 시장별 홈 묶음. 한국(kr)은 날씨·흐름만 온다. 일정·소식은 미국 응답에 있다 */
export function useHome(market: Market = "us", enabled = true) {
  return useQuery({
    queryKey: [...homeKey, market],
    queryFn: () => api.get<HomeResponse>(market === "kr" ? "/home?market=kr" : "/home"),
    enabled,
    // 분석이 도는 동안만 5초마다 다시 본다
    refetchInterval: (query) => (query.state.data?.run?.status === "running" ? 5_000 : false),
  });
}

/** 수동 분석 실행. 서버는 바로 202를 주고 뒤에서 돈다 */
export function useRunMarketDaily() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ accepted: string }>("/runs/market_daily"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: homeKey }),
  });
}
