"use client";

import type { BoardSector, MarketStory } from "@atlas/contracts";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { plain } from "@/shared/lib/format";
import { Pct } from "@/shared/ui/pct";

/** 출처 주소에서 사이트 이름만 (www. 뗀 도메인) */
const site = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** 왜 움직였나: 크게 움직인 업종마다 무슨 일이 있었는지. 첫 줄은 펼쳐 두고, 나머지는 누르면 이유가 나온다 */
export function WhyList({ story, sectors = [], open = 1 }: { story: MarketStory; /** 종목 이름을 지도와 똑같이 쓰려고 */ sectors?: BoardSector[]; open?: number }) {
  const names = new Map(sectors.flatMap((s) => s.stocks.map((x) => [x.symbol, x.name])));
  return (
    <ul>
      {story.sectors.map((s, i) => (
        <li key={s.id} className="border-t border-border first:border-t-0">
          <details className="group" open={i < open}>
            <summary className="flex cursor-pointer list-none items-start gap-3 py-3 [&::-webkit-details-marker]:hidden">
              <Pct value={s.changePct} className="w-[60px] shrink-0 text-[15px] font-semibold" />
              <span className="min-w-0 flex-1 text-[15px] leading-snug">
                <span className="font-semibold">{s.name}</span>
                {s.headline && <span className="mt-0.5 block text-[14px] text-text-secondary">{plain(s.headline)}</span>}
              </span>
              <ChevronDown size={16} aria-hidden className="mt-1 shrink-0 text-text-faint transition-transform group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <div className="pb-4 pl-[72px]">
              {s.why && <p className="text-[14px] leading-[1.6]">{plain(s.why)}</p>}
              {s.leaders.length > 0 && (
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px]">
                  {s.leaders.map((l) => (
                    <Link key={l.symbol} href={`/stocks/${encodeURIComponent(l.symbol)}`} className="hover:underline">
                      {names.get(l.symbol) ?? l.name} <Pct value={l.changePct} />
                    </Link>
                  ))}
                </p>
              )}
              {s.sources.length > 0 && (
                <p className="mt-2 flex flex-wrap gap-x-3 text-[12px]">
                  {s.sources.slice(0, 2).map((x) => (
                    <a key={x.url} href={x.url} target="_blank" rel="noreferrer" title={x.title} className="text-text-muted underline underline-offset-2 hover:text-text">
                      {site(x.url)}
                    </a>
                  ))}
                </p>
              )}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
