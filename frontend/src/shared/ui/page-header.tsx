"use client";

import type { Market } from "@atlas/contracts";
import type { ReactNode } from "react";
import { useMarket } from "@/shared/store/market";
import { Segmented } from "./segmented";

const MARKETS = [
  { value: "kr", label: "한국" },
  { value: "us", label: "미국" },
] as const satisfies readonly { value: Market; label: string }[];

/** 화면 맨 위: 제목, 기준 한 줄, 한국 | 미국 전환. 고른 시장은 모든 화면이 같이 쓴다 */
export function PageHeader({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  const { market, setMarket } = useMarket();
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-1 pb-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">{title}</h1>
        {note && <p className="text-[13px] text-text-muted">{note}</p>}
      </div>
      <div className="flex items-center gap-2">
        {children}
        <Segmented label="시장" options={MARKETS} value={market} onChange={setMarket} className="w-[152px]" />
      </div>
    </header>
  );
}
