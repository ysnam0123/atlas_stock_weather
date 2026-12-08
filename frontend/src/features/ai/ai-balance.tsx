"use client";

import type { AiAccountView, AiDuelResponse, AiRuleVersion, Market } from "@atlas/contracts";
import { displayName, money } from "@/shared/lib/format";
import { Panel } from "@/shared/ui/panel";
import { StockRow } from "@/shared/ui/stock-parts";
import { VERSION_DOT } from "./signals";

const signed = (n: number, market: Market) => `${n >= 0 ? "+" : "−"}${money(Math.abs(n), market)}`;
const pctText = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`;
const tone = (n: number) => (Math.abs(n) < 0.005 ? "text-text-muted" : n > 0 ? "text-up" : "text-down");
const shortDate = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;

/**
 * AI 잔고 (증권사 앱 계좌 화면처럼): 규칙 하나의 한국·미국 계좌를 합친 평가금액을 크게, 아래에 한국 주식·미국 주식·현금 목록.
 * 값은 종가 기준 (절대 규칙 6). 합계는 달러를 원/달러 종가 환율로 원화로 바꿔 더한다. 환율이 없으면 원·달러를 따로 쓴다.
 */
export function AiBalance({
  us,
  kr,
  usdKrw,
  fxDate,
}: {
  us: AiDuelResponse | undefined;
  kr: AiDuelResponse | undefined;
  usdKrw: number | null;
  fxDate: string | null;
}) {
  const versions: AiRuleVersion[] = ["v1", "v2"];
  const shown = versions.filter((v) => us?.accounts.some((a) => a.version === v) || kr?.accounts.some((a) => a.version === v));
  if (!shown.length) return null;
  return (
    <div className="space-y-4 lg:grid lg:grid-cols-2 lg:gap-5 lg:space-y-0">
      {shown.map((v) => (
        <VersionBalance
          key={v}
          version={v}
          kr={kr?.accounts.find((a) => a.version === v)}
          us={us?.accounts.find((a) => a.version === v)}
          usdKrw={usdKrw}
          fxDate={fxDate}
        />
      ))}
    </div>
  );
}

function VersionBalance({
  version,
  kr,
  us,
  usdKrw,
  fxDate,
}: {
  version: AiRuleVersion;
  kr: AiAccountView | undefined;
  us: AiAccountView | undefined;
  usdKrw: number | null;
  fxDate: string | null;
}) {
  const label = (kr ?? us)!.label;
  // 합계: 두 시장이 다 있으면 원화로 (환율 필요). 하나만 있으면 그 통화 그대로
  const both = !!kr && !!us;
  const total =
    both && usdKrw != null
      ? { market: "kr" as Market, equity: kr.score.equity + us.score.equity * usdKrw, start: kr.score.startCapital + us.score.startCapital * usdKrw }
      : !both
        ? { market: (kr ? "kr" : "us") as Market, equity: (kr ?? us)!.score.equity, start: (kr ?? us)!.score.startCapital }
        : null;
  const gain = total ? total.equity - total.start : 0;

  return (
    <Panel aria-labelledby={`balance-${version}`}>
      <h2 id={`balance-${version}`} className="flex items-center gap-2 text-[15px] text-text-secondary">
        <span className={`size-2.5 shrink-0 rounded-full ${VERSION_DOT[version]}`} aria-hidden />
        {label} 평가금액
      </h2>
      {total ? (
        <>
          <p className="mt-1 text-[30px] font-semibold tracking-[-0.02em] tabular-nums">{money(total.equity, total.market)}</p>
          <p className={`text-[15px] tabular-nums ${tone(gain)}`}>
            {signed(gain, total.market)} ({pctText(total.start > 0 ? (gain / total.start) * 100 : 0)})
          </p>
        </>
      ) : (
        // 환율을 못 받으면 합치지 않는다
        <p className="mt-1 text-[26px] font-semibold tracking-[-0.02em] tabular-nums">
          {money(kr!.score.equity, "kr")} + {money(us!.score.equity, "us")}
        </p>
      )}

      {kr && <StockGroup title="한국 주식" view={kr} market="kr" />}
      {us && <StockGroup title="미국 주식" view={us} market="us" />}

      <Group title="현금" total={null}>
        {kr && <CashRow name="원화" amount={money(kr.account.cash, "kr")} />}
        {us && <CashRow name="달러" amount={money(us.account.cash, "us")} />}
      </Group>

      <p className="mt-4 text-[12px] leading-[1.5] text-text-muted">
        종가 기준 모의 계좌예요.
        {both && usdKrw != null && fxDate && ` 달러는 ${shortDate(fxDate)} 환율 ${Math.round(usdKrw).toLocaleString("ko-KR")}원으로 바꿔 더했어요.`}
        {both && usdKrw == null && " 환율을 못 받아서 원화와 달러를 따로 적었어요."}
      </p>
    </Panel>
  );
}

function StockGroup({ title, view, market }: { title: string; view: AiAccountView; market: Market }) {
  const stockTotal = Math.max(0, view.score.equity - view.account.cash);
  return (
    <Group title={title} total={money(stockTotal, market)}>
      {view.positions.length === 0 ? (
        <li className="py-3 text-[14px] text-text-muted">들고 있는 종목이 없어요</li>
      ) : (
        view.positions.map((p) => {
          const value = p.lastClose != null ? p.lastClose * p.shares : null;
          return (
            <StockRow
              key={p.id}
              symbol={p.symbol}
              name={displayName(p)}
              sub={`${p.shares}주`}
              lead={
                // 손익 방향 원: 이익 빨강, 손실 파랑 (등락 색과 같다)
                <span
                  className={`size-9 shrink-0 rounded-full ${p.pnl == null || Math.abs(p.pnl) < 0.005 ? "bg-text-muted/30" : p.pnl > 0 ? "bg-up" : "bg-down"}`}
                  aria-hidden
                />
              }
              right={
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block text-[15px]">{value != null ? money(value, market) : "—"}</span>
                  {p.pnl != null && (
                    <span className={`block text-[13px] ${tone(p.pnl)}`}>
                      {signed(p.pnl, market)}
                      {p.pnlPct != null && ` (${pctText(p.pnlPct)})`}
                    </span>
                  )}
                </span>
              }
            />
          );
        })
      )}
    </Group>
  );
}

function Group({ title, total, children }: { title: string; total: string | null; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <div className="flex items-baseline justify-between gap-3 border-b border-border pb-2">
        <h3 className="text-[15px] font-semibold">{title}</h3>
        {total && <span className="text-[14px] text-text-secondary tabular-nums">{total}</span>}
      </div>
      <ul>{children}</ul>
    </section>
  );
}

function CashRow({ name, amount }: { name: string; amount: string }) {
  return (
    <li className="flex items-center justify-between gap-3 border-t border-border py-3 text-[15px] first:border-t-0">
      <span>{name}</span>
      <span className="tabular-nums">{amount}</span>
    </li>
  );
}
