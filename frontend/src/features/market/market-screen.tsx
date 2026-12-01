"use client";

import { useHome } from "@/features/home/use-home";
import { inView, MARKET_VIEW_OPTIONS, useMarketView } from "@/shared/store/market-view";
import { LinkCapsule } from "@/shared/ui/capsule";
import { Panel } from "@/shared/ui/panel";
import { Segmented } from "@/shared/ui/segmented";
import { SectionTitle } from "@/shared/ui/section-title";
import { ClearConditions } from "./clear-conditions";
import { ScoreLine } from "./score-line";
import { SectorHeatmap } from "./sector-heatmap";
import { SectorRanking } from "./sector-ranking";
import { UptrendChart } from "./uptrend-chart";
import { WeatherPanel } from "./weather-panel";
import { WhyPanel } from "./why-panel";

/**
 * 시장 (2026-12-01 홈에서 분리): 날씨 → 섹터 순위 → 흐름(상승추세 비율, 섹터 순위 흐름) → 왜 이런 날씨인가 → 다시 맑아지려면.
 * 홈은 요약만 두고, 여기서 판정의 근거를 본다. 홈의 "섹터 순위와 흐름", "왜 …일까" 링크가 #sectors, #why로 온다.
 */
export function MarketScreen() {
  const { data, isPending, isError, refetch } = useHome();
  const { view, setView } = useMarketView();

  if (isPending) return <div aria-busy="true" className="mt-2 h-96 rounded-[28px] bg-surface-raised motion-safe:animate-pulse lg:m-6" />;
  if (isError)
    return (
      <Panel className="mt-2 lg:m-6">
        <p className="text-[17px]">시장 데이터를 불러오지 못했어요</p>
        <button type="button" onClick={() => refetch()} className="pressable mt-4 min-h-11 rounded-full bg-surface px-4 text-[15px]">
          다시 시도
        </button>
      </Panel>
    );

  const { weather } = data;
  return (
    <div className="flex flex-col gap-4 pt-2 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">시장</h1>
        <Segmented label="볼 시장" options={MARKET_VIEW_OPTIONS} value={view} onChange={setView} className="w-full sm:w-80" />
      </div>

      {inView("kr", view) && (
        <Panel aria-label="한국 시장">
          <h2 className="text-[19px] font-semibold">한국 시장</h2>
          <p className="mt-2 text-[15px] leading-normal text-text-secondary">
            KRX 일별 시세 승인을 기다려요. 승인되면 코스피·코스닥 전 종목으로 날씨, 상승추세 비율, 업종 순위를 계산해요.
          </p>
        </Panel>
      )}

      {inView("us", view) && (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
          <div className="flex min-w-0 flex-col gap-4">
            <WeatherPanel weather={weather} history={data.history} />
            <Panel id="sectors" className="scroll-mt-6">
              <SectorRanking sectors={data.sectors} />
            </Panel>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <Panel aria-labelledby="flow-title">
              <SectionTitle id="flow-title">흐름</SectionTitle>
              <div className="mt-4 space-y-10">
                {data.history.length > 1 ? (
                  <UptrendChart history={data.history} median={weather?.uptrendMedian ?? null} />
                ) : (
                  <p className="text-[15px] text-text-muted">상승추세 이력 데이터 없음</p>
                )}
                {data.sectorHistory ? <SectorHeatmap data={data.sectorHistory} /> : <p className="text-[15px] text-text-muted">섹터 이력 데이터 없음</p>}
              </div>
            </Panel>

            {weather && (
              <>
                <Panel id="why" className="scroll-mt-6 space-y-8">
                  <WhyPanel weather={weather} />
                  <ScoreLine weather={weather} />
                </Panel>
                <Panel id="clear" className="scroll-mt-6">
                  <ClearConditions weather={weather} />
                </Panel>
              </>
            )}
            <LinkCapsule href="/sectors">섹터 지도에서 11개 섹터 자세히</LinkCapsule>
          </div>
        </div>
      )}
    </div>
  );
}
