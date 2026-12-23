"use client";

import type { BoardPeriod, BoardSector, MarketCondition } from "@atlas/contracts";
import { Cloud, CloudRain, Sun } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { dayText } from "@/features/crew/labels";
import { useCrew } from "@/features/crew/use-crew";
import { marketName, plain, signed } from "@/shared/lib/format";
import { useMarket } from "@/shared/store/market";
import { LoadError, Skeleton } from "@/shared/ui/loading";
import { PageHeader } from "@/shared/ui/page-header";
import { Panel } from "@/shared/ui/panel";
import { Pct } from "@/shared/ui/pct";
import { Segmented } from "@/shared/ui/segmented";
import { Sheet } from "@/shared/ui/sheet";
import { BOARD_PERIODS, FULL } from "./heat";
import { HeatLegend, SectorMap } from "./sector-map";
import { SectorStocks } from "./sector-stocks";
import { useBoard, useNews } from "./use-board";
import { WhyList } from "./why-list";

const WEATHER: Record<MarketCondition, { icon: typeof Sun; label: string }> = {
  clear: { icon: Sun, label: "맑음" },
  cloudy: { icon: Cloud, label: "흐림" },
  rain: { icon: CloudRain, label: "비" },
};

/** 시장: 지도에서 섹터를 누르면 그 섹터의 종목이 전부 나온다 (2026-12-23 사용자 요청) */
export function MarketScreen() {
  const market = useMarket((s) => s.market);
  const board = useBoard(market);
  const crew = useCrew(market);
  const news = useNews(market);
  const [period, setPeriod] = useState<BoardPeriod>("d1");
  const [picked, setPicked] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);

  // 홈의 지도에서 섹터를 누르고 오면 그 섹터를 열어 둔다 (/market#반도체)
  useEffect(() => {
    const read = () => setPicked(decodeURIComponent(location.hash.slice(1)) || null);
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);

  const sectors = board.data?.sectors;
  const selected = sectors?.some((s) => s.name === picked) ? picked : (sectors?.[0]?.name ?? null);
  const select = (name: string) => {
    setPicked(name);
    history.replaceState(null, "", `#${encodeURIComponent(name)}`);
    // 좁은 화면에서는 목록이 한참 아래라 시트로 띄운다
    if (matchMedia("(max-width: 1023px)").matches) setSheet(true);
  };

  if (board.isPending) return <Skeleton className="mt-2 h-[80vh]" />;
  if (board.isError || !sectors) return <LoadError what="시장을" onRetry={() => void board.refetch()} />;
  const { asOf, index, advancers, decliners } = board.data;
  const weather = crew.data?.weather ? WEATHER[crew.data.weather] : null;
  const story = news.data?.story;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="시장" note={asOf && `${dayText(asOf)} 장 마감 기준`} />

      <Panel aria-labelledby="map-title">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <h2 id="map-title" className="text-[21px] font-bold tracking-[-0.02em]">
              {index?.label} <Pct value={index?.change[period]} digits={2} />
            </h2>
            <UpDown up={advancers} down={decliners} />
            {weather && (
              <span className="flex items-center gap-1.5 text-[14px]">
                <weather.icon size={18} aria-hidden className="text-text-secondary" />
                <span className="font-semibold">{weather.label}</span>
                {crew.data?.breadth != null && <span className="text-text-secondary">100종목 중 {Math.round(crew.data.breadth * 100)}종목이 오르는 흐름이에요</span>}
              </span>
            )}
          </div>
          <Segmented label="기간" options={BOARD_PERIODS} value={period} onChange={setPeriod} className="[&_button]:px-3" />
        </div>
        <SectorMap sectors={sectors} period={period} selected={selected} onSelect={select} className="mt-4 h-[520px] lg:h-[460px]" />
        <div className="mt-3">
          <HeatLegend period={period} />
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Panel aria-labelledby="rank-title" className="lg:h-[640px] lg:overflow-hidden">
          <SectorRank sectors={sectors} period={period} selected={selected} onSelect={select} />
        </Panel>
        {selected && (
          <Panel aria-label={`${selected} 종목`} className="hidden lg:flex lg:h-[640px]">
            <SectorStocks market={market} name={selected} period={period} className="w-full" />
          </Panel>
        )}
      </div>

      {story && story.sectors.length > 0 && (
        <Panel aria-labelledby="why-title">
          <h2 id="why-title" className="text-[21px] font-bold tracking-[-0.02em]">
            {dayText(story.tradeDate)} {marketName(market)} 시장, 왜 움직였나
          </h2>
          {story.summary && <p className="mt-1 text-[16px]">{plain(story.summary)}</p>}
          <div className="mt-2">
            <WhyList story={story} sectors={sectors} open={story.sectors.length} />
          </div>
        </Panel>
      )}

      <Sheet open={sheet && selected != null} onClose={() => setSheet(false)} title={`${marketName(market)} 섹터`}>
        {selected && <SectorStocks market={market} name={selected} period={period} />}
      </Sheet>
    </div>
  );
}

/** 오른 종목과 내린 종목 수를 막대 하나로 */
export function UpDown({ up, down }: { up: number; down: number }) {
  return (
    <span className="flex items-center gap-2 text-[14px] tabular-nums">
      <span className="text-up">오름 {up.toLocaleString("ko-KR")}</span>
      <span aria-hidden className="flex h-2 w-24 gap-0.5 overflow-hidden rounded-full">
        <span className="bg-up" style={{ flex: up }} />
        <span className="bg-down" style={{ flex: down }} />
      </span>
      <span className="text-down">내림 {down.toLocaleString("ko-KR")}</span>
    </span>
  );
}

/** 섹터를 많이 오른 순으로. 가운데 0에서 양쪽으로 뻗는 막대 */
function SectorRank({ sectors, period, selected, onSelect }: { sectors: BoardSector[]; period: BoardPeriod; selected: string | null; onSelect: (name: string) => void }) {
  const list = useMemo(() => [...sectors].sort((a, b) => (b.change[period] ?? -1e9) - (a.change[period] ?? -1e9)), [sectors, period]);
  const max = Math.max(FULL[period] / 2, ...list.map((s) => Math.abs(s.change[period] ?? 0)));
  return (
    <div className="flex h-full min-h-0 flex-col">
      <h2 id="rank-title" className="text-[21px] font-bold tracking-[-0.02em]">
        많이 오른 섹터부터
      </h2>
      <p className="mt-0.5 text-[13px] text-text-secondary">섹터를 누르면 들어 있는 종목이 전부 나와요</p>
      <ul className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {list.map((s) => {
          const v = s.change[period] ?? 0;
          const on = s.name === selected;
          return (
            <li key={s.name}>
              <button type="button" aria-pressed={on} onClick={() => onSelect(s.name)} className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-2.5 text-left ${on ? "bg-surface" : "hover:bg-surface"}`}>
                <span className="w-[132px] shrink-0 truncate text-[15px] font-semibold">
                  {s.name} <span className="text-[12px] font-normal text-text-muted">{s.count}</span>
                </span>
                <span aria-hidden className="relative h-3.5 min-w-0 flex-1">
                  <span className="absolute inset-y-0 left-1/2 w-px bg-text-faint" />
                  <span className={`absolute inset-y-0 ${v >= 0 ? "left-1/2 rounded-r-[4px] bg-up" : "right-1/2 rounded-l-[4px] bg-down"}`} style={{ width: `${(Math.abs(v) / max) * 50}%` }} />
                </span>
                <span className="w-16 shrink-0 text-right text-[14px] tabular-nums">{signed(v)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
