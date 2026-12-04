"use client";

import { useState } from "react";
import { useAiDuel } from "@/features/ai/use-ai";
import { latestSignals } from "@/features/ai/signals";
import { useMy } from "@/features/my/use-my";
import { inView, MARKET_VIEW_OPTIONS, useMarketView } from "@/shared/store/market-view";
import { AlertCapsule } from "@/shared/ui/capsule";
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
import { MarketStoryPanel } from "./market-story-panel";
import { WeatherHero } from "./weather-hero";

/** 처음엔 이만큼만 보이고 나머지는 "n개 더" */
const ALERTS_SHOWN = 3;

/**
 * 홈 (docs/frontend.md 홈 구성): 날씨 → 지금 볼 것 → 시장에서 있었던 일 → 내 종목/관심 종목 → AI 매수 후보 → 시장 요약 → 일정.
 * 모바일은 이 순서로 한 줄, 데스크톱은 왼쪽 한 줄 읽기(날씨~AI 후보)와 오른쪽(시장, 일정) 두 칸.
 * 섹터 순위·흐름·근거는 시장 화면으로 옮겼다. 맨 위 전환으로 미국·한국만 따로 볼 수 있다. 한국 날씨는 KRX 종가로 다음 날 아침에 나온다.
 */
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
  const [allAlerts, setAllAlerts] = useState(false);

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
  const alerts = allAlerts ? actions : actions.slice(0, ALERTS_SHOWN);

  const hasAlerts = Boolean(data.sessionNote && showUs) || actions.length > 0;
  // 지금 볼 것: 넓은 화면은 오른쪽 맨 위, 좁은 화면은 날씨 바로 아래 (보이는 건 최대 3개 + 더 보기, 2026-12-04)
  const alertList = (className: string) => (
    <ul aria-label="지금 볼 것" className={`flex flex-col gap-2.5 ${className}`}>
      {data.sessionNote && showUs && (
        <li>
          <AlertCapsule
            tone="info"
            kicker="미국 시장"
            text={data.sessionNote.kind === "holiday" ? `${data.sessionNote.name} 휴장이라 새 결과가 없어요` : `${data.sessionNote.name} 조기 폐장한 장이에요`}
          />
        </li>
      )}
      {alerts.map((a) => (
        <li key={a.key}>
          <AlertCapsule
            tone={a.tone}
            kicker={a.kicker}
            text={a.text}
            href={a.to && "href" in a.to ? a.to.href : undefined}
            onClick={a.to && "sheet" in a.to ? () => setCapitalOpen(true) : undefined}
          />
        </li>
      ))}
      {actions.length > ALERTS_SHOWN && (
        <li>
          <button
            type="button"
            onClick={() => setAllAlerts((v) => !v)}
            className="pressable min-h-11 w-full rounded-full text-[14px] text-text-secondary"
          >
            {allAlerts ? "접기" : `${actions.length - ALERTS_SHOWN}개 더 보기`}
          </button>
        </li>
      )}
    </ul>
  );

  return (
    <div className="flex flex-col gap-4 pt-2 lg:p-6">
      <Segmented label="볼 시장" options={MARKET_VIEW_OPTIONS} value={view} onChange={setView} className="lg:ml-auto lg:w-80" />

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-4">
          {/* 날씨는 카드 없이 바탕 위 큰 글자로. 두 시장이면 한 줄씩 (2026-12-04) */}
          <WeatherHero
            rows={[
              ...(showUs ? [{ market: "us" as const, weather: data.weather }] : []),
              ...(showKr && (kr.data || kr.isError) ? [{ market: "kr" as const, weather: kr.data?.weather ?? null }] : []),
            ]}
          />

          {hasAlerts && alertList("lg:hidden")}

          {/* 어제 무슨 일이 있었고 왜 그랬나 (2026-12-04) */}
          <MarketStoryPanel
            now={now}
            stories={[
              ...(showUs ? [{ market: "us" as const, story: data.story }] : []),
              ...(showKr ? [{ market: "kr" as const, story: kr.data?.story }] : []),
            ]}
          />

          <MyStocksPanel my={my.data} failed={my.isError} view={view} sellSignals={[...signals, ...krSignals].filter((s) => s.verdict === "sell")} />

          {showUs && <AiCandidatesPanel ai={ai.data} failed={ai.isError} condition={data.weather?.condition ?? null} />}
          {showKr && <AiCandidatesPanel ai={aiKr.data} failed={aiKr.isError} condition={kr.data?.weather?.condition ?? null} />}
        </div>

        <aside aria-label="시장과 일정" className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6">
          {hasAlerts && alertList("hidden lg:flex")}
          {showUs && <MarketSummaryPanel home={data} />}
          <SchedulePanel home={data} now={now} />
        </aside>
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
