"use client";

import type { CrewId, CrewResponse, CrewTick } from "@atlas/contracts";
import Link from "next/link";
import { dayText, EXIT, openText } from "@/features/crew/labels";
import { signed, toneOf } from "@/shared/lib/format";
import { useNow } from "@/shared/lib/use-now";
import { Animal, ANIMAL } from "@/shared/ui/animal";
import { Panel } from "@/shared/ui/panel";

interface Act extends CrewTick {
  by: CrewId;
}

/** 받침이 있으면 "을", 없으면 "를". 영문과 숫자는 읽는 소리로 (엘·엠·엔·알, 영·일·삼·육·칠·팔) */
const object = (word: string) => {
  const last = word.at(-1) ?? "";
  const c = last.charCodeAt(0) - 0xac00;
  const closed = c >= 0 && c < 11172 ? c % 28 > 0 : /[lmnr013678]/i.test(last);
  return closed ? "을" : "를";
};

const SHOWN = 7;

/** AI들이 판 것과 팔 것, 쉬는 중인 AI. 산 종목은 옆 카드에 있다 */
export function ActivityPanel({ data }: { data: CrewResponse }) {
  const now = useNow();
  const of = (pick: (a: CrewResponse["ais"][number]) => CrewTick[]): Act[] => data.ais.flatMap((a) => pick(a).map((t) => ({ ...t, by: a.id })));
  const selling = of((a) => a.next.sells);
  const sold = of((a) => a.sold);
  const resting = data.ais.filter((a) => a.next.closed);
  const open = data.nextOpen && now ? openText(data.nextOpen, now) : null;
  const row = (t: Act, done: boolean) => (
    <li key={`${t.by}-${t.symbol}`}>
      <Link href={`/stocks/${encodeURIComponent(t.symbol)}`} className="flex items-start gap-2.5 rounded-lg py-2 hover:bg-surface">
        <Animal id={t.by} size={30} />
        <span className="min-w-0 flex-1 text-[14px] leading-snug">
          <span className="font-semibold">{t.name}</span>
          {object(t.name)} {done ? "팔았어요" : "팔아요"}
          {t.reason && <span className="block text-[13px] text-text-secondary">{EXIT[t.reason]}</span>}
        </span>
        {t.ret != null && <span className={`shrink-0 text-[14px] font-semibold tabular-nums ${toneOf(t.ret)}`}>{signed(t.ret)}</span>}
      </Link>
    </li>
  );

  return (
    <Panel aria-labelledby="act-title" className="flex-1">
      <h2 id="act-title" className="text-[19px] font-bold tracking-[-0.02em]">
        AI들이 파는 종목
      </h2>
      {selling.length > 0 && (
        <>
          <h3 className="mt-2 text-[13px] font-medium text-text-secondary">{open ? `${open.text}에` : "다음 장에"}</h3>
          <ul>{selling.slice(0, SHOWN).map((t) => row(t, open?.past ?? false))}</ul>
        </>
      )}
      {sold.length > 0 && (
        <>
          <h3 className="mt-2 text-[13px] font-medium text-text-secondary">{data.asOf && dayText(data.asOf)}에</h3>
          <ul>{sold.slice(0, SHOWN).map((t) => row(t, true))}</ul>
        </>
      )}
      {selling.length + sold.length === 0 && <p className="mt-2 text-[14px] text-text-secondary">판 종목도, 팔 종목도 없어요.</p>}
      {resting.length > 0 && (
        <p className="mt-3 flex items-center gap-2.5 rounded-2xl bg-surface p-3 text-[13px] leading-snug">
          <span className="flex">
            {resting.map((a, i) => (
              <Animal key={a.id} id={a.id} size={28} className={i ? "-ml-2 ring-2 ring-surface" : ""} />
            ))}
          </span>
          <span>
            {resting.map((a) => ANIMAL[a.id].name).join(", ")}
            {object(ANIMAL[resting.at(-1)!.id].name) === "을" ? "은" : "는"} 시장이 약해서 새로 안 사고 쉬어요
          </span>
        </p>
      )}
    </Panel>
  );
}
