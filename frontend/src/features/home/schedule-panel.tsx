import type { HomeResponse } from "@atlas/contracts";
import { displayName } from "@/shared/lib/format";
import { formatKstRelative, tradeDay } from "@/shared/lib/time";
import { Panel } from "@/shared/ui/panel";
import { daysUntil } from "./actions";

const SHOW_NEWS = 3;
const SHOW_EARNINGS = 4;

/** 일정과 읽을거리: 내 종목 실적 발표(미국 날짜)와 최근 3일 중요한 뉴스·공시 */
export function SchedulePanel({ home, now }: { home: HomeResponse; now: Date }) {
  const earnings = home.earnings.filter((e) => daysUntil(e.date, now) >= 0).slice(0, SHOW_EARNINGS);
  const news = [...home.intel.news].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, SHOW_NEWS);
  const row = "border-t border-border py-3 first:border-t-0";

  return (
    <Panel aria-labelledby="schedule-title">
      <h2 id="schedule-title" className="text-[19px] font-semibold tracking-[-0.01em]">
        일정과 읽을거리
      </h2>
      {earnings.length === 0 && news.length === 0 ? (
        <p className="mt-2 text-[15px] leading-normal text-text-secondary">다가오는 실적 발표와 최근 중요한 소식이 없어요.</p>
      ) : (
        <ul className="mt-1">
          {earnings.map((e) => {
            const d = daysUntil(e.date, now);
            const t = tradeDay(e.date);
            return (
              <li key={`e-${e.symbol}-${e.date}`} className={`${row} flex items-center justify-between gap-3 text-[15px]`}>
                <span className="min-w-0 truncate">{displayName(e)} 실적 발표</span>
                <span className="shrink-0 text-text-secondary tabular-nums">
                  {t.month}월 {t.day}일{d <= 7 && <span className="ml-1.5 font-semibold text-primary-text">{d === 0 ? "오늘" : `D-${d}`}</span>}
                </span>
              </li>
            );
          })}
          {news.map((n) => (
            <li key={n.id} className={row}>
              <p className="text-[12px] text-text-muted">
                {displayName(n)}, {formatKstRelative(new Date(n.publishedAt), now)}
                {n.kind === "sec" ? ", SEC 공시" : n.kind === "dart" ? ", DART 공시" : n.kind === "insider" ? ", 임원·주요주주" : ""}
              </p>
              <a href={n.url} target="_blank" rel="noreferrer" className="mt-0.5 block text-[15px] leading-normal hover:text-primary-text">
                {n.title}
              </a>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
