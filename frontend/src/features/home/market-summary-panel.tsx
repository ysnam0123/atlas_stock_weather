import type { HomeResponse } from "@atlas/contracts";
import { CONDITION, pct } from "@/features/market/format";
import { sectorMeta } from "@/features/market/sectors";
import { formatKstTime } from "@/shared/lib/time";
import { LinkCapsule } from "@/shared/ui/capsule";
import { Panel } from "@/shared/ui/panel";

/**
 * 홈의 시장 요약: AI 해설 문장과 상위 섹터 3개. 순위·흐름·근거는 시장 화면에서 본다.
 * 해설은 Claude가 판정 숫자를 말로 옮긴 것이라 명조로 구분한다.
 */
export function MarketSummaryPanel({ home }: { home: HomeResponse }) {
  const { weather, sectors } = home;
  const commentary = weather?.commentary;
  const word = weather?.condition ? CONDITION[weather.condition].label : null;

  return (
    <div className="flex flex-col gap-3">
      <Panel aria-labelledby="market-summary-title">
        <h2 id="market-summary-title" className="text-[19px] font-semibold tracking-[-0.01em]">
          시장
        </h2>
        {commentary ? (
          <figure className="mt-2.5">
            <blockquote className="font-serif text-[15px] leading-[1.75] text-text">
              <p className="font-semibold">{commentary.headline}</p>
              {/* 첫 문장은 날씨와 비중을 다시 말하는 줄이라 날씨 패널과 겹쳐 뺀다 */}
              <p className="mt-1 text-text-secondary">{commentary.summary.slice(1).join(" ")}</p>
            </blockquote>
            {weather && <figcaption className="mt-1.5 text-[13px] text-text-muted">AI 해설, {formatKstTime(new Date(weather.analyzedAt))}</figcaption>}
          </figure>
        ) : (
          <p className="mt-2 text-[15px] text-text-muted">AI 해설 없음</p>
        )}
        {sectors && (
          <ol aria-label="상승추세 비율 상위 섹터" className="mt-4 flex flex-wrap gap-1.5">
            {sectors.items.slice(0, 3).map((s) => (
              <li key={s.sector} className="rounded-full bg-surface px-3 py-1.5 text-[13px]">
                {s.rank} {sectorMeta(s.sector).ko} <span className="text-text-muted tabular-nums">{pct(s.uptrendRatio)}</span>
              </li>
            ))}
          </ol>
        )}
      </Panel>
      <LinkCapsule href="/market#sectors">섹터 순위와 흐름</LinkCapsule>
      {word && <LinkCapsule href="/market#why">왜 {word}일까, 다시 맑아지려면</LinkCapsule>}
    </div>
  );
}
