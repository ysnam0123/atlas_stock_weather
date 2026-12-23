"use client";

import type { CrewClosed, CrewDetail, CrewId, CrewPosition, Market } from "@atlas/contracts";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useMemo, useState } from "react";
import { manwon, money, signed, toneOf } from "@/shared/lib/format";
import { useNow } from "@/shared/lib/use-now";
import { useMarket } from "@/shared/store/market";
import { Animal, ANIMAL } from "@/shared/ui/animal";
import { LoadError, Skeleton } from "@/shared/ui/loading";
import { PageHeader } from "@/shared/ui/page-header";
import { Panel } from "@/shared/ui/panel";
import { Segmented } from "@/shared/ui/segmented";
import { Risk } from "./crew-screen";
import { BUDGETS, budgetText, dayText, EXIT, openText, RACE_DAYS, RACE_PERIODS, type RacePeriod, sharesFor } from "./labels";
import { RaceChart, rebase } from "./race-chart";
import { useCrew, useCrewDetail, useFollow } from "./use-crew";

const H2 = "text-[19px] font-bold tracking-[-0.02em]";

/** AI 한 마리: 어떤 성격이고, 지금까지 어땠고, 지금 무엇을 들고 있고, 따라 하려면 무엇을 하면 되나 */
export function AiScreen({ id }: { id: CrewId }) {
  const market = useMarket((s) => s.market);
  const { data, isPending, isError, refetch } = useCrewDetail(market, id);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={ANIMAL[id].name}
        note={
          <Link href="/ai" className="inline-flex min-h-9 items-center gap-0.5 font-medium hover:text-text">
            <ChevronLeft size={15} aria-hidden />
            AI 동물 전부
          </Link>
        }
      />
      {isPending ? <Skeleton className="h-[80vh]" /> : isError ? <LoadError what={`${ANIMAL[id].name} 기록을`} onRetry={() => void refetch()} /> : <Detail key={market} d={data} />}
    </div>
  );
}

function Detail({ d }: { d: CrewDetail }) {
  const { ai } = d;
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Panel aria-label="성격" className="flex flex-col" style={{ background: ANIMAL[ai.id].ground }}>
          <div className="flex items-center gap-4 lg:flex-col lg:items-start">
            <Animal id={ai.id} size={132} className="bg-white/60!" />
            <div>
              <p className="text-[20px] font-bold tracking-[-0.02em]">{ai.tag}</p>
              <Risk level={ai.risk} />
            </div>
          </div>
          <p className="mt-4 text-[17px] leading-snug font-medium">{ai.line}</p>
          <dl className="mt-4 space-y-3 text-[15px] leading-snug">
            {[
              ["이럴 때 사요", ai.buys],
              ["이럴 때 팔아요", ai.sells],
              ["얼마나 자주", ai.pace],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-[13px] text-text-secondary">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        <History d={d} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <Follow d={d} />
          <Closed closed={d.closed} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Orders d={d} />
          <Holdings positions={d.positions} market={d.market} />
        </div>
      </div>
      {d.notes.length > 0 && (
        <Panel aria-labelledby="notes-title">
          <h2 id="notes-title" className={H2}>
            부엉이의 생각
          </h2>
          <ul className="mt-2">
            {d.notes.map((n) => (
              <li key={n.date} className="border-t border-border py-3 first:border-t-0">
                <p className="text-[13px] text-text-muted">{dayText(n.date)}</p>
                <p className="mt-0.5 font-serif text-[16px] leading-relaxed">{n.text}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <p className="px-2 text-[13px] leading-relaxed text-text-secondary">
        규칙 출처는 {ai.source}예요. 12월 23일 전 기록은 지난 가격에 규칙을 그대로 대 본 계산이고, 수수료와 세금은 뺐어요. 모의 계좌라 실제 주문은 나가지 않아요.
      </p>
    </>
  );
}

function History({ d }: { d: CrewDetail }) {
  const { ai } = d;
  const [period, setPeriod] = useState<RacePeriod>("ytd");
  const [scrub, setScrub] = useState<number | null>(null);
  const from = Math.max(0, d.dates.length - 1 - RACE_DAYS[period]);
  const dates = useMemo(() => d.dates.slice(from), [d.dates, from]);
  // 견주는 상대는 시장을 그냥 들고 있는 나무늘보
  const runners = useMemo(
    () => [{ id: ai.id, values: rebase(ai.curve, from) }, ...(ai.id === "sloth" ? [] : [{ id: "sloth" as const, values: rebase(d.index.curve, from) }])],
    [ai, d.index.curve, from],
  );
  const last = dates.length - 1;
  const at = Math.min(scrub ?? last, last);
  const now = runners[0].values[at];
  const base = runners[1]?.values[at];

  if (ai.startedAt == null || d.dates.length < 2)
    return (
      <Panel aria-labelledby="hist-title" className="flex flex-col">
        <h2 id="hist-title" className={H2}>
          이제 막 출발해요
        </h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-text-secondary">첫 종목을 골랐어요. 다음 장이 열리면 사고, 그다음 날부터 여기에 달리는 선이 그려져요.</p>
      </Panel>
    );
  return (
    <Panel aria-labelledby="hist-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="hist-title" className="text-[14px] text-text-secondary">
            {RACE_PERIODS.find((p) => p.value === period)!.label === "올해" ? "올해 초에" : `${RACE_PERIODS.find((p) => p.value === period)!.label} 전에`} 100만원을 맡겼다면
          </h2>
          <p className="text-[32px] leading-tight font-bold tracking-[-0.03em] tabular-nums">
            {now == null ? "출발 전" : manwon(now)} {now != null && <span className={`text-[17px] font-semibold tracking-normal ${toneOf(now)}`}>{signed(now)}</span>}
          </p>
          {base != null && <p className="text-[14px] text-text-secondary">같은 돈으로 {d.index.label} 전체를 사 두기만 했다면 {manwon(base)}</p>}
        </div>
        <Segmented label="기간" options={RACE_PERIODS} value={period} onChange={setPeriod} className="[&_button]:px-3" />
      </div>
      <RaceChart dates={dates} runners={runners} focus={ai.id} at={at} onScrub={setScrub} className="mt-3 h-[260px]" />
      <dl className="mt-3 grid grid-cols-3 gap-3 border-t border-border pt-3 text-[13px] text-text-secondary">
        <div>
          <dt>제일 크게 빠졌을 때</dt>
          <dd className="text-[17px] font-bold text-text tabular-nums">{manwon(ai.mdd)}</dd>
        </div>
        <div>
          <dt>사고판 횟수</dt>
          <dd className="text-[17px] font-bold text-text tabular-nums">{ai.trades}번</dd>
        </div>
        <div>
          <dt>열 번 팔면 번 횟수</dt>
          <dd className="text-[17px] font-bold text-text tabular-nums">{ai.winRate == null ? "아직 없음" : `${Math.round(ai.winRate / 10)}번`}</dd>
        </div>
      </dl>
      {d.months.length > 1 && <Months d={d} />}
    </Panel>
  );
}

/** 달마다 이 AI가 시장보다 나았나 */
function Months({ d }: { d: CrewDetail }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[560px] text-center text-[13px] tabular-nums">
        <caption className="sr-only">달마다 성적 (%)</caption>
        <thead>
          <tr className="text-text-muted">
            <th scope="col" className="w-20 py-1 text-left font-medium">
              달마다 (%)
            </th>
            {d.months.map((m) => (
              <th key={m.month} scope="col" className="font-medium">
                {Number(m.month.slice(5))}월
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(["ai", "index"] as const).map((k) => (
            <tr key={k} className="border-t border-border">
              <th scope="row" className="py-1.5 text-left font-medium">
                {k === "ai" ? d.ai.name : "시장"}
              </th>
              {d.months.map((m) => (
                <td key={m.month} className={toneOf(m[k])}>
                  {signed(m[k], 0).replace("%", "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 따라가기: 돈을 고르면 무엇을 몇 주 사면 되는지. 주문은 증권사 앱에서 직접 한다 */
function Follow({ d }: { d: CrewDetail }) {
  const { market, ai, slots } = d;
  const crew = useCrew(market);
  const follow = useFollow(market);
  const current = crew.data?.follow;
  const mine = current?.id === ai.id;
  const [picked, setPicked] = useState<number | null>(null);
  const budget = picked ?? (mine ? current!.budget : BUDGETS[market][1]);
  // 30종목·지수를 통째로 들고 가는 AI는 지금 들고 있는 걸 그대로 사면 된다. 매일 사고파는 AI는 다음에 새로 사는 것부터
  const copy = slots !== 10;
  const rows = copy ? d.positions.map((p) => ({ symbol: p.symbol, name: p.name, price: p.close })) : d.orders.buys.map((o) => ({ symbol: o.symbol, name: o.name, price: o.close }));
  const list = rows.map((r) => ({ ...r, shares: sharesFor(budget, slots, r.price) }));
  const buyable = list.filter((r) => r.shares > 0);
  const spend = buyable.reduce((a, r) => a + r.shares * r.price, 0);

  return (
    <Panel aria-labelledby="follow-title">
      <h2 id="follow-title" className={H2}>
        얼마로 따라가 볼까요?
      </h2>
      <div role="radiogroup" aria-label="따라갈 돈" className="mt-3 grid grid-cols-3 gap-2">
        {BUDGETS[market].map((b) => (
          <button key={b} type="button" role="radio" aria-checked={budget === b} onClick={() => (setPicked(b), mine && follow.mutate({ id: ai.id, budget: b }))} className={`pressable min-h-11 rounded-2xl text-[15px] font-semibold ${budget === b ? "bg-text text-white" : "bg-surface"}`}>
            {budgetText(b, market)}
          </button>
        ))}
      </div>
      <p className="mt-3 text-[14px] leading-relaxed text-text-secondary">
        {slots === 1 ? "돈을 한 번에 지수 하나에 넣어요." : `돈을 ${slots}칸으로 똑같이 나눠서 한 종목에 ${money(budget / slots, market)}씩 넣어요.`}{" "}
        {copy ? "지금 들고 있는 걸 그대로 사면 같은 출발이에요." : "이미 들고 있는 종목은 산 때가 달라서, 새로 사는 종목부터 따라가요."}
      </p>
      {list.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-surface p-3.5 text-[15px]">{d.positions.length === 0 && ai.next.closed ? "지금은 시장이 약해서 쉬고 있어요. 다시 사기 시작하면 알려줘요." : "다음 장에 새로 사는 종목이 없어요. 생기면 홈에서 알려줘요."}</p>
      ) : (
        <>
          <ul className="mt-2 max-h-[264px] overflow-y-auto">
            {list.map((r) => (
              <li key={r.symbol} className="flex items-baseline justify-between gap-3 border-t border-border py-2 text-[15px] first:border-t-0">
                <span className={`min-w-0 truncate font-semibold ${r.shares ? "" : "text-text-muted"}`}>{r.name}</span>
                <span className="shrink-0 text-[14px] tabular-nums">{r.shares ? <><b>{r.shares}주</b>, {money(r.shares * r.price, market)}</> : <span className="text-text-muted">1주가 {money(r.price, market)}이라 못 사요</span>}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[14px] text-text-secondary">
            {buyable.length}종목에 {money(spend, market)}을 쓰게 돼요.
            {buyable.length < list.length && ` ${list.length - buyable.length}종목은 1주 값이 한 칸보다 비싸서, 돈을 늘리지 않으면 똑같이 따라갈 수 없어요.`}
          </p>
        </>
      )}
      <button type="button" disabled={follow.isPending} onClick={() => follow.mutate(mine ? null : { id: ai.id, budget })} className={`pressable mt-4 min-h-12 w-full rounded-full text-[16px] font-semibold ${mine ? "bg-surface" : "bg-primary text-white hover:bg-primary-hover"}`}>
        {mine ? "그만 따라가기" : `${ai.name} 따라가기`}
      </button>
      {follow.isError && <p className="mt-2 text-[13px] text-primary-text">저장하지 못했어요. 다시 눌러 주세요.</p>}
      <p className="mt-2 text-[13px] text-text-secondary">따라가면 홈에서 매일 할 일을 알려줘요. 주문은 증권사 앱에서 직접 해요.</p>
    </Panel>
  );
}

function Orders({ d }: { d: CrewDetail }) {
  const now = useNow();
  const open = now ? openText(d.nextOpen, now) : null;
  const { buys, sells } = d.orders;
  return (
    <Panel aria-labelledby="orders-title">
      <h2 id="orders-title" className={H2}>
        {open ? open.past ? `${open.text}에 산 것과 판 것` : `${open.text}에 살 것과 팔 것` : "다음 장에 할 일"}
      </h2>
      {buys.length + sells.length === 0 && (
        <p className="mt-2 text-[15px] leading-relaxed text-text-secondary">{d.ai.next.closed ? "시장이 약해서 새로 사지 않고 쉬어요." : `${open?.past ? "아무것도 안 했어요" : "아무것도 안 해요"}. 들고 있는 걸 그대로 둬요.`}</p>
      )}
      <ul className="mt-1">
        {buys.map((o) => (
          <Row key={o.symbol} symbol={o.symbol} right={<>{money(o.close, d.market)}</>} sub={o.stop != null ? `${o.why} ${money(o.stop, d.market)} 아래로 빠지면 팔아요.` : o.why}>
            <Tag tone="buy">사기</Tag> {o.name}
          </Row>
        ))}
        {sells.map((o) => (
          <Row key={o.symbol} symbol={o.symbol} right={<span className={toneOf(o.ret)}>{signed(o.ret)}</span>} sub={o.why || `${EXIT[d.ai.next.sells.find((s) => s.symbol === o.symbol)?.reason ?? "time"]} 팔아요`}>
            <Tag tone="sell">팔기</Tag> {o.name}
          </Row>
        ))}
      </ul>
    </Panel>
  );
}

function Tag({ tone, children }: { tone: "buy" | "sell"; children: ReactNode }) {
  return <span className={`mr-1 rounded-md px-1.5 py-0.5 text-[12px] font-semibold ${tone === "buy" ? "bg-up/10 text-up" : "bg-down/10 text-down"}`}>{children}</span>;
}

function Row({ symbol, children, sub, right }: { symbol: string; children: ReactNode; sub: ReactNode; right: ReactNode }) {
  return (
    <li className="border-t border-border first:border-t-0">
      <Link href={`/stocks/${encodeURIComponent(symbol)}`} className="flex items-start justify-between gap-4 rounded-lg py-2.5 hover:bg-surface">
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold">{children}</span>
          <span className="mt-0.5 block text-[13px] leading-snug text-text-secondary">{sub}</span>
        </span>
        <span className="shrink-0 text-right text-[15px] font-semibold tabular-nums">{right}</span>
      </Link>
    </li>
  );
}

function Holdings({ positions, market }: { positions: CrewPosition[]; market: Market }) {
  return (
    <Panel aria-labelledby="hold-title">
      <h2 id="hold-title" className={H2}>
        지금 들고 있는 종목 {positions.length > 0 && <span className="font-medium text-text-muted">{positions.length}</span>}
      </h2>
      {positions.length === 0 ? (
        <p className="mt-2 text-[15px] text-text-secondary">다 팔고 현금으로 쉬고 있어요.</p>
      ) : (
        <ul className="mt-1 max-h-[800px] overflow-y-auto">
          {positions.map((p) => (
            <Row key={p.symbol} symbol={p.symbol} right={<span className={toneOf(p.ret)}>{signed(p.ret)}</span>} sub={`${dayText(p.entryDate)} ${money(p.entry, market)}에 사서 지금 ${money(p.close, market)}${p.stop != null ? `, ${money(p.stop, market)} 아래면 팔아요` : ""}`}>
              {p.name}
            </Row>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Closed({ closed }: { closed: CrewClosed[] }) {
  return (
    <Panel aria-labelledby="closed-title">
      <h2 id="closed-title" className={H2}>
        최근에 판 종목
      </h2>
      {closed.length === 0 ? (
        <p className="mt-2 text-[15px] text-text-secondary">아직 판 종목이 없어요.</p>
      ) : (
        <ul className="mt-1 max-h-[340px] overflow-y-auto">
          {closed.map((c) => (
            <Row key={`${c.symbol}-${c.entryDate}-${c.exitDate}`} symbol={c.symbol} right={<span className={toneOf(c.ret)}>{signed(c.ret)}</span>} sub={`${dayText(c.entryDate)}에 사서 ${dayText(c.exitDate)}에 ${EXIT[c.reason]} 팔았어요`}>
              {c.name}
            </Row>
          ))}
        </ul>
      )}
    </Panel>
  );
}
