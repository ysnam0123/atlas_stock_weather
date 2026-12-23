"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { displayName, money } from "@/shared/lib/format";
import { Panel } from "@/shared/ui/panel";
import { TradeSheet } from "./trade-sheet";
import { useDeleteTrade, useTrades } from "./use-trades";

/** 매매 기록: 증권사 앱에서 사고판 뒤 남기면 보유 수량이 같이 바뀐다 */
export function TradeLog() {
  const { data, isPending, isError } = useTrades();
  const remove = useDeleteTrade();
  const [open, setOpen] = useState(false);
  // 통화가 달라 시장별로 따로 더한다
  const realized = (market: "us" | "kr") =>
    (data ?? []).filter((t) => t.market === market).reduce((sum, t) => sum + (t.realizedPnl ?? 0), 0);
  const realizedText = (["us", "kr"] as const)
    .filter((m) => data?.some((t) => t.market === m && t.realizedPnl != null))
    .map((m) => `${realized(m) >= 0 ? "+" : "−"}${money(Math.abs(realized(m)), m)}`)
    .join(", ");

  return (
    <Panel id="records" aria-labelledby="trades-title" className="scroll-mt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="trades-title" className="text-[19px] font-bold tracking-[-0.02em]">
              내가 사고판 기록
            </h2>
            <p className="mt-0.5 text-[13px] text-text-secondary">{realizedText ? `팔아서 확정된 손익 ${realizedText}` : "증권사 앱에서 사고판 뒤 적으면 보유 수량이 같이 바뀌어요"}</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary-tint px-4 text-[14px] font-semibold text-primary-text"
          >
            <Plus size={16} aria-hidden />
            매매 적기
          </button>
        </div>
        {isPending ? (
          <div className="mt-3 h-24 rounded-xl bg-surface motion-safe:animate-pulse" aria-busy="true" />
        ) : isError ? (
          <p className="mt-3 text-[15px] text-text-muted">기록을 불러오지 못했어요.</p>
        ) : data.length === 0 ? (
          <p className="mt-3 text-[15px] leading-[1.5] text-text-secondary">
            아직 기록이 없어요. 사고판 것부터 하나씩 남겨 보세요.
          </p>
        ) : (
          <ul className="mt-2 -mx-2">
            {data.map((t) => (
              <li key={t.id} className="flex items-center gap-3 border-b border-border px-2 py-3 last:border-b-0">
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-medium ${
                    t.side === "buy" ? "bg-up/10 text-up" : "bg-down/10 text-down"
                  }`}
                >
                  {t.side === "buy" ? "샀음" : "팔았음"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="truncate text-[15px] font-semibold">{displayName(t)}</span>
                  </span>
                  <span className="mt-0.5 block text-[13px] text-text-muted tabular-nums">
                    {t.date}, {money(t.price, t.market)}에 {t.shares}주{t.note && `, ${t.note}`}
                  </span>
                </span>
                {t.realizedPnl != null && (
                  <span className={`shrink-0 text-[14px] tabular-nums ${t.realizedPnl >= 0 ? "text-up" : "text-down"}`}>
                    {t.realizedPnl >= 0 ? "▲" : "▼"}
                    {money(Math.abs(t.realizedPnl), t.market)}
                  </span>
                )}
                <button
                  type="button"
                  aria-label="기록 지우기"
                  title="기록만 지워요. 보유 수량은 그대로예요"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(t.id)}
                  className="pressable grid size-10 shrink-0 place-items-center rounded-full text-text-muted hover:bg-surface"
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      <TradeSheet open={open} onClose={() => setOpen(false)} />
    </Panel>
  );
}
