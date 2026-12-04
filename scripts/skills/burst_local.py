"""stockbee-momentum-burst-screener를 FMP 대신 Atlas의 일봉으로 돌린다.

스킬의 판정(트리거, 거래량, 바닥 모양, 종가 위치, 손절까지 거리, 실패 필터, 시장 관문 점수)은
analyze_symbol을 그대로 부른다. 바꾸는 것은 두 가지뿐이다.
- 데이터: FMP 대신 bars.json (오래된 순 일봉).
- 날짜 확인: 스킬은 뉴욕 거래일 달력으로 "최신 봉인가"를 본다. 한국 종목은 날짜가 뉴욕 달력과 다르므로
  bars.json의 기준일(as_of)과 같은 날 봉이면 최신, 아니면 지난 봉으로 본다.

    python burst_local.py --bars <bars.json> --output-dir <dir> --market us|kr --market-gate allowed|neutral|restrictive

bars.json: {"as_of": "YYYY-MM-DD", "bars": {"SYM": [{"date", "open", "high", "low", "close", "volume"}, ...]}}
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import date

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(
    0, os.path.join(ROOT, "vendor", "claude-trading-skills", "skills", "stockbee-momentum-burst-screener", "scripts")
)

import screen_momentum_burst as mb  # noqa: E402

# 한국: 달러 기준인 $0.90 상승(dollar breakout)은 쓰지 않는다. 가격 하한은 trader-kr-scanner의 1,000원,
# 거래량 하한은 주 수 대신 후보 단계의 거래대금(KR_UNIVERSE)으로 이미 걸렀다
KR_OVERRIDES = ["--min-price", "1000", "--min-volume", "0", "--dollar-threshold", "1e18"]


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--bars", required=True)
    p.add_argument("--output-dir", required=True)
    p.add_argument("--market", choices=["us", "kr"], default="us")
    p.add_argument("--market-gate", choices=["allowed", "neutral", "restrictive"], default="neutral")
    a = p.parse_args()

    with open(a.bars, encoding="utf-8") as f:
        doc = json.load(f)
    as_of = date.fromisoformat(doc["as_of"])
    raw = doc["bars"]

    # 스킬의 기본값(트리거 4%, $0.90, 손절까지 10% 등)을 그대로 쓰려고 스킬의 인자 해석기를 거친다
    sys.argv = ["screen_momentum_burst.py", "--market-gate", a.market_gate, *(KR_OVERRIDES if a.market == "kr" else [])]
    args = mb.parse_arguments()
    args._expected_session = as_of
    mb._bar_age = lambda day, expected: 0 if day == expected else 1  # noqa: SLF001 - 날짜 확인만 바꾼다

    results = []
    for symbol, rows in raw.items():
        bars = mb.normalize_bars(rows, limit=args.history_days)
        results.append(mb.analyze_symbol(symbol, bars, args))
    results = mb.sort_results(results)

    os.makedirs(a.output_dir, exist_ok=True)
    out = os.path.join(a.output_dir, f"momentum_burst_{as_of.isoformat()}.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"as_of": as_of.isoformat(), "market": a.market, "market_gate": a.market_gate, "results": results}, f)
    actionable = sum(1 for r in results if r.get("rating") in ("A", "A-"))
    print(json.dumps({"as_of": as_of.isoformat(), "symbols": len(results), "rated_a": actionable}))


if __name__ == "__main__":
    main()
