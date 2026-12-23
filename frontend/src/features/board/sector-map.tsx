"use client";

import type { BoardPeriod, BoardSector } from "@atlas/contracts";
import { type PointerEvent, useMemo, useState } from "react";
import { signed } from "@/shared/lib/format";
import { useSize } from "@/shared/lib/use-width";
import { FULL, heat } from "./heat";
import { squarify } from "./treemap";

const HEAD = 20;
const GAP = 2;

/**
 * 시장 지도: 네모 크기 = 회사 크기, 색 = 오르내림. 섹터 묶음을 누르면 그 섹터의 종목이 전부 열린다.
 * 마우스를 올리면 그 종목의 이름과 등락이 뜬다.
 */
export function SectorMap({ sectors, period, selected, onSelect, className = "h-[420px]" }: { sectors: BoardSector[]; period: BoardPeriod; selected?: string | null; onSelect: (name: string) => void; className?: string }) {
  const [ref, { width, height }] = useSize<HTMLDivElement>();
  const [tip, setTip] = useState<{ x: number; y: number; name: string; pct: number | null; sector: string } | null>(null);

  const layout = useMemo(() => {
    if (!width || !height) return [];
    const boxes = squarify(sectors.map((s) => s.cap), { x: 0, y: 0, w: width, h: height });
    return sectors.map((s, i) => {
      const b = boxes[i];
      const head = b.w > 44 && b.h > 44 ? HEAD : 0;
      const inner = { x: 0, y: head, w: Math.max(0, b.w - GAP * 2), h: Math.max(0, b.h - GAP * 2 - head) };
      return { s, b, head, tiles: squarify(s.stocks.map((x) => x.cap), inner) };
    });
  }, [sectors, width, height]);

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-stock]");
    if (!el || e.pointerType === "touch") return setTip(null);
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ x: e.clientX - r.left, y: e.clientY - r.top, name: el.dataset.stock!, pct: el.dataset.pct ? Number(el.dataset.pct) : null, sector: el.dataset.sector! });
  };

  return (
    <div ref={ref} className={`relative w-full ${className}`} onPointerMove={move} onPointerLeave={() => setTip(null)}>
      {layout.map(({ s, b, head, tiles }) => (
        <button
          key={s.name}
          type="button"
          aria-pressed={selected === undefined ? undefined : selected === s.name}
          aria-label={`${s.name} ${s.change[period] == null ? "" : signed(s.change[period]!)}, 종목 ${s.count}개 보기`}
          onClick={() => onSelect(s.name)}
          className={`group absolute overflow-hidden rounded-[8px] text-left ${selected === s.name ? "z-10 outline-[3px] outline-text" : "hover:z-10 hover:outline-2 hover:outline-text/60"}`}
          style={{ left: b.x + GAP / 2, top: b.y + GAP / 2, width: Math.max(0, b.w - GAP), height: Math.max(0, b.h - GAP) }}
        >
          <span className="absolute inset-0 bg-surface-raised" />
          {head > 0 && (
            <span className="absolute inset-x-0 top-0 flex h-5 items-center gap-1.5 px-0.5 text-[12px] font-semibold whitespace-nowrap">
              <span className="truncate">{s.name}</span>
              {b.w > 110 && s.change[period] != null && <span className="font-medium text-text-secondary tabular-nums">{signed(s.change[period]!)}</span>}
            </span>
          )}
          {s.stocks.map((x, i) => {
            const t = tiles[i];
            if (t.w < 3 || t.h < 3) return null;
            const pct = x.change[period];
            // 이름은 칸에 들어갈 때만 쓴다. 안 들어가면 마우스를 올렸을 때 뜬다
            const { lines, size } = fitName(x.name, t.w - 6, t.h - 4);
            const showName = size >= 9.5;
            const pctSize = Math.max(10, size - 2);
            return (
              <span
                key={x.symbol}
                data-stock={x.name}
                data-pct={pct ?? ""}
                data-sector={s.name}
                className="absolute flex flex-col items-center justify-center overflow-hidden rounded-[4px] px-0.5 text-center leading-[1.15]"
                style={{ left: t.x + GAP / 2, top: t.y + GAP / 2, width: Math.max(0, t.w - GAP), height: Math.max(0, t.h - GAP), ...heat(pct, period) }}
              >
                {showName && (
                  <span className="font-semibold whitespace-nowrap" style={{ fontSize: size }}>
                    {lines.map((l) => (
                      <span key={l} className="block">
                        {l}
                      </span>
                    ))}
                  </span>
                )}
                {showName && pct != null && t.h > (lines.length * size + pctSize) * 1.15 + 4 && t.w > pctSize * 3.6 && (
                  <span className="whitespace-nowrap tabular-nums" style={{ fontSize: pctSize }}>
                    {signed(pct)}
                  </span>
                )}
              </span>
            );
          })}
        </button>
      ))}
      {tip && (
        <div className="pointer-events-none absolute z-20 rounded-xl bg-text px-3 py-2 text-[13px] leading-snug whitespace-nowrap text-white" style={{ top: Math.max(0, tip.y - 56), ...(tip.x > width / 2 ? { right: width - tip.x + 10 } : { left: tip.x + 10 }) }}>
          <div className="font-semibold">
            {tip.name} {tip.pct != null && <span className="tabular-nums">{signed(tip.pct)}</span>}
          </div>
          <div className="text-[12px] opacity-75">{tip.sector} 종목 전부 보기</div>
        </div>
      )}
    </div>
  );
}

/** 글자 폭 어림 (em): 한글 0.92, 영문 대문자 0.76, 나머지 0.6 */
const emWidth = (s: string) => [...s].reduce((a, c) => a + (/[\u3131-\uD79D]/.test(c) ? 0.92 : /[A-Z&]/.test(c) ? 0.76 : 0.6), 0);

/** 회사 이름에서 끊어 읽는 자리 */
const TAIL = /(에너지솔루션|에너빌리티|에어로스페이스|한국조선해양|중공업|금융지주|홀딩스|바이오로직스|퓨처엠|이노베이션|디스플레이|일렉트릭|모비스|글로비스|테크놀로지|인터내셔널|생명|화재|지주|시스템|솔루션|제약|바이오|전자|항공)$/;

/** 칸에 가장 크게 들어가는 쪽으로: 한 줄 또는 말이 끊기는 자리에서 두 줄 */
function fitName(name: string, w: number, h: number): { lines: string[]; size: number } {
  const fit = (lines: string[]) => ({ lines, size: Math.min(18, w / Math.max(...lines.map(emWidth)), h / (lines.length * 1.15)) });
  const one = fit([name]);
  const space = name.lastIndexOf(" ");
  const cut = space > 0 ? space : name.search(TAIL);
  if (cut <= 0) return one;
  const two = fit([name.slice(0, cut), name.slice(cut).trim()]);
  return two.size > one.size + 1 ? two : one;
}

/** 색 읽는 법 한 줄 */
export function HeatLegend({ period }: { period: BoardPeriod }) {
  const f = FULL[period];
  return (
    <p className="flex items-center gap-1.5 text-[12px] text-text-secondary">
      네모가 클수록 큰 회사
      <span aria-hidden className="ml-2 flex overflow-hidden rounded-[4px]">
        {[-f, -f * 0.6, -f * 0.3, 0, f * 0.3, f * 0.6, f].map((v) => (
          <span key={v} className="h-3 w-5" style={{ background: heat(v, period).background }} />
        ))}
      </span>
      파랑은 내림, 빨강은 오름
    </p>
  );
}
