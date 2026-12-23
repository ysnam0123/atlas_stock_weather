"use client";

import type { Market } from "@atlas/contracts";
import Link from "next/link";
import { useCrew } from "@/features/crew/use-crew";
import { priceView, useQuotes } from "@/shared/hooks/use-quotes";
import { money, signed, toneOf } from "@/shared/lib/format";
import { ANIMAL, AnimalStack } from "@/shared/ui/animal";
import { Panel } from "@/shared/ui/panel";

/** 내 종목을 AI들은 어떻게 보나: 누가 같이 들고 있나, AI라면 벌써 팔았을 만큼 빠졌나 */
export function MinePanel() {
  const kr = useCrew("kr");
  const us = useCrew("us");
  const of = (market: Market, list = market === "kr" ? kr.data?.mine : us.data?.mine) => (list ?? []).map((m) => ({ ...m, market }));
  const mine = [...of("kr"), ...of("us")];
  // 지금 가격이 있으면 그 값으로 보여준다. 판 기준에 닿았는지(brokenStop)는 종가로 본 그대로 둔다
  const { quotes } = useQuotes(mine.map((m) => m.symbol));
  const rows = mine.map((m) => {
    const view = priceView(quotes.get(m.symbol), { market: m.market, lastClose: m.close, changePct: null });
    const price = view.price ?? m.close;
    return { ...m, price, note: view.note, now: ((1 + m.ret / 100) * price) / m.close * 100 - 100 };
  });
  return (
    <Panel aria-labelledby="mine-title">
      <h2 id="mine-title" className="text-[19px] font-bold tracking-[-0.02em]">
        내 종목
      </h2>
      {mine.length === 0 ? (
        <p className="mt-2 text-[14px] leading-relaxed text-text-secondary">갖고 있는 종목을 넣으면 AI들도 그 종목을 들고 있는지, 언제 팔았는지 보여줘요.</p>
      ) : (
        <ul className="mt-1">
          {rows.map((m) => (
            <li key={m.symbol} className="border-t border-border first:border-t-0">
              <Link href={`/stocks/${encodeURIComponent(m.symbol)}`} className="block rounded-lg py-2.5 hover:bg-surface">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-[16px] font-semibold">{m.name}</span>
                  <span className="shrink-0 text-[15px] tabular-nums">
                    {money(m.price, m.market)} <span className={`ml-1 font-semibold ${toneOf(m.now)}`}>{signed(m.now)}</span>
                  </span>
                </span>
                <span className="mt-1.5 flex items-center gap-2 text-[13px] leading-snug text-text-secondary">
                  {m.by.length > 0 && <AnimalStack ids={m.by} size={24} />}
                  <span className="min-w-0 flex-1">{m.by.length > 0 ? `${m.by.map((i) => ANIMAL[i].name).join(", ")}도 들고 있어요` : "지금 들고 있는 AI가 없어요"}</span>
                  <span className="shrink-0 self-start text-[12px] text-text-muted">{m.note === "종가" ? "마감 가격" : `토스 ${m.note}`}</span>
                </span>
                {m.brokenStop != null && <span className="mt-1.5 block text-[13px] leading-snug">매일 사고파는 AI들은 산 값에서 8% 빠지면 팔아요. 그 기준이면 {money(m.brokenStop, m.market)}에서 팔았을 거예요.</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/my" className="pressable mt-2 inline-flex min-h-11 items-center text-[14px] font-semibold text-primary-text">
        {mine.length ? "내 종목 전부 보기" : "종목 넣기"}
      </Link>
    </Panel>
  );
}
