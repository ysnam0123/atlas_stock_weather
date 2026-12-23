"""한국 회사들의 한 해 사업보고서에서 지배주주 자본(당기·전기)과 순이익만 뽑는다 (DART 전체 재무제표).

day-trader-skill-kr의 krcommon.financials.statements·year_row를 그대로 쓴다. 회사당 요청 1~2번, 받은 것은
trader-kr/cache/dart/fs/ 캐시를 쓴다. 순위(저PBR+고ROE)는 backend/src/crew/value.job.ts가 매긴다.

    python value_facts.py --symbols <symbols.txt> --year 2025 --out <facts.json>

facts.json: {"facts": {"005930": {"equity": ..., "equity_prev": ..., "ni": ..., "filed": "2026-03-10"}}, "missing": [...]}
키: DART_API_KEY (.env). 키 값은 찍지 않는다.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "vendor", "day-trader-skill-kr"))

from krcommon import dart, financials  # noqa: E402

PAUSE = 0.08


# 이만큼 잇달아 실패하면 DART가 막은 것으로 보고 멈춘다 (2026-12-23: 동시에 여러 갈래로 부르다 연결이 막혔다).
# 받은 회사는 캐시에 남아 다음 실행이 이어 받는다
MAX_FAILS = 5


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--symbols", required=True)
    p.add_argument("--year", type=int, required=True)
    p.add_argument("--out", required=True)
    a = p.parse_args()

    key = dart.api_key()
    if not key:
        print("ERROR: DART_API_KEY가 없어요 (.env)", file=sys.stderr)
        sys.exit(1)
    with open(a.symbols, encoding="utf-8") as f:
        symbols = [s.strip() for s in f if s.strip()]

    corp = financials.corp_codes(key)
    facts: dict[str, dict] = {}
    missing: list[str] = []
    fails = 0
    for sym in symbols:
        info = corp.get(sym)
        if not info:
            missing.append(sym)
            continue
        try:
            doc = financials.statements(info["corp_code"], a.year, key)
        except Exception as err:  # noqa: BLE001  한 회사 실패는 건너뛴다
            print("WARN %s: %s" % (sym, str(err)[:120]), file=sys.stderr)
            missing.append(sym)
            fails += 1
            if fails >= MAX_FAILS:
                print("ERROR: DART가 잇달아 응답하지 않아 멈췄어요. 다음 실행이 이어 받아요", file=sys.stderr)
                sys.exit(2)
            continue
        fails = 0
        time.sleep(PAUSE)
        if not doc:
            missing.append(sym)
            continue
        now = financials.year_row(doc)
        prev = financials.year_row(doc, "frmtrm_amount")
        filed = str(doc.get("rcept_no") or "")[:8]
        facts[sym] = {
            "equity": now["equity_parent"],
            "equity_prev": prev["equity_parent"],
            "ni": now["ni_parent"],
            "filed": "%s-%s-%s" % (filed[:4], filed[4:6], filed[6:8]) if len(filed) == 8 else None,
        }

    with open(a.out, "w", encoding="utf-8") as f:
        json.dump({"facts": facts, "missing": missing}, f, ensure_ascii=False)
    print(json.dumps({"facts": len(facts), "missing": len(missing)}))


if __name__ == "__main__":
    main()
