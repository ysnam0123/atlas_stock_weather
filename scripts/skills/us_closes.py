"""미국 보통주 전체의 1년 일봉 종가를 trader-scanner의 야후 spark 요청으로 받는다.

AI 계좌 후보 고르기 1단계용이다 (backend/src/ai/universe.ts). spark는 종가만 주므로
시가·고가·저가·거래량이 필요한 판정(VCP, 모멘텀 버스트)은 여기서 추린 종목만 2년 일봉을 따로 받아서 한다.
스캐너 코드(요청·재시도·완성된 봉만 고르기)는 그대로 쓰고 기간만 1년으로 바꾼다.

    python us_closes.py --universe <universe.txt> --out <closes.json> [--min-price 5] [--min-volume 100000]

universe.txt: 한 줄에 "SYMBOL|이름" (ai_daily가 symbols 테이블에서 쓴다)
summary.json: 받은 종목 수 요약 (skill_outputs에 남는 것)
closes.json: {"as_of": "YYYY-MM-DD", "symbols": {"AAPL": {"dates": [...], "closes": [...], "price": 1.0, "volume": 1}}}
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "vendor", "day-trader-skill", "trader-scanner"))

import scan  # noqa: E402


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--universe", required=True)
    p.add_argument("--out", required=True)
    # 모멘텀 버스트 스킬의 기본 유동성 기준 (--min-price 5, --min-volume 100000)
    p.add_argument("--min-price", type=float, default=5.0)
    p.add_argument("--min-volume", type=int, default=100_000)
    p.add_argument("--pause", type=float, default=0.0)
    a = p.parse_args()

    symbols = [s for s in (scan.symbols_from_file(a.universe) or []) if s]
    if not symbols:
        print("ERROR: 종목 목록이 비어 있어요", file=sys.stderr)
        sys.exit(1)
    data, failed = scan.fetch_spark(symbols, "1y", "1d", a.pause)
    now = datetime.now(timezone.utc)
    out: dict[str, dict] = {}
    dates: dict[str, int] = {}
    for sym, series in data.items():
        bars = scan.daily_closes(series, now)
        meta = series.get("meta") or {}
        price = meta.get("regularMarketPrice") or (bars[-1][1] if bars else None)
        volume = meta.get("regularMarketVolume")
        if not bars or price is None or price < a.min_price or volume is None or volume < a.min_volume:
            continue
        last = bars[-1][0].isoformat()
        dates[last] = dates.get(last, 0) + 1
        out[sym] = {
            "dates": [d.isoformat() for d, _ in bars],
            "closes": [round(c, 4) for _, c in bars],
            "price": price,
            "volume": volume,
        }
    as_of = max(dates, key=lambda d: (dates[d], d)) if dates else None
    summary = {"as_of": as_of, "requested": len(symbols), "kept": len(out), "failed": len(failed)}
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump({**summary, "symbols": out}, f)
    # 실행기가 skill_outputs에 남기는 파일은 요약만 (종가 파일은 수 MB라 같은 폴더에 따로 둔다)
    with open(os.path.join(os.path.dirname(os.path.abspath(a.out)), "summary.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f)
    print(json.dumps(summary))


if __name__ == "__main__":
    main()
