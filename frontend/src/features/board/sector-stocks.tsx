"use client";

import type { BoardPeriod, Market } from "@atlas/contracts";
import Link from "next/link";
import { useMemo, useState } from "react";
import { capText, money } from "@/shared/lib/format";
import { AnimalStack } from "@/shared/ui/animal";
import { Pct } from "@/shared/ui/pct";
import { BOARD_PERIODS } from "./heat";
import { useSector } from "./use-board";

const SORTS = [
  { value: "cap", label: "큰 회사" },
  { value: "up", label: "많이 오른" },
  { value: "down", label: "많이 내린" },
  { value: "ai", label: "AI가 산" },
] as const;
type Sort = (typeof SORTS)[number]["value"];

/** 섹터 하나에 들어 있는 종목 전부. 어떤 AI가 들고 있는지도 같이 */
export function SectorStocks({ market, name, period, className = "" }: { market: Market; name: string; period: BoardPeriod; className?: string }) {
  const { data, isPending, isError } = useSector(market, name);
  const [sort, setSort] = useState<Sort>("cap");
  const stocks = useMemo(() => {
    const list = [...(data?.stocks ?? [])];
    const c = (v: number | null, none: number) => v ?? none;
    if (sort === "up") list.sort((a, b) => c(b.change[period], -1e9) - c(a.change[period], -1e9));
    if (sort === "down") list.sort((a, b) => c(a.change[period], 1e9) - c(b.change[period], 1e9));
    if (sort === "ai") return list.filter((s) => s.by.length).sort((a, b) => b.by.length - a.by.length);
    return list;
  }, [data, sort, period]);

  const label = BOARD_PERIODS.find((p) => p.value === period)!.label;
  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-[21px] font-bold tracking-[-0.02em]">{name}</h2>
        {data && <Pct value={data.change[period]} className="text-[17px] font-semibold" />}
        {data && (
          <span className="text-[13px] text-text-secondary">
            종목 {data.count}개, 하루 동안 {data.up}개 오르고 {data.down}개 내렸어요
          </span>
        )}
      </div>
      <div role="group" aria-label="정렬" className="mt-3 flex flex-wrap gap-1.5">
        {SORTS.map((s) => (
          <button key={s.value} type="button" aria-pressed={sort === s.value} onClick={() => setSort(s.value)} className={`pressable min-h-9 rounded-full px-3.5 text-[13px] font-medium ${sort === s.value ? "bg-text text-white" : "bg-surface text-text-secondary"}`}>
            {s.label} 순
          </button>
        ))}
      </div>
      {isPending ? (
        <div aria-busy="true" className="mt-3 h-64 rounded-2xl bg-surface motion-safe:animate-pulse" />
      ) : isError ? (
        <p className="mt-4 text-[15px] text-text-secondary">종목을 불러오지 못했어요.</p>
      ) : stocks.length === 0 ? (
        <p className="mt-4 text-[15px] text-text-secondary">지금 이 섹터 종목을 들고 있는 AI가 없어요.</p>
      ) : (
        <ol className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {stocks.map((s, i) => (
            <li key={s.symbol} className="border-t border-border first:border-t-0">
              <Link href={`/stocks/${encodeURIComponent(s.symbol)}`} className="flex min-h-14 items-center gap-3 rounded-lg px-1 py-2 hover:bg-surface">
                <span className="w-6 shrink-0 text-center text-[13px] text-text-muted tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{s.name}</span>
                  <span className="block text-[12px] text-text-secondary tabular-nums">{capText(s.cap, market)}</span>
                </span>
                {s.by.length > 0 && <AnimalStack ids={s.by} size={24} max={3} />}
                <span className="w-[104px] shrink-0 text-right tabular-nums">
                  <span className="block text-[15px] font-semibold">{money(s.close, market)}</span>
                  <Pct value={s.change[period]} className="text-[13px]" />
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      <p className="pt-2 text-[12px] text-text-muted">동물 얼굴은 지금 그 종목을 들고 있는 AI예요. 등락은 {label} 기준</p>
    </div>
  );
}
