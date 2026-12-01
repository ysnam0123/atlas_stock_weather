import type { Market } from "@atlas/contracts";
import { money } from "@/shared/lib/format";

export interface RulerMark {
  kind: "stop" | "avg" | "trigger" | "target";
  value: number;
}

const NAME: Record<RulerMark["kind"], string> = { stop: "손절", avg: "평단", trigger: "매수 조건", target: "목표" };

/**
 * 가격 자: 손절·평단·매수 조건·목표와 지금 가격을 선 하나에 놓는다 (docs/frontend.md).
 * 손절에서 지금까지는 옅은 주황(떨어지면 잃는 구간). 숫자는 양 끝 두 개만 적고, 나머지는 눈금만.
 * 보이는 그림은 aria-hidden이고 같은 내용을 글로 한 줄 남긴다.
 */
export function PriceRuler({ now, marks, market }: { now: number | null; marks: RulerMark[]; market: Market }) {
  const values = [...marks.map((m) => m.value), ...(now != null ? [now] : [])];
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = (hi - lo) * 0.06 || hi * 0.02;
  const at = (v: number) => ((v - (lo - pad)) / (hi - lo + pad * 2)) * 100;

  const stop = marks.find((m) => m.kind === "stop");
  // 오른쪽 끝 이름표: 목표 → 평단 → 매수 조건 순 (v2 규칙은 고정 목표가 없다)
  const right = marks.find((m) => m.kind === "target") ?? marks.find((m) => m.kind === "avg") ?? marks.find((m) => m.kind === "trigger");
  const label = (m: RulerMark) => `${NAME[m.kind]} ${money(m.value, market)}`;
  const summary = [now != null && `지금 ${money(now, market)}`, ...marks.map(label)].filter(Boolean).join(", ");

  return (
    <div className="mt-3">
      <p className="sr-only">{summary}</p>
      <div aria-hidden className="relative h-[30px] tabular-nums">
        <div className="absolute inset-x-0 top-[6px] h-0.5 rounded-full bg-border" />
        {stop && now != null && now > stop.value && (
          <div className="absolute top-[6px] h-0.5 bg-primary/45" style={{ left: `${at(stop.value)}%`, width: `${at(now) - at(stop.value)}%` }} />
        )}
        {marks.map((m) => (
          <div
            key={m.kind}
            className={`absolute top-[3px] -ml-px h-2 w-0.5 rounded-full ${m.kind === "avg" ? "bg-text-faint" : "bg-text"}`}
            style={{ left: `${at(m.value)}%` }}
          />
        ))}
        {now != null && <div className="absolute top-[2px] -ml-[5px] size-2.5 rounded-full bg-primary" style={{ left: `${at(now)}%` }} />}
        <span className="absolute top-4 left-0 text-[11px] whitespace-nowrap text-text-muted">{stop ? label(stop) : "손절가 없음"}</span>
        {right && <span className="absolute top-4 right-0 text-[11px] whitespace-nowrap text-text-muted">{label(right)}</span>}
      </div>
    </div>
  );
}
