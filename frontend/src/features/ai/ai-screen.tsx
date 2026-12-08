"use client";

import type { AiAccountView, AiDuelResponse, AiRuleVersion, AiScore, Market } from "@atlas/contracts";
import { Play, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SectionTitle } from "@/shared/ui/section-title";
import { changeText, displayName, money } from "@/shared/lib/format";
import { useMarketView } from "@/shared/store/market-view";
import { Segmented } from "@/shared/ui/segmented";
import { useMy } from "@/features/my/use-my";
import { formatKstDateTime } from "@/shared/lib/time";
import { PANEL } from "@/shared/ui/panel";
import { Sheet } from "@/shared/ui/sheet";
import { DuelChart } from "./duel-chart";
import { SignalTabs } from "./signal-tabs";
import { EXIT_KO, VERSION_DOT, VERSION_TEXT } from "./signals";
import { AiBalance } from "./ai-balance";
import { useAiDuel, useFx, useRunAi, useStartAiAccount } from "./use-ai";

/** 규칙 한 줄 설명 (자세한 규칙과 출처 스킬은 docs/ai-duel.md). 비교 지수만 시장마다 다르다 */
const versionNote = (v: AiRuleVersion, benchmark: string) =>
  v === "v1"
    ? "모멘텀 버스트(Stockbee): 하루 +4% 돌파·범위 확대에 스킬 점수 80 이상이면 날씨와 상관없이 다음 날 시가에 사요. 손절은 신호 날 저가, +10% 하루나 5거래일이면 정리. 날씨가 나쁘면 비중 상한 안에서만"
    : `미너비니 VCP: 추세 템플릿 7개 통과, 유효한 VCP, 점수 70 이상, 시장이 맑을 때만 피벗 돌파에 사요(피벗 +2%까지). 손절 최대 −8%. 팔기는 오닐 CANSLIM: +15%면 본전 보호 뒤 고점 −10%, +20%·+50%에 일부 매도. ${benchmark}와 비교`;

const AI_MARKETS = [
  { value: "us", label: "미국" },
  { value: "kr", label: "한국" },
] as const satisfies readonly { value: Market; label: string }[];

/** 자동 실행 시각. 한국은 KRX 자료가 08시에 올라온 뒤 */
const AUTO_RUN: Record<Market, string> = { us: "화~토 오후 1시 30분", kr: "화~토 오전 8시 40분" };

/** 한국 계좌는 수수료 0.015%(양쪽)와 매도 거래세 0.20%를 빼고 잰다 (backend ai/markets.ts) */
const COST_NOTE: Record<Market, string | null> = { us: null, kr: "수수료 0.015%와 매도 거래세 0.20%를 빼고 잰 성적이에요." };
const pct = (n: number | null) => (n == null ? "—" : `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`);

/**
 * AI 대결: AI 모의 계좌 두 개(도전형 모멘텀 버스트, 원칙형 미너비니·오닐) vs 내 매매 기록. 신호는 참고용, 선택과 주문은 사용자.
 * 미국·한국 계좌는 따로다. 전환은 홈·시장과 같은 "볼 시장"을 쓴다 (전체면 미국)
 */
export function AiScreen() {
  const { view, setView } = useMarketView();
  const market: Market = view === "kr" ? "kr" : "us";
  const { data, isPending, isError, refetch } = useAiDuel(market);
  // 잔고는 한국·미국 계좌를 합쳐 보여서 두 시장을 다 받는다 (같은 키라 보고 있는 시장은 캐시를 같이 쓴다)
  const usAi = useAiDuel("us");
  const krAi = useAiDuel("kr");
  const fx = useFx();
  const [startOpen, setStartOpen] = useState(false);
  const runAi = useRunAi(market);
  const running = data?.lastRun?.status === "running" || runAi.isPending;

  return (
    <div className="space-y-4 pt-2 lg:space-y-5 lg:p-5 lg:pl-0">
      <div className={`${PANEL} lg:p-8`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[24px] font-semibold tracking-[-0.02em]">AI 대결</h1>
              <Segmented label="시장" options={AI_MARKETS} value={market} onChange={setView} className="w-40" />
            </div>
            <p className="mt-1 text-[14px] leading-[1.55] text-text-secondary">
              규칙이 다른 AI 두 개가 같은 자금으로 모의 계좌를 굴려요. 매일 차트 스캐너가 찾은 같은 셋업을 각자 자기 규칙으로
              판단하고, 통과하면 &ldquo;신호 날 고가를 넘으면 산다&rdquo;는 조건부 주문을 걸어 규칙대로 사고팝니다. 실제 주문은 하지 않아요. 나는 &ldquo;기록&rdquo;에
              샀음·팔았음을 남기면 같은 기준으로 성적이 매겨져요.
            </p>
          </div>
          {!!data?.accounts.length && (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={running}
                onClick={() => runAi.mutate()}
                className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-4 text-[15px] font-medium text-white hover:bg-primary-hover disabled:opacity-50"
              >
                <Play size={16} aria-hidden />
                {running ? "AI 실행 중" : "지금 실행"}
              </button>
              <button
                type="button"
                onClick={() => setStartOpen(true)}
                className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-4 text-[15px] hover:bg-border"
              >
                <RotateCcw size={16} aria-hidden />
                새로 시작
              </button>
            </div>
          )}
        </div>
        {data?.lastRun && (
          <p className="mt-3 text-[13px] text-text-muted">
            {data.lastRun.status === "running"
              ? "AI가 시장을 스캔하는 중이에요. 몇 분 걸려요. 끝나면 자동으로 바뀌어요."
              : `마지막 실행 ${formatKstDateTime(new Date(data.lastRun.startedAt))}${data.lastRun.status === "failed" ? ", 실패" : ""}. ${AUTO_RUN[market]}에 자동으로 돌아요.`}
          </p>
        )}
      </div>

      {isPending ? (
        <div className={`${PANEL} h-60 motion-safe:animate-pulse`} aria-busy="true" />
      ) : isError ? (
        <div className={PANEL}>
          <p className="text-[15px] text-text-secondary">AI 대결 데이터를 불러오지 못했어요.</p>
          <button type="button" onClick={() => refetch()} className="pressable mt-3 min-h-11 rounded-full bg-surface px-5">
            다시 시도
          </button>
        </div>
      ) : !data.accounts.length ? (
        <div className={PANEL}>
          <SectionTitle id="start-title">AI 계좌 열기</SectionTitle>
          <p className="mt-2 text-[15px] leading-[1.5] text-text-secondary">
            {market === "kr"
              ? "한국 AI 도전형·원칙형에게 같은 시작 자금(원)을 주면 시작돼요. 미국 계좌와 따로 돌고, 코스피 200과 비교해요."
              : "AI 도전형·원칙형에게 같은 시작 자금을 주면 대결이 시작돼요. 내 총 투자금과 같게 두면 비교가 공정해요."}
          </p>
          <button
            type="button"
            onClick={() => setStartOpen(true)}
            className="pressable mt-4 min-h-11 rounded-full bg-primary px-5 text-[15px] font-medium text-white hover:bg-primary-hover"
          >
            시작 자금 정하기
          </button>
        </div>
      ) : (
        <>
          <AiBalance us={usAi.data} kr={krAi.data} usdKrw={fx.data?.usdKrw ?? null} fxDate={fx.data?.date ?? null} />
          <Duel data={data} />
        </>
      )}

      <StartSheet
        key={market}
        market={market}
        open={startOpen}
        onClose={() => setStartOpen(false)}
        defaultCapital={market === "us" ? (data?.capital ?? null) : null}
        replacing={!!data?.accounts.length}
      />
    </div>
  );
}

function Duel({ data }: { data: AiDuelResponse }) {
  const { market } = data;
  // 모바일은 좁아서 버전 하나씩 전환해 본다. 데스크톱은 v1 | v2를 나란히
  const [version, setVersion] = useState<AiRuleVersion>("v2");

  return (
    <div className="space-y-4 lg:space-y-5">
      {/* 위: 성적과 수익률 곡선 */}
      {/* 두 패널은 같은 높이. 곡선이 성적 패널 높이만큼 늘어난다 */}
      <div className="space-y-4 lg:grid lg:grid-cols-2 lg:gap-5 lg:space-y-0">
        <section aria-labelledby="score-title" className={PANEL}>
          <SectionTitle id="score-title" aside={data.benchmarkPct != null ? `${data.benchmarkLabel} ${pct(data.benchmarkPct)}` : undefined}>
            성적
          </SectionTitle>
          <Scoreboard accounts={data.accounts} me={data.me} capital={data.capital} market={market} />
        </section>
        <section aria-labelledby="curve-title" className={`${PANEL} flex flex-col`}>
          <SectionTitle id="curve-title">수익률 곡선</SectionTitle>
          <div className="mt-3 flex-1">
            <DuelChart series={data.series} benchmarkLabel={data.benchmarkLabel} />
          </div>
        </section>
      </div>

      {/* 모바일: 버전 전환 */}
      <div role="radiogroup" aria-label="규칙 버전" className="flex w-fit rounded-full border border-border bg-surface-raised p-0.5 lg:hidden">
        {data.accounts.map((a) => (
          <button
            key={a.version}
            type="button"
            role="radio"
            aria-checked={version === a.version}
            onClick={() => setVersion(a.version)}
            className={`pressable min-h-10 rounded-full px-4 text-[14px] font-medium ${
              version === a.version ? "bg-text text-white" : "text-text-secondary"
            }`}
          >
            {a.label}
          </button>
        ))}
      </div>

      {/* 아래: 버전별 거래와 신호. 데스크톱은 반반 */}
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
        {data.accounts.map((a) => (
          <div key={a.version} className={`space-y-4 lg:space-y-5 ${a.version === version ? "" : "max-lg:hidden"}`}>
            {/* 거래(보유·지난 거래)를 위에 둬야 v1·v2 줄이 맞는다. 신호는 길이가 들쭉날쭉하다 */}
            <Positions view={a} market={market} />
            <VersionSignals view={a} market={market} benchmarkLabel={data.benchmarkLabel} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** 한 버전의 신호 카드: 제목(버전 색), 규칙 한 줄, 매수·매도·관찰 탭 */
function VersionSignals({ view, market, benchmarkLabel }: { view: AiAccountView; market: Market; benchmarkLabel: string }) {
  const tone = VERSION_DOT[view.version];
  return (
    <section aria-labelledby={`signals-${view.version}`} className={PANEL}>
      <div className="flex items-center gap-2">
        <span className={`size-2.5 shrink-0 rounded-full ${tone}`} aria-hidden />
        <SectionTitle id={`signals-${view.version}`}>{view.label}</SectionTitle>
      </div>
      <p className="mt-1.5 text-[13px] leading-[1.5] text-text-muted">{versionNote(view.version, benchmarkLabel)}</p>
      {view.signals.length === 0 ? (
        <p className="mt-3 text-[15px] leading-[1.5] text-text-secondary">
          아직 신호가 없어요. &ldquo;지금 실행&rdquo;을 누르거나, {AUTO_RUN[market]} 자동 실행을 기다려 주세요.
        </p>
      ) : (
        <SignalTabs key={view.version} signals={view.signals} market={market} />
      )}
    </section>
  );
}

/** 선택한 버전의 AI 보유 종목과 지난 거래 */
function Positions({ view, market }: { view: AiAccountView; market: Market }) {
  const usd = (n: number) => money(n, market);
  return (
    <section aria-labelledby={`ai-pos-${view.version}`} className={PANEL}>
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className={`size-2.5 shrink-0 rounded-full ${VERSION_DOT[view.version]}`} aria-hidden />
          <SectionTitle id={`ai-pos-${view.version}`}>{view.label} 거래</SectionTitle>
        </div>
      </div>
      {view.positions.length === 0 ? (
        <p className="mt-3 text-[15px] text-text-secondary">지금 들고 있는 종목은 없어요. 산 종목과 판 기록이 여기에 쌓여요.</p>
      ) : (
        <ul className="mt-2 -mx-2">
          {view.positions.map((p) => {
            const c = changeText(p.pnlPct);
            return (
              <li key={p.id} className="flex items-center gap-3 border-b border-border px-2 py-3 last:border-b-0">
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="text-[16px] font-semibold">{p.symbol}</span>
                    <span className="truncate text-[14px] text-text-secondary">{displayName(p)}</span>
                  </span>
                  <span className="mt-0.5 block text-[13px] text-text-muted tabular-nums">
                    {p.entryDate} {usd(p.entryPrice)}에 {p.shares}주{p.initialShares !== p.shares && ` (처음 ${p.initialShares}주)`}, 손절 {usd(p.stopPrice)}
                    {p.breakeven && " (본전 보호)"}
                    {p.targetPrice != null && `, 목표 ${usd(p.targetPrice)}`}
                    {p.pendingExit && <span className="text-primary-hover">, 다음 시가 매도 예정({EXIT_KO[p.pendingExit] ?? p.pendingExit})</span>}
                  </span>
                </span>
                <span className="shrink-0 text-right text-[15px] tabular-nums">
                  {p.lastClose != null ? usd(p.lastClose) : "—"}
                  {c && <span className={`block text-[12px] ${c.tone}`}>{c.text}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {view.closed.length > 0 && (
        <>
          <p className="mt-5 text-[13px] text-text-muted">지난 거래</p>
          <ul className="mt-1 -mx-2">
            {view.closed.map((p) => {
              const c = changeText(p.pnlPct);
              return (
                <li key={p.id} className="flex items-center gap-3 border-b border-border px-2 py-2.5 text-[14px] last:border-b-0">
                  <span className="w-14 shrink-0 font-semibold">{p.symbol}</span>
                  <span className="min-w-0 flex-1 text-text-secondary tabular-nums">
                    {p.entryDate} → {p.exitDate}, {p.exitReason ? (EXIT_KO[p.exitReason] ?? p.exitReason) : ""}
                  </span>
                  <span className={`shrink-0 tabular-nums ${c?.tone ?? ""}`}>
                    {c?.text} {p.pnl != null && `(${p.pnl >= 0 ? "+" : "−"}${usd(Math.abs(p.pnl))})`}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function Scoreboard({ accounts, me, capital, market }: { accounts: AiAccountView[]; me: AiScore | null; capital: number | null; market: Market }) {
  const usd = (n: number) => money(n, market);
  // 내 성적은 총 투자금(달러)으로 재서 미국만. 한국은 AI 두 계좌만 비교한다
  const showMe = market === "us";
  const rows: { label: string; get: (s: AiScore) => string }[] = [
    { label: "수익률", get: (s) => pct(s.returnPct) },
    { label: "평가금액", get: (s) => usd(s.equity) },
    { label: "실현 손익", get: (s) => `${s.realizedPnl >= 0 ? "+" : "−"}${usd(Math.abs(s.realizedPnl))}` },
    { label: "승률", get: (s) => (s.winRate == null ? "—" : `${s.winRate.toFixed(0)}%`) },
    { label: "끝난 거래", get: (s) => `${s.trades}번` },
    { label: "최대 낙폭", get: (s) => (s.maxDrawdownPct == null ? "—" : `${s.maxDrawdownPct.toFixed(1)}%`) },
    { label: "보유 종목", get: (s) => `${s.openPositions}개` },
  ];
    return (
    <>
      <table className="mt-3 w-full text-[14px] tabular-nums">
        <thead>
          <tr className="text-[12px] text-text-muted">
            <th className="py-1.5 text-left font-normal" />
            {accounts.map((a) => (
              <th key={a.version} className={`py-1.5 text-right font-semibold ${VERSION_TEXT[a.version]}`}>
                {a.label}
              </th>
            ))}
            {showMe && <th className="py-1.5 text-right font-semibold text-text">나</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-border">
              <td className="py-2 text-text-secondary">{r.label}</td>
              {accounts.map((a) => (
                <td key={a.version} className="py-2 text-right">
                  {r.get(a.score)}
                </td>
              ))}
              {showMe && <td className="py-2 text-right">{me ? r.get(me) : "—"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {showMe && !me && capital == null && (
        <p className="mt-3 text-[13px] leading-[1.5] text-text-muted">
          총 투자금을 넣으면 내 성적도 같이 잴 수 있어요. 홈 맨 위 &ldquo;총 투자금 넣기&rdquo;에서 넣어 주세요.
        </p>
      )}
      {COST_NOTE[market] && <p className="mt-3 text-[13px] leading-[1.5] text-text-muted">{COST_NOTE[market]}</p>}
      <p className="mt-3 text-[13px] leading-[1.5] text-text-muted">
        {!showMe && "한국 계좌는 아직 내 성적과 비교하지 않아요. "}
        내 성적은{" "}
        <Link href="/records" className="text-primary">
          기록
        </Link>
        의 샀음·팔았음과 보유 종목 종가로 계산해요. 끝난 거래가 30번쯤 쌓여야 규칙끼리 비교가 의미 있어요.
      </p>
    </>
  );
}

function StartSheet({
  market,
  open,
  onClose,
  defaultCapital,
  replacing,
}: {
  market: Market;
  open: boolean;
  onClose: () => void;
  defaultCapital: number | null;
  replacing: boolean;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={`${market === "kr" ? "한국 " : ""}${replacing ? "AI 도전형·원칙형 새로 시작" : "AI 시작 자금"}`}>
      {open && <StartForm market={market} onDone={onClose} defaultCapital={defaultCapital} replacing={replacing} />}
    </Sheet>
  );
}

/** 시작 자금 고르기. 미국은 달러(내 총 투자금 버튼), 한국은 원 */
const CAPITAL: Record<Market, { default: number; min: number; presets: number[]; unit: string }> = {
  us: { default: 10_000, min: 100, presets: [5_000, 10_000, 50_000], unit: "$" },
  kr: { default: 10_000_000, min: 100_000, presets: [5_000_000, 10_000_000, 50_000_000], unit: "원" },
};

function StartForm({
  market,
  onDone,
  defaultCapital,
  replacing,
}: {
  market: Market;
  onDone: () => void;
  defaultCapital: number | null;
  replacing: boolean;
}) {
  const cfg = CAPITAL[market];
  const usd = (n: number) => money(n, market);
  const [value, setValue] = useState(String(defaultCapital ?? cfg.default));
  const start = useStartAiAccount(market);
  const my = useMy();
  const myCapital = market === "us" ? my.data?.capital : undefined;
  const n = Number(value.replace(/,/g, ""));
  const valid = Number.isFinite(n) && n >= cfg.min;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) start.mutate(n, { onSuccess: onDone });
      }}
      className="space-y-4"
    >
      {replacing && (
        <p className="rounded-xl bg-primary-tint/50 px-4 py-3 text-[14px] leading-[1.5]">
          지금 AI 도전형·원칙형 계좌를 끝내고 같은 금액으로 둘 다 다시 시작해요. 지난 신호와 거래는 이번 대결에서 빠져요.
        </p>
      )}
      <label className="block text-[13px] text-text-secondary">
        시작 자금 ({cfg.unit})
        <input
          autoFocus
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="mt-1.5 block min-h-12 w-full rounded-xl border border-border px-3 text-[18px] tabular-nums outline-none focus:border-primary"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {[myCapital, ...cfg.presets]
          .filter((v, i, all): v is number => v != null && all.indexOf(v) === i)
          .map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setValue(String(v))}
              className="pressable min-h-9 rounded-full bg-surface px-3 text-[13px] hover:bg-border"
            >
              {v === myCapital ? `내 총 투자금 ${usd(v)}` : usd(v)}
            </button>
          ))}
      </div>
      {start.error && <p className="text-[13px] text-primary-hover">{start.error.message}</p>}
      <button
        type="submit"
        disabled={!valid || start.isPending}
        className="pressable min-h-11 w-full rounded-full bg-primary text-[15px] font-medium text-white hover:bg-primary-hover disabled:opacity-40"
      >
        {replacing ? "새로 시작" : "AI 계좌 열기"}
      </button>
    </form>
  );
}
