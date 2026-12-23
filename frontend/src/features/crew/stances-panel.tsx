"use client";

import type { CrewStance } from "@atlas/contracts";
import Link from "next/link";
import { signed, toneOf } from "@/shared/lib/format";
import { Animal } from "@/shared/ui/animal";
import { Panel } from "@/shared/ui/panel";
import { dayText, EXIT } from "./labels";
import { useCrewStock } from "./use-crew";

const say = (s: CrewStance): string => {
  if (s.state === "buy") return "다음 장에 사려고 해요";
  if (s.state === "sell") return `다음 장에 팔려고 해요${s.reason ? `, ${EXIT[s.reason]}` : ""}`;
  if (s.state === "hold") return `${dayText(s.date!)}에 사서 들고 있어요`;
  return `${dayText(s.date!)}에 ${s.reason ? `${EXIT[s.reason]} ` : ""}팔았어요`;
};
const ORDER: CrewStance["state"][] = ["buy", "sell", "hold", "sold", "none"];

/** AI 동물들은 이 종목을 어떻게 하고 있나 */
export function StancesPanel({ symbol }: { symbol: string }) {
  const { data } = useCrewStock(symbol);
  if (!data) return <Panel aria-busy="true" className="h-40" />;
  const active = data.stances.filter((s) => s.state !== "none").sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
  const none = data.stances.filter((s) => s.state === "none");
  const holding = active.filter((s) => s.state === "hold" || s.state === "sell").length;
  return (
    <Panel aria-labelledby="stance-title">
      <h2 id="stance-title" className="text-[19px] font-bold tracking-[-0.02em]">
        {holding ? `AI ${holding}마리가 들고 있어요` : active.some((s) => s.state === "buy") ? "사려는 AI가 있어요" : "지금 들고 있는 AI가 없어요"}
      </h2>
      {data.stances.length === 0 && <p className="mt-2 text-[15px] leading-relaxed text-text-secondary">AI들은 거래가 많은 보통 주식만 사고팔아요. 이 종목은 그 안에 없어요.</p>}
      <ul className="mt-2">
        {active.map((s) => (
          <li key={s.id} className="border-t border-border first:border-t-0">
            <Link href={`/ai/${s.id}`} className="flex items-center gap-3 rounded-lg py-2.5 hover:bg-surface">
              <Animal id={s.id} size={36} />
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block text-[15px] font-semibold">{s.name}</span>
                <span className="block text-[13px] text-text-secondary">{say(s)}</span>
              </span>
              {s.ret != null && <span className={`text-[15px] font-semibold tabular-nums ${toneOf(s.ret)}`}>{signed(s.ret)}</span>}
            </Link>
          </li>
        ))}
      </ul>
      {active.length > 0 && none.length > 0 && (
        <p className="mt-2 flex items-center gap-2.5 text-[13px] text-text-secondary">
          <span className="flex opacity-60">
            {none.map((s, i) => (
              <Animal key={s.id} id={s.id} size={24} className={i ? "-ml-1.5 ring-2 ring-surface-raised" : ""} />
            ))}
          </span>
          올해 산 적이 없는 AI
        </p>
      )}
    </Panel>
  );
}
