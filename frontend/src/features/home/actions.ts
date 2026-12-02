import type { AiSignal, HomeCongressFlow, HomeEarnings, HomeWeather, MyResponse } from "@atlas/contracts";
import { clearSteps } from "@/features/market/format";
import { displayName, money } from "@/shared/lib/format";
import { STOP_NEAR_PCT } from "@/features/my/format";
import { kstDayNumber, tradeDay } from "@/shared/lib/time";

export interface HomeAction {
  key: string;
  /** alert: 지금 봐야 함(주황 점). info: 해 두면 좋은 것 */
  tone: "alert" | "info";
  kicker?: string;
  text: string;
  /** 누르면 갈 곳. capital이면 총 투자금 시트를 연다 */
  to: { href: string } | { sheet: "capital" } | null;
}

/** 오늘(KST)부터 미국 날짜까지 남은 날 */
export function daysUntil(date: string, now: Date) {
  return tradeDay(date).dayNumber - kstDayNumber(now);
}

/**
 * 홈의 "지금 볼 것" (급한 순): 손절가 → AI 매도 신호 → 보유 종목 실적 → 비중 초과 → 목표가 → 손절가 없음 → 설정 → 시장 → 의원 쏠림.
 * 날씨 판정과 내 종목 상태에서 규칙대로 만든다 (Claude를 쓰지 않는다). 상태만 말하고 선택은 사용자가 한다.
 * 손절 판단은 정규장 종가로 한다 (절대 규칙 6).
 */
export function buildActions({
  weather,
  my,
  aiSignals,
  earnings,
  congressFlows,
  now,
}: {
  weather: HomeWeather | null;
  /** 불러오는 중이거나 실패하면 undefined. 그때는 내 종목 줄만 빠진다 */
  my: MyResponse | undefined;
  /** 가장 최근 장의 AI 신호 */
  aiSignals: AiSignal[];
  earnings: HomeEarnings[];
  congressFlows: HomeCongressFlow[];
  now: Date;
}): HomeAction[] {
  const out: HomeAction[] = [];
  const holdings = my?.holdings ?? [];
  const stock = (symbol: string) => ({ href: `/stocks/${encodeURIComponent(symbol)}` });

  for (const h of holdings) {
    if (h.stopPrice == null || h.lastClose == null || h.stopDistancePct == null) continue;
    if (h.stopDistancePct <= 0) {
      out.push({
        key: `stop-${h.symbol}`,
        tone: "alert",
        kicker: `${displayName(h)}, 종가 ${money(h.lastClose, h.market)}`,
        text: "손절가 아래로 마감했어요",
        to: stock(h.symbol),
      });
    } else if (h.stopDistancePct < STOP_NEAR_PCT) {
      out.push({
        key: `stop-${h.symbol}`,
        tone: "alert",
        kicker: displayName(h),
        text: `손절가까지 ${h.stopDistancePct.toFixed(1)}% 남았어요`,
        to: stock(h.symbol),
      });
    }
  }

  for (const s of aiSignals.filter((x) => x.verdict === "sell")) {
    // 오늘 처음 걸린 매도 조건만 급한 알림. 몇 주째 이어진 것은 지난 일이라 조용히 (백엔드가 note에 "n거래일째"를 남긴다)
    const days = Number(/(\d+)거래일째/.exec(s.note ?? "")?.[1] ?? 1);
    out.push({
      key: `ai-sell-${s.symbol}`,
      tone: days > 1 ? "info" : "alert",
      kicker: `${displayName(s)}, 내 종목`,
      text: days > 1 ? `AI 매도 조건 아래 ${days}거래일째예요` : "오늘 AI 매도 조건에 걸렸어요",
      to: stock(s.symbol),
    });
  }

  for (const e of earnings.filter((x) => x.tracked === "holding")) {
    const d = daysUntil(e.date, now);
    if (d < 0 || d > 7) continue;
    out.push({ key: `earnings-${e.symbol}`, tone: "alert", kicker: displayName(e), text: `실적 발표 ${d === 0 ? "오늘" : `D-${d}`}, 크게 움직일 수 있어요`, to: stock(e.symbol) });
  }

  const exposure = my?.summary.exposurePct ?? null;
  const ceiling = weather?.exposureCeiling ?? null;
  if (exposure != null && ceiling != null && exposure > ceiling) {
    out.push({
      key: "exposure",
      tone: "alert",
      kicker: `미국 주식 비중 ${exposure.toFixed(0)}%, 상한 ${ceiling}%`,
      text: `권장 상한보다 ${(exposure - ceiling).toFixed(0)}%p 높아요`,
      to: { href: "/my" },
    });
  }

  for (const h of holdings) {
    if (h.targetPrice != null && h.lastClose != null && h.lastClose >= h.targetPrice) {
      out.push({ key: `target-${h.symbol}`, tone: "alert", kicker: displayName(h), text: "목표가에 닿았어요", to: stock(h.symbol) });
    }
  }

  const noStop = holdings.filter((h) => h.stopPrice == null);
  if (noStop.length) {
    out.push({
      key: "no-stop",
      tone: "info",
      kicker: noStop.length === 1 ? displayName(noStop[0]) : `보유 종목 ${noStop.length}개`,
      text: "손절가가 없어 위험을 계산할 수 없어요",
      to: noStop.length === 1 ? stock(noStop[0].symbol) : { href: "/my" },
    });
  }

  if (my && holdings.length === 0) {
    out.push({ key: "holdings", tone: "info", text: "보유 종목을 등록하면 손절가까지 거리를 매일 알려드려요", to: { href: "/search" } });
  }
  if (my && my.capital == null) {
    out.push({ key: "capital", tone: "info", text: "총 투자금을 넣으면 내 주식 비중을 상한과 비교해요", to: { sheet: "capital" } });
  }

  if (weather && weather.condition !== "clear") {
    const clear = clearSteps(weather.exposureScore, weather.exposureMissing);
    if (clear && clear.remaining > 0) {
      out.push({ key: "market", tone: "info", kicker: "미국 시장", text: `다시 맑아지려면 조건 ${clear.remaining}개가 남았어요`, to: { href: "/market#clear" } });
    }
  }

  // 의원 3명 이상이 30일 안에 한쪽으로 몰림 (신고가 늦어 참고용)
  for (const f of congressFlows) {
    const n = f.side === "buy" ? f.buyers : f.sellers;
    out.push({ key: `congress-${f.symbol}`, tone: "info", kicker: displayName(f), text: `의원 ${n}명이 ${f.side === "buy" ? "샀어요" : "팔았어요"}`, to: stock(f.symbol) });
  }

  return out;
}
