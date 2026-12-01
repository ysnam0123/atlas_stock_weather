import type { Market } from "@atlas/contracts";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type MarketView = "all" | Market;

export const MARKET_VIEW_OPTIONS = [
  { value: "all", label: "전체" },
  { value: "us", label: "미국" },
  { value: "kr", label: "한국" },
] as const satisfies readonly { value: MarketView; label: string }[];

/**
 * 어느 시장을 볼지 (홈·시장 화면 맨 위 전환). UI 상태라 Zustand에 두고, 고른 값은 이 브라우저에 기억한다.
 * 서버 렌더와 어긋나지 않게 처음엔 "all"로 그리고, Providers가 마운트된 뒤 저장값을 불러온다 (skipHydration).
 */
export const useMarketView = create<{ view: MarketView; setView: (v: MarketView) => void }>()(
  persist((set) => ({ view: "all", setView: (view) => set({ view }) }), {
    name: "atlas-market-view",
    storage: createJSONStorage(() => localStorage),
    skipHydration: true,
  }),
);

/** 이 시장의 것을 지금 보여줄지 */
export const inView = (market: Market, view: MarketView) => view === "all" || view === market;
