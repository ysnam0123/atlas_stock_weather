"""한국 종목의 업종 코드 (DART 기업개황 induty_code, 한국표준산업분류 KSIC).

day-trader-skill-kr의 krcommon.financials(회사 고유번호 corpCode.xml, 기업개황 company.json)를 그대로 쓴다.
기업개황은 한 번 받으면 trader-kr/cache/dart/company/ 캐시를 쓰므로 처음만 몇 분 걸리고 그 뒤로는 새 종목만 부른다.
업종 이름 묶음은 backend/src/story/kr-sectors.ts에서 붙인다 (코드 앞 2자리 = KSIC 중분류).

    python kr_sectors.py --symbols <symbols.txt> --out <sectors.json>

symbols.txt: 한 줄에 6자리 종목코드
sectors.json: {"codes": {"005930": "264", ...}, "missing": [...], "fetched": n}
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

# OpenDART 한도(분당 1,000회)보다 넉넉히
PAUSE = 0.08


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--symbols", required=True)
    p.add_argument("--out", required=True)
    a = p.parse_args()

    key = dart.api_key()
    if not key:
        print("ERROR: DART_API_KEY가 없어요 (.env)", file=sys.stderr)
        sys.exit(1)
    with open(a.symbols, encoding="utf-8") as f:
        symbols = [s.strip() for s in f if s.strip()]

    corp = financials.corp_codes(key)
    codes: dict[str, str] = {}
    missing: list[str] = []
    fetched = 0
    for sym in symbols:
        info = corp.get(sym)
        if not info:
            missing.append(sym)
            continue
        cached = os.path.exists(os.path.join(financials.CACHE, "company", "%s.json" % info["corp_code"]))
        try:
            co = financials.company(info["corp_code"], key)
        except Exception as err:  # 한 종목 실패는 건너뛴다
            print("WARN %s: %s" % (sym, str(err)[:120]), file=sys.stderr)
            missing.append(sym)
            continue
        if not cached:
            fetched += 1
            time.sleep(PAUSE)
        if co.get("induty_code"):
            codes[sym] = co["induty_code"]
        else:
            missing.append(sym)

    out = {"codes": codes, "missing": missing, "fetched": fetched}
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)
    print(json.dumps({"codes": len(codes), "missing": len(missing), "fetched": fetched}))


if __name__ == "__main__":
    main()
