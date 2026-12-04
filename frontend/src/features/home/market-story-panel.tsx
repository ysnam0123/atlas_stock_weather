"use client";

import type { Market, MarketStory } from "@atlas/contracts";
import { useState } from "react";
import { displayName, marketName } from "@/shared/lib/format";
import { tradeDay } from "@/shared/lib/time";
import { Panel } from "@/shared/ui/panel";
import { TextTabs } from "@/shared/ui/text-tabs";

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

/** 한국 이야기는 08:40, 미국은 13:30에 나온다. 그 사이(오전)에는 한국이 더 새 소식이라 먼저 보여준다 */
const freshFirst = (now: Date): Market => {
  const kst = (now.getUTCHours() + 9) % 24 + now.getUTCMinutes() / 60;
  return kst >= 8.5 && kst < 13.5 ? "kr" : "us";
};

/**
 * 어제 시장에서 있었던 일: 크게 움직인 업종마다 등락·대표 종목(스크립트 숫자)과 무슨 일·왜·출처(Claude가 검색).
 * "오늘 국장 반도체는 왜 안 좋았지?"를 홈에서 알 수 있게 (2026-12-04 사용자 요청). 이유는 지난 일만 말한다 (절대 규칙 7).
 * 두 시장을 볼 때는 한 박스에 미국 | 한국 글자 탭 (내 종목 | 관심 종목과 같은 모양, 2026-12-04 사용자 요청).
 */
export function MarketStoryPanel({ stories, now }: { stories: { market: Market; story: MarketStory | null | undefined }[]; now: Date }) {
  const [picked, setPicked] = useState<Market | null>(null);
  const fresh = freshFirst(now);
  const market = picked ?? (stories.some((x) => x.market === fresh) ? fresh : stories[0]?.market ?? "us");
  const story = stories.find((x) => x.market === market)?.story;
  const tabs = stories.map((x) => ({ value: x.market, label: marketName(x.market) }));
  const t = story ? tradeDay(story.tradeDate) : null;

  return (
    <Panel aria-label="시장에서 있었던 일">
      <div className="flex items-center justify-between gap-3">
        {tabs.length > 1 ? (
          <TextTabs tabs={tabs} value={market} onChange={setPicked} idPrefix="story" />
        ) : (
          <h2 className="text-[19px] font-semibold tracking-[-0.01em]">{marketName(market)} 시장에서 있었던 일</h2>
        )}
        {t && (
          <span className="shrink-0 text-[13px] text-text-muted">
            {tabs.length > 1 && <span className="hidden sm:inline">시장에서 있었던 일, </span>}
            {t.month}월 {t.day}일 장
          </span>
        )}
      </div>
      <div id="story-panel" role={tabs.length > 1 ? "tabpanel" : undefined} aria-labelledby={tabs.length > 1 ? `story-${market}` : undefined}>
        {story ? <StoryBody story={story} /> : <p className="mt-2 text-[15px] text-text-muted">아직 정리된 내용이 없어요. 다음 분석 때 채워져요.</p>}
      </div>
    </Panel>
  );
}

function StoryBody({ story }: { story: MarketStory }) {
  return (
    <>
      {story.summary && <p className="mt-2 text-[16px] leading-normal font-medium">{story.summary}</p>}
      <p className="mt-1.5 text-[13px] text-text-secondary">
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
            <li key={s.id} className="border-t border-border py-3.5 last:pb-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[16px] font-semibold">{s.name}</span>
                <Change pct={s.changePct} className="shrink-0 text-[15px] font-medium" />
              </div>
              {s.leaders.length > 0 && (
                <p className="mt-0.5 text-[13px] text-text-secondary">
                  {s.leaders.map((l, i) => (
                    <span key={l.symbol}>
                      {i > 0 && ", "}
                      {displayName({ nameKo: null, nameEn: l.name })} <Change pct={l.changePct} />
                    </span>
                  ))}
                </p>
              )}
              {s.headline && <p className="mt-2 text-[15px] leading-normal">{s.headline}</p>}
              {s.why && <p className="mt-1 text-[14px] leading-[1.6] text-text-secondary">{s.why}</p>}
              {s.sources.length > 0 && (
                <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
                  {s.sources.slice(0, 2).map((src) => (
                    <a key={src.url} href={src.url} target="_blank" rel="noreferrer" title={src.title} className="text-text-muted underline-offset-2 hover:text-text hover:underline">
                      {site(src.url)}
                    </a>
                  ))}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {!story.summary && story.sectors.length > 0 && <p className="mt-3 text-[12px] text-text-muted">이유는 아직 찾지 못했어요. 업종 등락 숫자만 보여드려요.</p>}
    </>
  );
}
