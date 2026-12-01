"use client";

import type { Market, StockIntel } from "@atlas/contracts";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { formatKstDate, formatKstDateTime } from "@/shared/lib/time";
import { Sheet } from "@/shared/ui/sheet";
import { displayName, money } from "@/shared/lib/format";
import { useStockIntel } from "./use-my";

export interface InfoTarget {
  symbol: string;
  nameKo: string | null;
  nameEn: string;
}

type Tab = "news" | "earnings" | "people";
/** 세 번째 탭: 미국은 하원 의원 거래 신고, 한국은 임원·주요주주 보고 */
const TABS: Record<Market, { key: Tab; label: string }[]> = {
  us: [
    { key: "news", label: "뉴스·공시" },
    { key: "earnings", label: "분기 실적" },
    { key: "people", label: "의원 거래" },
  ],
  kr: [
    { key: "news", label: "공시" },
    { key: "earnings", label: "분기 실적" },
    { key: "people", label: "임원·주요주주" },
  ],
};

/** 큰 금액: 달러 96,221,000,000 → "$96.2B", 원 195,253,209,000,000 → "195.3조원" */
function bigMoney(n: number | null, market: Market) {
  if (n == null) return "—";
  if (market === "kr") return Math.abs(n) >= 1e12 ? `${(n / 1e12).toFixed(1)}조원` : `${Math.round(n / 1e8).toLocaleString("ko-KR")}억원`;
  return Math.abs(n) >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : `$${(n / 1e6).toFixed(0)}M`;
}
const signedPct = (n: number | null) => (n == null ? "—" : `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`);
const TRADE_KO: Record<string, string> = { P: "매수", S: "매도", "S (partial)": "일부 매도", E: "교환" };

/** 종목 하나의 소식. 미국: 30일 뉴스·SEC 공시, 6개 분기 실적, 120일 의원 거래. 한국: 30일 DART 공시, 6개 분기 실적, 60일 임원·주요주주 보고 */
export function StockInfoSheet({ target, onClose }: { target: InfoTarget | null; onClose: () => void }) {
  return (
    <Sheet
      open={target != null}
      onClose={onClose}
      title={
        target && (
          <>
            {displayName(target)} <span className="text-[15px] font-normal text-text-muted">{target.symbol}</span>
          </>
        )
      }
    >
      {target && <Body key={target.symbol} symbol={target.symbol} />}
    </Sheet>
  );
}

function Body({ symbol }: { symbol: string }) {
  const [tab, setTab] = useState<Tab>("news");
  const { data, isPending, isError } = useStockIntel(symbol);

  return (
    <div>
      <div role="tablist" aria-label="소식 종류" className="flex w-fit gap-1 rounded-full bg-surface p-1">
        {TABS[data?.market ?? "us"].map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`pressable min-h-10 rounded-full px-4 text-[14px] font-medium ${
              tab === t.key ? "bg-primary text-white" : "text-text-secondary hover:text-text"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="mt-4 min-h-40">
        {isPending ? (
          <div className="h-32 rounded-xl bg-surface motion-safe:animate-pulse" aria-busy="true" />
        ) : isError ? (
          <p className="text-[15px] text-text-muted">소식을 불러오지 못했어요.</p>
        ) : tab === "news" ? (
          <News data={data} />
        ) : tab === "earnings" ? (
          <Earnings data={data} />
        ) : data.market === "kr" ? (
          <Insider data={data} />
        ) : (
          <Congress data={data} />
        )}
      </div>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl bg-surface px-4 py-4 text-[14px] leading-[1.55] text-text-secondary">{children}</p>;
}

function News({ data }: { data: StockIntel }) {
  if (!data.news.length)
    return (
      <Empty>
        {data.market === "kr" ? "최근 30일 동안 이 종목의 DART 공시가 없어요." : "최근 30일 동안 이 종목 이름이 나온 기사나 SEC 공시가 없어요."}
      </Empty>
    );
  return (
    <ul className="-mx-2">
      {data.news.map((n) => (
        <li key={n.id} className="border-b border-border last:border-b-0">
          <a
            href={n.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex gap-3 rounded-xl px-2 py-3 hover:bg-surface"
          >
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5">
                {n.kind === "sec" && <span className="rounded-md bg-text px-1.5 py-0.5 text-[11px] text-white">SEC 공시</span>}
                {n.importance === "high" && n.kind !== "sec" && (
                  <span className="rounded-md bg-primary-tint px-1.5 py-0.5 text-[11px] text-primary-hover">중요</span>
                )}
              </span>
              <span className="mt-1 block text-[15px] leading-[1.45]">{n.titleKo ?? n.title}</span>
              {n.titleKo && <span className="mt-0.5 block truncate text-[12px] text-text-muted">{n.title}</span>}
              <span className="mt-1 block text-[12px] text-text-muted">
                {n.source}, {formatKstDateTime(new Date(n.publishedAt))}
              </span>
            </span>
            <ExternalLink size={16} className="mt-1 shrink-0 text-text-muted" aria-label="원문 열기" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function Earnings({ data }: { data: StockIntel }) {
  if (!data.earnings.length)
    return (
      <Empty>
        {data.market === "kr"
          ? "DART에 분기 재무제표가 없는 종목이에요. ETF는 없어요. 처음 추가한 종목은 오늘 저녁 6시 30분 소식 수집 뒤에 보여요."
          : "SEC에 분기 재무제표가 없는 종목이에요. ETF나 미국 밖 회사는 없을 수 있어요."}
      </Empty>
    );
  return (
    <>
      <div className="-mx-1 overflow-x-auto">
        <table className="w-full min-w-[480px] text-[14px] tabular-nums">
          <thead>
            <tr className="border-b border-border text-left text-[12px] text-text-muted">
              <th className="px-1 py-2 font-normal">분기</th>
              <th className="px-1 py-2 text-right font-normal">매출</th>
              <th className="px-1 py-2 text-right font-normal">매출 증가</th>
              <th className="px-1 py-2 text-right font-normal">영업이익률</th>
              <th className="px-1 py-2 text-right font-normal">EPS</th>
              <th className="px-1 py-2 text-right font-normal">EPS 증가</th>
            </tr>
          </thead>
          <tbody>
            {data.earnings.map((e) => (
              <tr key={e.periodEnd} className="border-b border-border last:border-b-0">
                <td className="px-1 py-2.5">
                  {e.fiscal}
                  {e.derived && <span className="text-text-muted">*</span>}
                </td>
                <td className="px-1 py-2.5 text-right">{bigMoney(e.revenue, data.market)}</td>
                <td className="px-1 py-2.5 text-right">{signedPct(e.revenueYoy)}</td>
                <td className="px-1 py-2.5 text-right">{e.operatingMargin == null ? "—" : `${e.operatingMargin.toFixed(1)}%`}</td>
                <td className="px-1 py-2.5 text-right">{e.epsDiluted == null ? "—" : money(e.epsDiluted, data.market)}</td>
                <td className="px-1 py-2.5 text-right">{signedPct(e.epsYoy)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[12px] leading-[1.5] text-text-muted">
        증가율은 1년 전 같은 분기와 비교해요. * 표시는 연간 실적에서 앞 세 분기를 빼서 만든 4분기 값이에요. 출처:{" "}
        {data.market === "kr" ? "DART 분기·반기·사업보고서(연결 우선)" : "SEC 재무제표(XBRL)"}.
      </p>
    </>
  );
}

function Congress({ data }: { data: StockIntel }) {
  if (!data.congress.length) return <Empty>최근 120일 동안 이 종목에 대한 미국 하원 의원 거래 신고가 없어요.</Empty>;
  // 거래 수가 아니라 사람 수로 센다. 3명 이상이 한쪽이고 반대쪽이 1명 이하면 쏠림 (홈 오늘 할 일과 같은 기준)
  const buyers = new Set(data.congress.filter((c) => c.type === "P").map((c) => c.member)).size;
  const sellers = new Set(data.congress.filter((c) => c.type.startsWith("S")).map((c) => c.member)).size;
  const people = new Set(data.congress.map((c) => c.member)).size;
  const lean =
    buyers >= 3 && sellers <= 1 ? "산 쪽으로 몰렸어요" : sellers >= 3 && buyers <= 1 ? "판 쪽으로 몰렸어요" : "뚜렷한 방향은 없어요";
  return (
    <>
      <p className="mb-2 rounded-lg bg-surface px-3 py-2 text-[14px] leading-[1.5]">
        최근 120일 의원 {people}명이 신고했어요. 산 사람 {buyers}명, 판 사람 {sellers}명, {lean}.
      </p>
      <ul className="-mx-2">
        {data.congress.map((c, i) => (
          <li key={`${c.member}-${c.tradeDate}-${i}`} className="flex items-center gap-3 border-b border-border px-2 py-2.5 last:border-b-0">
            <span
              className={`w-16 shrink-0 rounded-full py-1 text-center text-[12px] font-medium ${
                c.type === "P" ? "bg-primary-tint text-primary-hover" : "bg-surface text-text-secondary"
              }`}
            >
              {TRADE_KO[c.type] ?? c.typeName}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                <span className="truncate text-[14px]">{c.member}</span>
                {c.memberInfo && (
                  <span className="shrink-0 text-[12px] text-text-secondary">
                    {c.memberInfo.party}, {c.memberInfo.seat}
                  </span>
                )}
              </span>
              {c.memberInfo && c.memberInfo.committees.length > 0 && (
                <span className="block text-[12px] text-text-secondary">위원회: {c.memberInfo.committees.join(", ")}</span>
              )}
              <span className="block text-[12px] text-text-muted tabular-nums">
                거래 {c.tradeDate ?? "—"}, 신고 {c.filed}
                {c.owner && c.owner !== "self" && `, ${c.owner === "spouse" ? "배우자" : c.owner}`}
              </span>
            </span>
            <span className="shrink-0 text-right text-[13px] tabular-nums text-text-secondary">{c.amount}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[12px] leading-[1.5] text-text-muted">
        미국 하원 공개 신고(STOCK Act)예요. 거래 뒤 최대 45일 늦게 신고되고, 금액은 범위로만 나와요. 내부 정보가 아니에요.
        소속 위원회가 그 회사 업종을 다루면(예: 군사위원회와 방산주) 눈여겨볼 만해요.
      </p>
    </>
  );
}

/** 한국 종목: 임원·주요주주 소유상황·거래계획 보고 (DART). 장내 매매나 거래계획이 먼저 */
function Insider({ data }: { data: StockIntel }) {
  if (!data.insider.length) return <Empty>최근 60일 동안 이 종목의 임원·주요주주 보고가 없어요.</Empty>;
  const traded = data.insider.filter((n) => n.importance === "high").length;
  return (
    <>
      <p className="mb-2 rounded-lg bg-surface px-3 py-2 text-[14px] leading-[1.5]">
        최근 60일 보고 {data.insider.length}건{traded ? `, 그중 장내 매매나 거래계획 ${traded}건` : ", 장내 매매나 거래계획은 없어요"}.
      </p>
      <ul className="-mx-2">
        {data.insider.map((n) => (
          <li key={n.id} className="border-b border-border last:border-b-0">
            <a href={n.url} target="_blank" rel="noopener noreferrer" className="flex gap-3 rounded-xl px-2 py-3 hover:bg-surface">
              <span className="min-w-0 flex-1">
                {n.importance === "high" && <span className="rounded-md bg-primary-tint px-1.5 py-0.5 text-[11px] text-primary-text">장내 매매·계획</span>}
                <span className="mt-1 block text-[14px] leading-[1.45]">{n.title}</span>
                <span className="mt-0.5 block text-[12px] text-text-muted">
                  {/* DART 접수는 날짜만 있다 */}
                  {formatKstDate(new Date(n.publishedAt))} 접수{n.summary && `, ${n.summary}`}
                </span>
              </span>
              <ExternalLink size={16} className="mt-1 shrink-0 text-text-muted" aria-label="원문 열기" />
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[12px] leading-[1.5] text-text-muted">
        임원과 주요주주가 주식을 사고판 뒤(또는 사기 30일 전에) 공개로 내는 보고예요. 미공개 정보가 아니에요. 출처: DART.
      </p>
    </>
  );
}
