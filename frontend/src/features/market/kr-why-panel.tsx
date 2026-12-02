import type { HomeWeather } from "@atlas/contracts";
import { Term } from "@/features/learn/term";
import { SectionTitle } from "@/shared/ui/section-title";
import { KR_WEATHER_RULE, krClearSteps, pct } from "./format";
import { StepList } from "./step-list";

/**
 * 한국 시장: 왜 이런 날씨인가 + 맑아지려면. 값은 KRX 전 종목에서 계산한 그대로 (backend kr-breadth.ts).
 * 미국처럼 판정 점수·시장 점수가 없어서, 상승추세 비율의 1년 위치와 10일 방향, 그날 오른·내린 종목 수만 보여준다.
 */
export function KrWhyPanel({ weather }: { weather: HomeWeather }) {
  const { uptrendRatio: ratio, uptrendPercentile: percentile, uptrendMedian: median, universe, advancers, decliners } = weather;
  const steps = krClearSteps(weather);
  const breadthTotal = (advancers ?? 0) + (decliners ?? 0);

  return (
    <div className="space-y-8">
      <section aria-labelledby="kr-why-title">
        <SectionTitle id="kr-why-title" aside="KRX 종가 기준">
          왜 이런 날씨인가요
        </SectionTitle>
        {ratio != null ? (
          <p className="mt-3 text-[15px] leading-[1.55]">
            <Term id="uptrendKr">상승추세</Term>에 있는 종목이 <span className="font-semibold">{pct(ratio)}</span>예요
            {universe != null && <> ({universe.toLocaleString("ko-KR")}개 중 {Math.round(ratio * universe).toLocaleString("ko-KR")}개)</>}.
            {percentile != null && <> 최근 1년 중 아래에서 {Math.round(percentile)}% 자리이고</>}
            {median != null && <>, 보통은 {pct(median)}예요</>}
            {weather.uptrendSlope != null && <>. 10일 평균은 {weather.uptrendSlope > 0 ? "오르는 중" : "내려가는 중"}이에요</>}.
          </p>
        ) : (
          <p className="mt-3 text-[15px] text-text-muted">상승추세 비율 데이터 없음</p>
        )}

        {advancers != null && decliners != null && breadthTotal > 0 && (
          <div className="mt-5">
            <p className="text-[13px] text-text-secondary">그날 오른 종목과 내린 종목</p>
            <div className="mt-2 flex h-2 gap-[2px]" role="img" aria-label={`오른 종목 ${advancers}개, 내린 종목 ${decliners}개`}>
              <span className="h-full rounded-l-full bg-up" style={{ width: `${(advancers / breadthTotal) * 100}%` }} />
              <span className="h-full flex-1 rounded-r-full bg-down" />
            </div>
            <div className="mt-1.5 flex justify-between text-[13px] tabular-nums">
              <span className="text-up">▲ {advancers.toLocaleString("ko-KR")}개</span>
              <span className="text-down">▼ {decliners.toLocaleString("ko-KR")}개</span>
            </div>
          </div>
        )}
      </section>

      <section aria-labelledby="kr-clear-title">
        <SectionTitle id="kr-clear-title">{weather.condition === "clear" ? "맑음이 유지되려면" : "다시 맑아지려면"}</SectionTitle>
        {steps ? (
          <>
            <StepList steps={steps} />
            <p className="mt-4 text-[13px] leading-[1.5] text-text-muted">
              두 조건을 다 채우면 맑음이에요. 비율이 1년 중 하위 {KR_WEATHER_RULE.rainBelowPercentile}% 안이고 10일 평균이 오르지 않으면 비, 그 사이는 흐림이에요.
            </p>
          </>
        ) : (
          <p className="mt-3 text-[15px] text-text-muted">판정에 쓸 이력이 아직 짧아요</p>
        )}
      </section>
    </div>
  );
}
