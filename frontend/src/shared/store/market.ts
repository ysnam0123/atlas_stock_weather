import type { Market } from "@atlas/contracts";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * 지금 보는 시장 (한국 | 미국). 모든 화면이 같이 쓰고 이 브라우저에 기억한다.
 * 서버 렌더와 어긋나지 않게 Providers가 마운트된 뒤 저장값을 불러온다 (skipHydration).
 */
export const useMarket = create<{ market: Market; setMarket: (m: Market) => void }>()(
  persist((set) => ({ market: "kr", setMarket: (market) => set({ market }) }), {
    name: "atlas-market",
    storage: createJSONStorage(() => localStorage),
    skipHydration: true,
  }),
);
