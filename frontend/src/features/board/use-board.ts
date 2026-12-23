import type { BoardResponse, BoardSectorResponse, HomeResponse, Market } from "@atlas/contracts";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";

export const useBoard = (market: Market) => useQuery({ queryKey: ["board", market], queryFn: () => api.get<BoardResponse>(`/board?market=${market}`) });

/** 섹터 하나의 모든 종목. 누를 때 받는다 */
export const useSector = (market: Market, name: string | null) =>
  useQuery({ queryKey: ["board", market, name], queryFn: () => api.get<BoardSectorResponse>(`/board/sector?name=${encodeURIComponent(name!)}&market=${market}`), enabled: name != null });

/** 어제 시장에서 있었던 일, 내 종목 소식, 실적 일정 */
export const useNews = (market: Market) => useQuery({ queryKey: ["home", market], queryFn: () => api.get<HomeResponse>(market === "kr" ? "/home?market=kr" : "/home") });
