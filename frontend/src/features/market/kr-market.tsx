"use client";

import { useHome } from "@/features/home/use-home";
import { Panel } from "@/shared/ui/panel";
import { SectionTitle } from "@/shared/ui/section-title";
import { KrWhyPanel } from "./kr-why-panel";
import { UptrendChart } from "./uptrend-chart";
import { WeatherPanel } from "./weather-panel";

/**
 * 시장 화면의 한국 부분 (Phase 9 B2): 날씨·흐름 | 왜 이런 날씨인가·맑아지려면.
 * KRX 전 종목 종가로 계산하고, 자료가 다음 날 08시에 올라와서 전날 장 기준이다. 업종 순위는 출처를 찾는 중이라 없다 (TODO.md).
 */
export function KrMarket() {
  const { data, isPending, isError } = useHome("kr");

  if (isPending) return <div aria-busy="true" className="h-72 rounded-[28px] bg-surface-raised motion-safe:animate-pulse" />;
  if (isError)
    return (
      <Panel aria-label="한국 시장">
        <p className="text-[15px] text-text-muted">한국 시장 데이터를 불러오지 못했어요</p>
      </Panel>
    );

  const { weather, history } = data;
  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
      <div className="flex min-w-0 flex-col gap-4">
        <WeatherPanel weather={weather} history={history} market="kr" />
        <Panel aria-labelledby="kr-flow-title">
          <SectionTitle id="kr-flow-title" aside="한국">
            흐름
          </SectionTitle>
          <div className="mt-4">
            {history.length > 1 ? (
              <UptrendChart history={history} median={weather?.uptrendMedian ?? null} />
            ) : (
              <p className="text-[15px] text-text-muted">상승추세 이력 데이터 없음</p>
            )}
          </div>
          <p className="mt-6 text-[13px] leading-[1.5] text-text-muted">업종 순위는 한국 업종 분류 출처를 찾는 중이라 아직 없어요.</p>
        </Panel>
      </div>
      {weather && (
        <Panel aria-label="한국 날씨 근거" className="min-w-0">
          <KrWhyPanel weather={weather} />
        </Panel>
      )}
    </div>
  );
}
