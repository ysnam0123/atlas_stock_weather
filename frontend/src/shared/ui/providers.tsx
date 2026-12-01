"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect } from "react";
import { useMarketView } from "@/shared/store/market-view";

let browserQueryClient: QueryClient | undefined;

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      // 분석 결과는 하루 몇 번만 바뀐다. 탭에 돌아올 때만 다시 확인한다
      queries: { staleTime: 60_000, retry: 1 },
    },
  });
}

function getQueryClient() {
  // 서버 렌더는 요청마다 새로, 브라우저는 하나를 계속 쓴다
  if (typeof window === "undefined") return makeQueryClient();
  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
}

export function Providers({ children }: { children: ReactNode }) {
  // 브라우저에 기억해 둔 시장 보기(전체·미국·한국)는 마운트 뒤에 불러온다 (서버 렌더와 어긋나지 않게)
  useEffect(() => {
    void useMarketView.persist.rehydrate();
  }, []);
  return <QueryClientProvider client={getQueryClient()}>{children}</QueryClientProvider>;
}
