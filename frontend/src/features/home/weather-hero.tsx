import type { HomeWeather, Market } from "@atlas/contracts";
import { CONDITION, conclusion, pct } from "@/features/market/format";
import { marketName } from "@/shared/lib/format";
import { tradeDay } from "@/shared/lib/time";
import { Panel } from "@/shared/ui/panel";

/** 자세 한 줄은 더 조심해야 하는 시장을 따른다 */
const SEVERITY = { clear: 0, cloudy: 1, rain: 2 } as const;

/**
 * 홈 맨 위 날씨 패널 하나: 볼 시장의 날씨를 큰 글자로 (2026-12-04). 날씨 패널 모서리 32px (docs/frontend.md).
 * 두 시장이면 한 줄씩. 1년 선 대신 "지금 n%, 보통 m%"처럼 비교할 수 있는 숫자만 둔다 (선은 시장 화면에).
 * 날씨는 현재 상태다 (절대 규칙 7). 값은 스크립트 판정 그대로, 기준 장 날짜를 같이 적는다 (절대 규칙 6).
 */
export function WeatherHero({ rows }: { rows: { market: Market; weather: HomeWeather | null }[] }) {
  const ok = rows.filter((r): r is { market: Market; weather: HomeWeather & { condition: NonNullable<HomeWeather["condition"]> } } => r.weather?.condition != null);
  const worst = ok.length ? ok.reduce((a, b) => (SEVERITY[b.weather.condition] > SEVERITY[a.weather.condition] ? b : a)) : null;
  const single = rows.length === 1;

  return (
    <Panel aria-label="시장 날씨" className="!rounded-[32px]">
      <p className="text-[13px] text-text-secondary">{basisLine(rows)}</p>
      <ul className={single ? "mt-2" : "mt-3 space-y-4"}>
        {rows.map((r) => (
          <li key={r.market}>{r.weather?.condition ? <Row market={r.market} weather={r.weather} single={single} /> : <Missing market={r.market} />}</li>
        ))}
      </ul>
      {worst && (
        <p className="mt-5 border-t border-border pt-4 text-[17px] leading-normal font-medium tracking-[-0.01em]">
          {conclusion(worst.weather.condition, worst.market === "us" ? worst.weather.exposureCeiling : null).title}
        </p>
      )}
    </Panel>
  );
}

function Row({ market, weather, single }: { market: Market; weather: HomeWeather; single: boolean }) {
  const c = CONDITION[weather.condition!];
  return (
    <div className="flex items-center gap-4 sm:gap-6">
      <span className={`flex shrink-0 items-center gap-2.5 ${single ? "" : "w-[9.5rem] sm:w-44"}`}>
        <c.icon size={single ? 44 : 34} strokeWidth={1.6} className={c.color} aria-hidden />
        <span className={`leading-none tracking-[-0.04em] ${single ? "text-[56px]" : "text-[44px]"}`}>{c.label}</span>
      </span>
      <span className="min-w-0 text-[14px] leading-[1.5] text-text-secondary">
        <span className="block font-semibold text-text">
          {marketName(market)}
          {weather.exposureCeiling != null && <span className="font-normal text-text-secondary">, 주식 비중 {weather.exposureCeiling}%까지</span>}
        </span>
        {weather.uptrendRatio != null && (
          <span className="block tabular-nums">
            오르는 흐름 종목 {pct(weather.uptrendRatio)}
            {weather.uptrendMedian != null && `, 보통 ${pct(weather.uptrendMedian)}`}
          </span>
        )}
      </span>
    </div>
  );
}

function Missing({ market }: { market: Market }) {
  return <p className="py-2 text-[15px] text-text-muted">{marketName(market)} 시장 날씨 데이터 없음</p>;
}

/** "12월 3일 장 마감 기준". 두 시장의 장 날짜가 다르면 따로 적는다 */
function basisLine(rows: { market: Market; weather: HomeWeather | null }[]) {
  const dates = rows.filter((r) => r.weather).map((r) => ({ market: r.market, t: tradeDay(r.weather!.tradeDate) }));
  if (!dates.length) return "시장 날씨";
  const same = dates.every((d) => d.t.dayNumber === dates[0].t.dayNumber);
  if (same) return `${dates[0].t.month}월 ${dates[0].t.day}일 장 마감 기준`;
  return dates.map((d) => `${marketName(d.market)} ${d.t.month}월 ${d.t.day}일`).join(", ") + " 장 마감 기준";
}
