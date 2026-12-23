"use client";

import type { CrewDetail, CrewFollow, CrewId, CrewResponse, Market } from "@atlas/contracts";
import Link from "next/link";
import { budgetText, openText, RISK, sharesFor } from "@/features/crew/labels";
import { useCrewDetail } from "@/features/crew/use-crew";
import { money } from "@/shared/lib/format";
import { useNow } from "@/shared/lib/use-now";
import { Animal, ANIMAL } from "@/shared/ui/animal";
import { Panel } from "@/shared/ui/panel";

/** 아직 고르지 않았을 때 보여주는 셋. 성격이 다른 순서일 뿐 추천이 아니다 */
const SAMPLES: CrewId[] = ["turtle", "fox", "cheetah"];

/** 내가 따라가는 AI가 다음 장에 하는 일을, 내 돈에 맞춘 주식 수로 */
export function FollowPanel({ data }: { data: CrewResponse }) {
  const follow = data.follow;
  const detail = useCrewDetail(data.market, follow?.id ?? null);
  if (!follow)
    return (
      <Panel aria-labelledby="follow-title">
        <h2 id="follow-title" className="text-[19px] font-bold tracking-[-0.02em]">
          한 마리 골라 따라가기
        </h2>
        <p className="mt-1 text-[14px] leading-snug text-text-secondary">고르면 매일 무엇을 몇 주 사고파는지 여기에 알려줘요.</p>
        <ul className="mt-2">
          {SAMPLES.flatMap((id) => data.ais.find((a) => a.id === id) ?? []).map((a) => (
            <li key={a.id}>
              <Link href={`/ai/${a.id}`} className="flex items-center gap-3 rounded-xl py-1.5 hover:bg-surface">
                <Animal id={a.id} size={40} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="text-[15px] font-semibold">{a.name}</span>
                  <span className="block text-[13px] text-text-secondary">{a.tag}</span>
                </span>
                <span className="text-[13px] text-text-secondary">{RISK[a.risk]}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/ai" className="pressable mt-2 flex min-h-11 items-center justify-center rounded-full bg-primary-tint text-[14px] font-semibold text-primary-text">
          나한테 맞는 동물 찾기
        </Link>
      </Panel>
    );
  return (
    <Panel aria-labelledby="follow-title" style={{ background: ANIMAL[follow.id].ground }}>
      <Link href={`/ai/${follow.id}`} className="flex items-center gap-3">
        <Animal id={follow.id} size={48} className="bg-white/60!" />
        <span>
          <h2 id="follow-title" className="text-[19px] font-bold tracking-[-0.02em]">
            {ANIMAL[follow.id].name} 따라가는 중
          </h2>
          <span className="text-[13px] text-text-secondary">{budgetText(follow.budget, data.market)}으로</span>
        </span>
      </Link>
      {detail.data ? <Todo detail={detail.data} follow={follow} market={data.market} /> : <div aria-busy="true" className="h-24" />}
    </Panel>
  );
}

function Todo({ detail, follow, market }: { detail: CrewDetail; follow: CrewFollow; market: Market }) {
  const now = useNow();
  const open = now ? openText(detail.nextOpen, now) : null;
  const { buys, sells } = detail.orders;
  if (!buys.length && !sells.length)
    return (
      <p className="mt-3 text-[15px] leading-snug">
        다음 장에는 할 일이 없어요. {detail.positions.length ? `들고 있는 ${detail.positions.length}종목을 그대로 둬요.` : "살 만한 자리가 나올 때까지 쉬어요."}
      </p>
    );
  return (
    <div className="mt-3">
      <p className="text-[14px] font-medium">{open ? open.past ? `${open.text}에 산 것과 판 것` : `${open.text}에 살 것과 팔 것` : "다음 장에 할 일"}</p>
      <ul className="mt-1">
        {buys.map((o) => {
          const n = sharesFor(follow.budget, detail.slots, o.close);
          return (
            <li key={o.symbol} className="flex items-baseline justify-between gap-3 border-t border-text/10 py-2 text-[15px]">
              <span className="min-w-0 truncate font-semibold">{o.name}</span>
              <span className="shrink-0 text-[14px]">{n ? `${n}주 사기, 약 ${money(n * o.close, market)}` : `1주가 ${money(o.close, market)}이라 못 사요`}</span>
            </li>
          );
        })}
        {sells.map((o) => (
          <li key={o.symbol} className="flex items-baseline justify-between gap-3 border-t border-text/10 py-2 text-[15px]">
            <span className="min-w-0 truncate font-semibold">{o.name}</span>
            <span className="shrink-0 text-[14px]">들고 있으면 전부 팔기</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
