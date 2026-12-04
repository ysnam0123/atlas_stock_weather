"use client";

import type { Market, MarketStory } from "@atlas/contracts";
import { ChevronDown } from "lucide-react";
import { displayName, marketName } from "@/shared/lib/format";
import { tradeDay } from "@/shared/lib/time";
import { MarketTabs, useMarketTab } from "@/shared/ui/market-tabs";

/** 등락: 한국식 상승 빨강·하락 파랑, 기호를 같이 써서 색만으로 구분하지 않는다 */
function Change({ pct, className = "", digits = 1 }: { pct: number; className?: string; digits?: number }) {
  const tone = pct > 0 ? "text-up" : pct < 0 ? "text-down" : "text-text-muted";
  return (
    <span className={`tabular-nums ${tone} ${className}`}>
      {pct > 0 ? "▲" : pct < 0 ? "▼" : ""}
      {Math.abs(pct).toFixed(digits)}%
    </span>
  );
}

/** 출처 주소에서 사이트 이름만 (www. 뗀 도메인) */
const site = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/**
 * 어제 시장에서 있었던 일: 크게 움직인 업종마다 등락·대표 종목(스크립트 숫자)과 무슨 일·왜·출처(Claude가 검색).
 * "오늘 국장 반도체는 왜 안 좋았지?"를 홈에서 알 수 있게 (2026-12-04 사용자 요청). 이유는 지난 일만 말한다 (절대 규칙 7).
 * 패널 없이 내용만: 홈에서 날씨와 한 박스에 담는다. 두 시장이면 제목 옆 미국 | 한국 전환 (MarketTabs).
 */
export function MarketStory({ stories, now }: { stories: { market: Market; story: MarketStory | null | undefined }[]; now: Date }) {
  const markets = stories.map((x) => x.market);
  const [market, setMarket] = useMarketTab(markets, now);
  const story = stories.find((x) => x.market === market)?.story;
  const multi = markets.length > 1;

  return (
    <section aria-labelledby="story-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="story-title" className="text-[19px] font-semibold tracking-[-0.01em]">
          {multi ? "" : `${marketName(market)} `}시장에서 있었던 일
        </h2>
        <MarketTabs markets={markets} value={market} onChange={setMarket} idPrefix="story" />
      </div>
      <div id="story-panel" role={multi ? "tabpanel" : undefined} aria-labelledby={multi ? `story-${market}` : undefined}>
        {story ? <StoryBody story={story} /> : <p className="mt-1 text-[15px] text-text-muted">아직 정리된 내용이 없어요. 다음 분석 때 채워져요.</p>}
      </div>
    </section>
  );
}

function StoryBody({ story }: { story: MarketStory }) {
  return (
    <>
      {story.summary && <p className="mt-1 text-[16px] leading-normal font-medium">{story.summary}</p>}
      <p className="mt-1.5 text-[13px] text-text-secondary">
        {tradeDay(story.tradeDate).month}월 {tradeDay(story.tradeDate).day}일 장{". "}
        {story.index && (
          <>
            {story.index.name} <Change pct={story.index.changePct} digits={2} />
            {". "}
          </>
        )}
        오른 종목 {story.advancers.toLocaleString("ko-KR")}개, 내린 종목 {story.decliners.toLocaleString("ko-KR")}개
      </p>

      {story.sectors.length > 0 && (
        <ul className="mt-3">
          {story.sectors.map((s) => (
            <li key={s.id} className="border-t border-border">
              {/* 한 줄로 접어 두고, 누르면 이유·대표 종목·출처를 펼친다 (홈은 짧게, 2026-12-04) */}
              <details className="group">
                <summary className="pressable flex min-h-[52px] cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-[15px] font-semibold">{s.name}</span>
                      <Change pct={s.changePct} className="shrink-0 text-[15px] font-medium" />
                    </span>
                    {s.headline && <span className="mt-0.5 block truncate text-[13px] text-text-secondary group-open:whitespace-normal">{s.headline}</span>}
                  </span>
                  <ChevronDown size={16} aria-hidden className="shrink-0 text-text-faint transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                </summary>
                <div className="pb-3.5 pr-7">
                  {s.why && <p className="text-[14px] leading-[1.6] text-text-secondary">{s.why}</p>}
                  {s.leaders.length > 0 && (
                    <p className="mt-1.5 text-[13px] text-text-secondary">
                      {s.leaders.map((l, i) => (
                        <span key={l.symbol}>
                          {i > 0 && ", "}
                          {displayName({ nameKo: null, nameEn: l.name })} <Change pct={l.changePct} />
                        </span>
                      ))}
                    </p>
                  )}
                  {s.sources.length > 0 && (
                    <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
                      {s.sources.slice(0, 2).map((src) => (
                        <a key={src.url} href={src.url} target="_blank" rel="noreferrer" title={src.title} className="text-text-muted underline-offset-2 hover:text-text hover:underline">
                          {site(src.url)}
                        </a>
                      ))}
                    </p>
                  )}
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      {!story.summary && story.sectors.length > 0 && <p className="mt-3 text-[12px] text-text-muted">이유는 아직 찾지 못했어요. 업종 등락 숫자만 보여드려요.</p>}
    </>
  );
}
