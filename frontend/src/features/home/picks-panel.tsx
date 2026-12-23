"use client";

import type { CrewId, CrewResponse, Market } from "@atlas/contracts";
import Link from "next/link";
import { dayText, openText } from "@/features/crew/labels";
import { money } from "@/shared/lib/format";
import { useNow } from "@/shared/lib/use-now";
import { ANIMAL, AnimalStack } from "@/shared/ui/animal";
import { Panel } from "@/shared/ui/panel";
import { Pct } from "@/shared/ui/pct";
import { Sparkline } from "@/shared/ui/sparkline";

interface Card {
  symbol: string;
  name: string;
  close: number;
  changePct: number | null;
  spark: number[];
  by: CrewId[];
  why?: string;
}

/** AI들이 고른 종목: 다음 장에서 살 것 → 마지막 장에서 산 것 → 여러 마리가 같이 들고 있는 것 */
export function PicksPanel({ data }: { data: CrewResponse }) {
  const now = useNow();
  const next = data.picks.filter((p) => p.when === "next");
  const today = data.picks.filter((p) => p.when === "today");
  const open = data.nextOpen && now ? openText(data.nextOpen, now) : null;

  return (
    <Panel aria-labelledby="picks-title" className="@container">
      <h2 id="picks-title" className="text-[21px] font-bold tracking-[-0.02em]">
        {next.length === 0 ? "지금은 새로 살 종목이 없어요" : open ? `${open.text}에 AI들이 ${open.past ? "산" : "살"} 종목` : "AI들이 살 종목"}
      </h2>
      <p className="mt-0.5 text-[13px] text-text-secondary">장이 열리자마자 사는 모의 매매예요. 진짜로 살지는 내가 정해요.</p>
      {next.length > 0 && <Cards cards={next} market={data.market} />}
      {today.length > 0 && (
        <>
          <h3 className="mt-6 text-[17px] font-bold">{data.asOf && dayText(data.asOf)}에 산 종목</h3>
          <Cards cards={today} market={data.market} />
        </>
      )}
      {next.length + today.length < 9 && data.shared.length > 0 && (
        <>
          <h3 className="mt-6 text-[17px] font-bold">여러 마리가 같이 들고 있는 종목</h3>
          <ul className="mt-2 grid gap-x-8 @min-[620px]:grid-cols-2">
            {data.shared.map((s) => (
              <li key={s.symbol} className="border-t border-border [&:first-child]:border-t-0 @min-[620px]:[&:nth-child(2)]:border-t-0">
                <Link href={`/stocks/${encodeURIComponent(s.symbol)}`} className="flex min-h-13 items-center gap-3 rounded-lg py-1.5 hover:bg-surface">
                  <AnimalStack ids={s.by} size={28} />
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{s.name}</span>
                  <span className="shrink-0 text-right text-[14px] tabular-nums">
                    {money(s.close, data.market)} <Pct value={s.changePct} className="ml-1 text-[13px]" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

/** 고른 동물의 색을 바탕에 깔아 누가 골랐는지 멀리서도 보인다 */
function Cards({ cards, market }: { cards: Card[]; market: Market }) {
  // 좁으면 옆으로 넘기고, 넓으면 네 칸씩
  return (
    <ul className="-mx-5 mt-3 flex snap-x scroll-px-5 gap-2.5 overflow-x-auto px-5 pb-1 @min-[480px]:mx-0 @min-[480px]:grid @min-[480px]:grid-cols-2 @min-[480px]:overflow-visible @min-[480px]:px-0 @min-[480px]:pb-0 @min-[680px]:grid-cols-4">
      {cards.map((c) => (
        <li key={c.symbol} className="w-[196px] shrink-0 snap-start @min-[480px]:w-auto">
          <Link href={`/stocks/${encodeURIComponent(c.symbol)}`} className="pressable flex h-full flex-col rounded-[18px] p-3.5" style={{ background: `color-mix(in srgb, ${ANIMAL[c.by[0]].ground} 62%, white)` }}>
            <span className="flex items-center gap-2">
              <AnimalStack ids={c.by} size={30} />
              <span className="truncate text-[13px] font-medium text-text-secondary">{c.by.length === 1 ? ANIMAL[c.by[0]].name : `${c.by.length}마리`}</span>
            </span>
            <span className="mt-2.5 truncate text-[16px] font-bold">{c.name}</span>
            <span className="text-[13px] tabular-nums">
              {money(c.close, market)} <Pct value={c.changePct} />
            </span>
            <Sparkline values={c.spark} label={`${c.name} 최근 흐름`} color={ANIMAL[c.by[0]].line} className="mt-2.5 h-9" />
            {c.why && <span className="mt-2.5 line-clamp-3 text-[13px] leading-[1.45]">{c.why}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
