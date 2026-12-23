"use client";

import { useRouter } from "next/navigation";
import { SectorMap, HeatLegend } from "@/features/board/sector-map";
import { useBoard, useNews } from "@/features/board/use-board";
import { UpDown } from "@/features/board/market-screen";
import { WhyList } from "@/features/board/why-list";
import { dayText } from "@/features/crew/labels";
import { Race } from "@/features/crew/race";
import { useCrew } from "@/features/crew/use-crew";
import { plain } from "@/shared/lib/format";
import { useMarket } from "@/shared/store/market";
import { LoadError, Skeleton } from "@/shared/ui/loading";
import { PageHeader } from "@/shared/ui/page-header";
import { Panel } from "@/shared/ui/panel";
import { Pct } from "@/shared/ui/pct";
import { ActivityPanel } from "./activity-panel";
import { FollowPanel } from "./follow-panel";
import { MinePanel } from "./mine-panel";
import { NewsPanel } from "./news-panel";
import { PicksPanel } from "./picks-panel";
import { QuizCard } from "./quiz-card";

/**
 * 오늘: AI 달리기 → AI들이 사는 종목 + 따라가기 → 시장 지도와 이유 → 내 종목·소식·눈 훈련.
 * "텅 비었다, 어렵다"는 지적으로 다시 만든 홈 (2026-12-23). 주식을 몰라도 읽히는 말만 쓴다.
 */
export function HomeScreen() {
  const market = useMarket((s) => s.market);
  const crew = useCrew(market);
  const board = useBoard(market);
  const news = useNews(market);
  // 내 종목 소식은 두 시장이 미국 응답에 같이 온다
  const intel = useNews("us");
  const router = useRouter();

  if (crew.isPending) return <Skeleton className="mt-2 h-[80vh]" />;
  if (crew.isError) return <LoadError what="AI 동물들을" onRetry={() => void crew.refetch()} />;
  const data = crew.data;
  const story = news.data?.story;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="오늘" note={data.asOf ? `${dayText(data.asOf)} 장 마감 기준` : undefined} />
      {!data.ready ? (
        <Panel>
          <p className="text-[17px] font-semibold">아직 시세를 받지 않았어요</p>
          <p className="mt-1 text-[14px] text-text-secondary">분석 워커를 켜 두면 다음 장이 끝난 뒤 자동으로 채워져요.</p>
        </Panel>
      ) : (
        <>
          <Race key={market} data={data} />
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_370px]">
            <PicksPanel data={data} />
            <div className="flex flex-col gap-4 md:max-xl:grid md:max-xl:grid-cols-2">
              <FollowPanel data={data} />
              <ActivityPanel data={data} />
            </div>
          </div>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_370px]">
            {board.data && board.data.sectors.length > 0 && (
              <Panel aria-labelledby="map-title" className="flex flex-col">
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <h2 id="map-title" className="text-[21px] font-bold tracking-[-0.02em]">
                    {board.data.index?.label} <Pct value={board.data.index?.change.d1} digits={2} />
                  </h2>
                  <UpDown up={board.data.advancers} down={board.data.decliners} />
                </div>
                <SectorMap sectors={board.data.sectors} period="d1" onSelect={(name) => router.push(`/market#${encodeURIComponent(name)}`)} className="mt-3 h-[420px] xl:h-auto xl:min-h-[420px] xl:flex-1" />
                <div className="mt-3">
                  <HeatLegend period="d1" />
                </div>
              </Panel>
            )}
            <Panel aria-labelledby="why-title">
              <h2 id="why-title" className="text-[19px] font-bold tracking-[-0.02em]">
                왜 움직였나
              </h2>
              {story ? (
                <>
                  {story.summary && <p className="mt-1.5 text-[15px] leading-snug">{plain(story.summary)}</p>}
                  <div className="mt-2">
                    <WhyList story={story} sectors={board.data?.sectors} />
                  </div>
                </>
              ) : (
                <p className="mt-2 text-[15px] text-text-secondary">이유는 다음 분석 때 채워져요.</p>
              )}
            </Panel>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <MinePanel />
            <NewsPanel home={intel.data} />
            <QuizCard market={market} />
          </div>
        </>
      )}
    </div>
  );
}
