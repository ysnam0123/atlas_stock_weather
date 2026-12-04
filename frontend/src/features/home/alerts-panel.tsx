"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Panel } from "@/shared/ui/panel";
import type { HomeAction } from "./actions";

/** 처음엔 이만큼만 보이고 나머지는 "n개 더 보기" */
const SHOWN = 4;

type Row = Pick<HomeAction, "key" | "tone" | "kicker" | "text"> & { href?: string; onClick?: () => void };

/**
 * 지금 볼 것: 알림 한 박스 안에 한 줄씩 (2026-12-04). alert는 주황 점, info는 회색 점. 누르면 그 내용이 있는 곳으로.
 * 규칙은 actions.ts. 휴장 안내처럼 갈 곳 없는 줄은 화살표가 없다.
 */
export function AlertsPanel({ rows, className = "" }: { rows: Row[]; className?: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, SHOWN);
  return (
    <Panel aria-labelledby="alerts-title" className={className}>
      <h2 id="alerts-title" className="text-[19px] font-semibold tracking-[-0.01em]">
        지금 볼 것 <span className="text-[15px] font-normal text-text-muted tabular-nums">{rows.length}</span>
      </h2>
      <ul className="mt-1.5">
        {shown.map((r) => (
          <li key={r.key} className="border-t border-border first:border-t-0">
            <AlertRow row={r} />
          </li>
        ))}
      </ul>
      {rows.length > SHOWN && (
        <button type="button" onClick={() => setAll((v) => !v)} className="pressable mt-1 inline-flex min-h-11 items-center text-[14px] text-text-secondary">
          {all ? "접기" : `${rows.length - SHOWN}개 더 보기`}
        </button>
      )}
    </Panel>
  );
}

function AlertRow({ row }: { row: Row }) {
  const body = (
    <>
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${row.tone === "alert" ? "bg-primary" : "bg-text-faint"}`} />
      <span className="min-w-0 flex-1">
        {row.kicker && <span className="block truncate text-[12px] text-text-muted">{row.kicker}</span>}
        <span className={`block text-[15px] leading-snug ${row.tone === "alert" ? "font-semibold" : ""}`}>{row.text}</span>
      </span>
      {(row.href || row.onClick) && <ChevronRight size={18} aria-hidden className="shrink-0 text-text-faint" />}
    </>
  );
  const cls = "pressable flex min-h-14 w-full items-center gap-3 py-2.5 text-left";
  if (row.href) return <Link href={row.href} className={cls}>{body}</Link>;
  if (row.onClick) return <button type="button" onClick={row.onClick} className={cls}>{body}</button>;
  return <div className={cls}>{body}</div>;
}
