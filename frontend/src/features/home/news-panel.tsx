import type { HomeResponse } from "@atlas/contracts";
import { displayName } from "@/shared/lib/format";
import { formatKstRelative, kstDayNumber, tradeDay } from "@/shared/lib/time";
import { useNow } from "@/shared/lib/use-now";
import { Panel } from "@/shared/ui/panel";

/** 내 종목 소식과 실적 발표 날짜 (미국 응답에 두 시장이 같이 온다) */
export function NewsPanel({ home }: { home: HomeResponse | undefined }) {
  const now = useNow();
  const news = [...(home?.intel.news ?? [])].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 3);
  const earnings = (home?.earnings ?? []).filter((e) => (!now || tradeDay(e.date).dayNumber >= kstDayNumber(now) - 1)).slice(0, 2);
  return (
    <Panel aria-labelledby="news-title">
      <h2 id="news-title" className="text-[19px] font-bold tracking-[-0.02em]">
        내 종목 소식
      </h2>
      {earnings.length + news.length === 0 ? (
        <p className="mt-2 text-[14px] leading-relaxed text-text-secondary">최근 사흘 동안 눈여겨볼 뉴스나 공시가 없었어요.</p>
      ) : (
        <ul className="mt-1">
          {earnings.map((e) => (
            <li key={e.symbol + e.date} className="flex justify-between gap-3 border-t border-border py-2.5 text-[14px] first:border-t-0">
              <span className="min-w-0 truncate font-medium">{displayName(e)} 분기 성적 발표</span>
              <span className="shrink-0 text-text-secondary">
                {tradeDay(e.date).month}월 {tradeDay(e.date).day}일
              </span>
            </li>
          ))}
          {news.map((n) => (
            <li key={n.id} className="border-t border-border py-2.5 first:border-t-0">
              <a href={n.url} target="_blank" rel="noreferrer" className="block text-[14px] leading-snug hover:underline">
                {n.title}
              </a>
              <span className="mt-0.5 block text-[12px] text-text-muted">
                {displayName(n)}
                {now && `, ${formatKstRelative(new Date(n.publishedAt), now)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
