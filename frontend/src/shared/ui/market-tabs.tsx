"use client";

import type { Market } from "@atlas/contracts";
import { useState } from "react";
import { marketName } from "@/shared/lib/format";
import { TextTabs } from "./text-tabs";

/**
 * 한국 결과는 아침(08:40 KRX 자료 뒤), 미국 결과는 오후(13:30 장 마감 분석 뒤)에 나온다.
 * 그 사이(오전 8:30~오후 1:30)는 한국이 더 새 소식이라 먼저 연다.
 */
export const freshMarket = (now: Date): Market => {
  const kst = ((now.getUTCHours() + 9) % 24) + now.getUTCMinutes() / 60;
  return kst >= 8.5 && kst < 13.5 ? "kr" : "us";
};

/** 볼 수 있는 시장 중 지금 고른 시장. 사용자가 누르기 전에는 더 새 소식인 시장 */
export function useMarketTab(markets: Market[], now: Date) {
  const [picked, setPicked] = useState<Market | null>(null);
  const fresh = freshMarket(now);
  const market = picked && markets.includes(picked) ? picked : markets.includes(fresh) ? fresh : (markets[0] ?? "us");
  return [market, setPicked] as const;
}

/**
 * 패널 제목 옆 미국 | 한국 전환 (홈의 시장에서 있었던 일, AI 매수 후보가 같이 쓴다).
 * 시장이 하나면 아무것도 그리지 않는다. 바뀌는 영역에는 `${idPrefix}-panel`을 단다.
 */
export function MarketTabs({ markets, value, onChange, idPrefix }: { markets: Market[]; value: Market; onChange: (m: Market) => void; idPrefix: string }) {
  if (markets.length < 2) return null;
  return <TextTabs size="sm" tabs={markets.map((m) => ({ value: m, label: marketName(m) }))} value={value} onChange={onChange} idPrefix={idPrefix} />;
}
