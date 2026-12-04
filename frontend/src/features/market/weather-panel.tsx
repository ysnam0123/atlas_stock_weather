import type { HomeHistoryPoint, HomeWeather, Market } from "@atlas/contracts";
import { marketName } from "@/shared/lib/format";
import { tradeDay } from "@/shared/lib/time";
import { Panel } from "@/shared/ui/panel";
import { Sparkline } from "@/shared/ui/sparkline";
import { CONDITION, conclusion, pct } from "./format";

/**
 * 시장 날씨 한 장: 날씨 한 단어, 자세 한 줄, 주식 비중 상한(미국만), 오르는 흐름 종목 비율 1년 선.
 * 날씨는 현재 상태다 (절대 규칙 7). 값은 전부 스크립트 판정 그대로.
 * 한국은 KRX 종가로 계산하고 자료가 다음 날 아침에 올라와서, 어느 날 장인지와 기준을 같이 적는다 (절대 규칙 6).
 * compact: 홈에서 미국·한국을 두 칸으로 나란히 둘 때. 글자와 선을 줄인다.
 */
export function WeatherPanel({
  weather,
  history,
  market = "us",
  compact = false,
}: {
  weather: HomeWeather | null;
  history: HomeHistoryPoint[];
  market?: Market;
  compact?: boolean;
}) {
  const name = marketName(market);
  if (!weather?.condition) {
    return (
      <Panel aria-label={`${name} 시장 날씨`}>
        <p className="text-[15px] text-text-muted">{name} 시장 날씨 데이터 없음</p>
      </Panel>
    );
  }
  const c = CONDITION[weather.condition];
  const t = tradeDay(weather.tradeDate);
  const ratios = history.map((h) => h.uptrendRatio).filter((v): v is number => v != null);

  return (
    <Panel aria-label={`${name} 시장 날씨`} className="!rounded-[32px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px] text-text-muted">
        <span>
          {name}, {t.month}월 {t.day}일 {market === "kr" ? "KRX 종가" : "장"}
        </span>
        {weather.exposureCeiling != null && (
          <span className="tabular-nums">
            비중 상한 <strong className="font-semibold text-text">{weather.exposureCeiling}%</strong>
          </span>
        )}
      </div>
      <div className={`flex items-center ${compact ? "mt-2 gap-2.5" : "mt-2.5 gap-3"}`}>
        <c.icon size={compact ? 30 : 40} strokeWidth={1.6} className={c.color} aria-hidden />
        <span className={`leading-none font-normal tracking-[-0.04em] ${compact ? "text-[40px]" : "text-[56px]"}`}>{c.label}</span>
      </div>
      <p className={`leading-normal text-text-secondary ${compact ? "mt-2 text-[14px]" : "mt-2.5 text-[15px]"}`}>{conclusion(weather.condition, weather.exposureCeiling).title}</p>

      {weather.uptrendRatio != null && ratios.length > 1 && (
        <div className={compact ? "mt-3" : "mt-4"}>
          <Sparkline
            values={ratios}
            guide={weather.uptrendMedian}
            min={0}
            className={compact ? "h-8" : undefined}
            label={`오르는 흐름의 종목 비율 1년, 지금 ${pct(weather.uptrendRatio)}`}
          />
          <div className="mt-1 flex justify-between text-[12px] text-text-muted tabular-nums">
            <span>{compact ? "오르는 흐름, 1년" : "오르는 흐름의 종목, 1년"}</span>
            <span>
              지금 <strong className="font-semibold text-text">{pct(weather.uptrendRatio)}</strong>
            </span>
          </div>
        </div>
      )}
    </Panel>
  );
}
