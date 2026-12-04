"use client";

import { useState } from "react";
import { useAiDuel } from "@/features/ai/use-ai";
import { latestSignals } from "@/features/ai/signals";
import { useMy } from "@/features/my/use-my";
import { inView, MARKET_VIEW_OPTIONS, useMarketView } from "@/shared/store/market-view";
import { Panel } from "@/shared/ui/panel";
import { Segmented } from "@/shared/ui/segmented";
import { buildActions } from "./actions";
import { AiCandidatesPanel } from "./ai-candidates-panel";
import { BriefingFooter } from "./briefing-footer";
import { CapitalSheet } from "@/features/my/capital-sheet";
import { MarketSummaryPanel } from "./market-summary-panel";
import { MyStocksPanel } from "./my-stocks-panel";
import { SchedulePanel } from "./schedule-panel";
import { useHome, useRunMarketDaily } from "./use-home";
import { AlertsPanel } from "./alerts-panel";
import { MarketStory } from "./market-story";
import { WeatherSummary } from "./weather-summary";

/**
 * 홈 (docs/frontend.md 홈 구성): 대시보드처럼 짧게 (2026-12-04).
 * 데스크톱 두 줄 x 두 칸 (같은 줄은 높이를 맞춘다): [날씨 + 시장에서 있었던 일 | 지금 볼 것, 내 종목], [AI 매수 후보(미국 | 한국), 시장 요약 | 일정].
 * 모바일: 날씨·시장 이야기 → 지금 볼 것 → 내 종목 → AI 후보 → 일정 → 시장 요약.
 * 목록은 한 종목·한 업종 한 줄. 자세한 내용은 펼치거나 각 화면에서 본다. 맨 위 전환으로 미국·한국만 따로 볼 수 있다.
 */
/** 데스크톱 칸: 박스를 세로로 쌓는다. 모바일에서는 사라져서 박스가 order대로 한 줄에 선다 */
const CELL = "contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5";
/** 칸의 마지막 박스: 남는 높이를 채워 옆 칸과 바닥을 맞춘다 */
const FILL = "lg:flex-1 lg:[&>*]:h-full";

export function HomeScreen() {
  const { data, isPending, isError, refetch } = useHome();
  const { view, setView } = useMarketView();
  // 한국 날씨는 따로 받는다. 한국을 볼 때만 부르고, 실패해도 미국 홈은 그대로 (절대 규칙 4)
  const kr = useHome("kr", inView("kr", view));
  // 내 종목·AI는 따로 받는다. 하나가 실패해도 나머지는 그대로 (절대 규칙 4)
  const my = useMy();
  const ai = useAiDuel();
  const aiKr = useAiDuel("kr", inView("kr", view));
  const [capitalOpen, setCapitalOpen] = useState(false);

  if (isPending) return <HomeSkeleton />;
  if (isError) return <ServerDown onRetry={() => refetch()} />;
  if (!data.weather && !data.sectors) return <StartGuide running={data.run?.status === "running"} />;

  // 데이터가 온 뒤에만 현재 시각을 읽는다 (프리렌더 때는 여기까지 오지 않는다)
  const now = new Date();
  const signals = latestSignals(ai.data);
  const showUs = inView("us", view);
  const showKr = inView("kr", view);
  const krSignals = showKr ? latestSignals(aiKr.data) : [];
  const actions = buildActions({
    weather: data.weather,
    my: my.data && {
      ...my.data,
      holdings: my.data.holdings.filter((h) => inView(h.market, view)),
    },
    aiSignals: showUs ? signals : [],
    earnings: showUs ? data.earnings : [],
    congressFlows: showUs ? data.intel.congressFlows : [],
    now,
  }).filter((a) => showUs || (a.key !== "market" && a.key !== "exposure"));
  // 지금 볼 것: 휴장 안내 + 규칙 알림을 한 박스에
  const alertRows = [
    ...(data.sessionNote && showUs
      ? [
          {
            key: "session",
            tone: "info" as const,
            kicker: "미국 시장",
            text: data.sessionNote.kind === "holiday" ? `${data.sessionNote.name} 휴장이라 새 결과가 없어요` : `${data.sessionNote.name} 조기 폐장한 장이에요`,
          },
        ]
      : []),
    ...actions.map((a) => ({
      key: a.key,
      tone: a.tone,
      kicker: a.kicker,
      text: a.text,
      href: a.to && "href" in a.to ? a.to.href : undefined,
      onClick: a.to && "sheet" in a.to ? () => setCapitalOpen(true) : undefined,
    })),
  ];
  const markets = [...(showUs ? (["us"] as const) : []), ...(showKr ? (["kr"] as const) : [])];

  return (
    <div className="flex flex-col gap-4 pt-2 lg:p-6">
      <Segmented label="볼 시장" options={MARKET_VIEW_OPTIONS} value={view} onChange={setView} className="lg:ml-auto lg:w-80" />

      {/* 데스크톱은 두 줄 x 두 칸이고, 같은 줄의 칸은 높이를 맞춘다 (칸의 마지막 박스가 늘어난다).
          모바일은 칸 묶음이 contents라 사라지고 order 순서로 한 줄 */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:gap-5">
        {/* 1줄 왼쪽: 시장이 지금 어떤가(날씨)와 어제 무슨 일이 있었나를 한 박스에 */}
        <div className={CELL}>
          <Panel className="order-1 !rounded-[32px] lg:order-none lg:flex-1">
            <WeatherSummary
              rows={[
                ...(showUs ? [{ market: "us" as const, weather: data.weather }] : []),
                ...(showKr && (kr.data || kr.isError) ? [{ market: "kr" as const, weather: kr.data?.weather ?? null }] : []),
              ]}
            />
            <div className="mt-6 border-t border-border pt-5">
              <MarketStory
                now={now}
                stories={markets.map((m) => ({ market: m, story: m === "us" ? data.story : kr.data?.story }))}
              />
            </div>
          </Panel>
        </div>

        {/* 1줄 오른쪽: 지금 볼 것, 내 종목 */}
        <div className={CELL}>
          {alertRows.length > 0 && <AlertsPanel rows={alertRows} className="order-2 lg:order-none" />}
          <div className={`order-3 lg:order-none ${FILL}`}>
            <MyStocksPanel my={my.data} failed={my.isError} view={view} sellSignals={[...signals, ...krSignals].filter((s) => s.verdict === "sell")} />
          </div>
        </div>

        {/* 2줄 왼쪽: AI 매수 후보, 시장 요약 */}
        <div className={CELL}>
          <div className={`order-4 lg:order-none ${showUs ? "" : FILL}`}>
            <AiCandidatesPanel
              now={now}
              accounts={markets.map((m) => (m === "us" ? { market: m, ai: ai.data, failed: ai.isError } : { market: m, ai: aiKr.data, failed: aiKr.isError }))}
            />
          </div>
          {showUs && (
            <div className={`order-6 lg:order-none ${FILL}`}>
              <MarketSummaryPanel home={data} />
            </div>
          )}
        </div>

        {/* 2줄 오른쪽: 일정과 읽을거리 */}
        <div className={CELL}>
          <div className={`order-5 lg:order-none ${FILL}`}>
            <SchedulePanel home={data} now={now} />
          </div>
        </div>
      </div>

      <BriefingFooter home={data} now={now} />
      <CapitalSheet open={capitalOpen} capital={my.data?.capital ?? null} onClose={() => setCapitalOpen(false)} />
    </div>
  );
}

function HomeSkeleton() {
  const block = "rounded-[28px] bg-surface-raised motion-safe:animate-pulse";
  return (
    <div aria-busy="true" aria-label="불러오는 중" className="flex flex-col gap-4 pt-2 lg:p-6">
      <div className={`h-11 ${block} !rounded-full lg:ml-auto lg:w-80`} />
      <div className={`h-56 ${block}`} />
      <div className={`h-16 ${block} !rounded-full`} />
      <div className={`h-72 ${block}`} />
    </div>
  );
}

function ServerDown({ onRetry }: { onRetry: () => void }) {
  return (
    <Panel className="mt-2 lg:m-6">
      <h1 className="text-[24px] font-semibold tracking-[-0.02em]">서버에 연결할 수 없어요</h1>
      <p className="mt-2 text-[15px] leading-normal text-text-secondary">
        API 서버가 켜져 있는지 확인해 주세요. 터미널에서 <code>pnpm --filter backend dev</code>
      </p>
      <button type="button" onClick={onRetry} className="pressable mt-5 min-h-11 rounded-full bg-surface px-5 text-[15px] font-medium">
        다시 시도
      </button>
    </Panel>
  );
}

function StartGuide({ running }: { running: boolean }) {
  const run = useRunMarketDaily();
  const busy = running || run.isPending;
  return (
    <Panel className="mt-2 lg:m-6">
      <h1 className="text-[24px] font-semibold tracking-[-0.02em]">아직 분석 결과가 없어요</h1>
      <p className="mt-2 text-[15px] leading-normal text-text-secondary">첫 분석을 실행하면 미국 시장 날씨와 섹터 순위가 채워져요. 1분 정도 걸려요.</p>
      <button
        type="button"
        disabled={busy}
        onClick={() => run.mutate()}
        className="pressable mt-5 min-h-11 rounded-full bg-primary px-5 text-[15px] font-medium text-white disabled:opacity-50"
      >
        {busy ? "분석 중" : "첫 분석 실행"}
      </button>
      {run.isError && <p className="mt-3 text-[13px] text-primary-text">실행 요청이 실패했어요. 서버 로그를 확인해 주세요.</p>}
    </Panel>
  );
}
