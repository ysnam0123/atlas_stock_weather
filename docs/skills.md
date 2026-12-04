# 스킬

Atlas는 세 저장소의 스킬만 쓴다. TradingView MCP(tradesdontlie, LewisWJackson)는 쓰지 않는다. 데스크톱 앱 의존, 약관 리스크, 유료 구독 문제로 제외했다.

| 저장소 | 라이선스 | 성격 |
| --- | --- | --- |
| [tradermonty/claude-trading-skills](https://github.com/tradermonty/claude-trading-skills) | MIT | 74개 분석 스킬. `skills-index.yaml`이 공식 목록. `workflows/*.yaml`에 시장 판정 → 스윙 후보 → 복기 순서가 정의돼 있다 |
| [Jakeschincariol/day-trader-skill](https://github.com/Jakeschincariol/day-trader-skill) | MIT | 11개 단타 스킬. 표준 라이브러리 Python, 키 불필요. 정기 실행용(뉴스·실적·의원 공시)만 가져온다 |
| [sinkytiger/day-trader-skill-kr](https://github.com/sinkytiger/day-trader-skill-kr) | MIT | ④의 국내 이식판(⑤). 17개 스킬, 표준 라이브러리 Python. KRX 일별매매정보·DART를 쓴다. 정기 실행용(공시·실적·임원 보고·대가 점검표)만 가져온다 |

세 저장소 모두 출력이 "매수·매도 신호가 아니다"라고 명시한다. Atlas도 이 원칙을 지킨다.

## 기능 블록과 스킬

개발은 블록 순서대로 한다. 블록 1만 끝나도 쓸 수 있는 앱이다.

| 블록 | 질문 | 스킬 (출처) | 데이터 |
| --- | --- | --- | --- |
| 1. 시장 날씨 | 사도 되는 시장인가, 어느 섹터가 강한가 | market-breadth-analyzer ③, uptrend-analyzer ③, exposure-coach ③, sector-analyst ③ | 공개 CSV, 키 불필요 |
| 1. 시장 날씨 (추가) | 이번 주 일정, 시장 뉴스 | economic-calendar-fetcher ③, market-news-analyst ③ (Claude), theme-detector ③ | FMP, 웹검색, FINVIZ 공개 |
| 2. 종목 찾기 | 조건 맞는 종목은 | vcp-screener ③, canslim-screener ③, value-dividend-screener ③ | FMP |
| 3. 종목 이해 | 실적·뉴스·차트·의원 공시는 | trader-news ④, trader-analyst ④, trader-pelosi ④, earnings-calendar ③, technical-analyst ③ (스크립트 모드), us-stock-analysis ③ (Claude) | Yahoo, SEC, FMP, congress-legislators(의원 정보) |
| 4. 계획 | 얼마에 사고 어디서 손절하나 | breakout-trade-planner ③, position-sizer ③, pre-trade-discipline-gate ③ | 계산 전용 |
| 5. 기록·복기 (2차) | 내 판단이 맞았나 | trader-memory-core ③, signal-postmortem ③, weekly-performance-digest ③ | 계산 전용 |

## 화면 숫자의 출처

| 화면 표시 | 출처 | 설명 |
| --- | --- | --- |
| 시장 점수 (0~100) | market-breadth-analyzer | 6개 항목 가중 합산: 참여도 수준·추세 25%, 단기·장기 평균선 비교 20%, 사이클 위치 20%, 하락 신호 15%, 과거 대비 위치 10%, S&P 500과의 괴리 10% |
| 상승추세 비율 | uptrend-analyzer | 약 2,800개 미국 종목 중 상승 추세 비율 |
| 권장 주식 비중 | exposure-coach | 여러 스킬 결과를 종합한 주식 노출 상한 |
| 날씨 (맑음·흐림·비) | exposure-coach | 신규 진입 허용 / 제한 / 현금 우선 |
| 섹터 순위 | sector-analyst | 11개 섹터 상승추세 비율 순위. 어제 대비 변화는 DB 이력으로 계산 |

## 호출 예시

```bash
# ③ 시장 점수 (키 불필요)
uv run python vendor/claude-trading-skills/skills/market-breadth-analyzer/scripts/market_breadth_analyzer.py \
  --detail-url "https://tradermonty.github.io/market-breadth-analysis/market_breadth_data.csv" \
  --summary-url "https://tradermonty.github.io/market-breadth-analysis/market_breadth_summary.csv" \
  --output-dir reports/<run-id>
# → market_breadth_YYYY-MM-DD_HHMMSS.json / .md

# ④ 뉴스 (상태 파일을 쓰지 않고, 중복 제거는 DB에서)
python3 vendor/day-trader-skill/trader-news/news.py --tickers NVDA MSFT --hours 48 --all --dry-run --json

# ④ 분기 실적 (SEC XBRL)
python3 vendor/day-trader-skill/trader-analyst/facts.py NVDA MSFT --quarters 6 --json
```

스크립트별 정확한 인자는 각 `SKILL.md`를 따른다. 저장소가 자주 바뀌므로(③은 매일 갱신) 서브모듈을 커밋 고정하고, 올릴 때 Adapter 테스트를 먼저 돌린다.

## 손절가 제안 (보유 종목)

breakout-trade-planner는 새로 살 종목용이다. 이미 보유한 종목은 평단가 기준으로 세 가지를 나란히 보여주고 사용자가 고른다.

| 방식 | 계산 | 출처 |
| --- | --- | --- |
| 비율형 | 평단가 × (1 − 8%) | 직접 계산 (오닐 CANSLIM의 7~8% 손절 원칙) |
| 변동성형 | 평단가 − ATR × 2 | 백엔드 계산: 최근 14일 실제 변동폭 평균 (position-sizer ATR 모드의 기본 배수 2.0을 따름) |
| 차트형 | 가장 가까운 지지선 바로 아래 | 백엔드 계산: 최근 60일 스윙 저점(앞뒤 2일보다 낮은 저점) 중 현재가 아래 가장 높은 것 × 0.99 |

2026-11-23: ATR·지지선은 스킬 대신 `backend/src/holdings/stop-options.ts`에서 결정론적으로 계산한다(일봉만 있으면 되고 FMP가 필요 없음). 깊게 분석(Phase 6)에서 technical-analyst 결과와 비교한다.

각 방식 옆에 "이 손절가면 최대 손실 $X (투자금의 Y%)"를 표시한다. 입력은 수량과 평단가만 받고 평가금은 계산한다. 손절가 도달 판단은 일봉 저가 ≤ 손절가.

## 한국 시장 (⑤ day-trader-skill-kr, 2026-12-01)

Phase 9에서 쓴다. 키는 `.env`의 `DART_API_KEY`, `KRX_API_KEY`이고, 스크립트가 같은 이름의 환경변수를 바로 읽는다(`skill-runner`가 `process.env`를 넘긴다).

| 미국 (④) | 한국 (⑤) | 데이터 |
| --- | --- | --- |
| trader-news (SEC 8-K) | trader-kr-news (DART 새 공시, 잠정실적·유상증자·거래정지에 ! 표시) | DART |
| trader-analyst (분기 실적) | trader-kr-earnings (분기 매출·영업이익·순이익·EPS, 전년 같은 분기 대비) | DART |
| trader-pelosi (의원 거래) | trader-kr-insider (임원·주요주주 소유상황·거래계획 보고) | DART |
| us-stock-analysis (깊게 분석) | trader-kr-masters (그레이엄·버핏·린치 기준, 역DCF) | DART + KRX |
| 야후 일봉 (`price_bars`) | 백엔드 `krx_daily` (KRX 공식 일봉, `krcommon/krxdata.py`와 같은 호출을 TS로) → `kr_daily` → 수정 일봉 `price_bars` | KRX |
| uptrend-analyzer (상승추세 비율) | 백엔드 `market_daily_kr` (`backend/src/jobs/kr-breadth.ts`, 같은 Finviz 조건을 KRX 전 종목에) | KRX |
| trader-scanner (일봉 셋업) | trader-kr-scanner `daily --universe --source krx` (KRX 전 종목 60거래일, 토스로 보통주·거래 가능만) | KRX + 토스 |
| (없음) | 실시간 현재가 (`krcommon/toss.py`) | 토스 |

- **일봉은 KRX만 쓴다.** 토스증권 일봉 종가는 20:00 NXT 애프터마켓 가격이라 정규장 종가와 다르다(절대 규칙 6).
- **토스증권 Open API** (`TOSS_CLIENT_ID`, `TOSS_CLIENT_SECRET`, 2026-12-01 발급): 실시간 현재가(화면 참고용), 스캔 후보(거래대금 순위)와 보통주·거래정지·투자경고 필터, 장 운영 정보. 조회(GET)만 부르고 주문·정정·취소 API는 부르지 않는다. 허용 IP에 이 컴퓨터의 공인 IP를 등록해야 하고(바뀌면 403), 클라이언트당 토큰이 하나만 유효하다. 자료는 본인 매매 목적 전용이라 캐시를 커밋하거나 남에게 보여주지 않는다
- KRX 일별매매정보는 `basDd` 하루 호출에 코스피·코스닥 전 종목이 온다. 한국 시장 날씨(시장 폭, 상승추세 비율)는 이걸로 백엔드에서 직접 계산한다(pykrx 불필요). 자료는 다음 날 08:00 KST에 올라온다. 키당 하루 10,000건
- 스크립트가 작업 폴더(레포 루트)의 `trader-kr/`에 캐시를 쓴다(.gitignore). `--all --dry-run`으로 상태 파일은 쓰지 않고, 중복 제거는 DB 접수번호(`dart:<rcept_no>`)로 한다
- 저장 (A4): 공시는 `news_items` kind `dart`(제목이 한국어라 번역 안 함, 스킬의 ! 표시는 중요), 임원·주요주주 보고는 kind `insider`(장내 매매·거래계획이면 중요), 분기 실적은 `earnings_facts`(원)
- KRX 키는 유가증권·코스닥 "일별매매정보"와 "종목기본정보"를 각각 이용신청해야 한다(승인 약 1일). 2026-12-02 승인, 키 승인과 서비스 승인은 따로라 코스닥이 코스피보다 조금 늦게 열렸다
- KRX 가격은 수정 전 값이다. `CMPPREVDD_PRC`(대비)는 분할·병합·감자·권리락이 조정된 "기준가" 대비라, 기준가 ≠ 전날 종가인 날의 비율을 그 전 봉에 곱해 수정 일봉을 만든다 (`adjustKrBars`). 2024-11~2026-12에 712종목 1,217번 (대부분 2026년 동전주 병합 1:5·1:10, 상장주식수 변화로 확인)
- KRX 주식 일별매매정보에는 ETF가 없다. 한국 ETF(KODEX 200 등)는 야후 `.KS`/`.KQ` 그대로
- 한국 날씨 상승추세 조건은 미국(Monty/Finviz)과 같다: 종가 > 20일선, 종가 > 200일선, 50일선 > 200일선, 52주 저가보다 30% 위, 4주 전보다 위. 기본 조건(분모)은 보통주(우선주·스팩 제외), 종가 1,000원, 시가총액 500억 원, 20일 평균 거래대금 10억 원 이상. 날씨: 1년 가운데값 이상이고 10일 평균이 오르면 맑음, 1년 하위 25% 안이고 10일 평균이 오르지 않으면 비, 그 사이 흐림 (2026-12-02, 판정 스킬이 없어서 직접 정함)
- 참고만 한 것: [jjlabsio/korea-stock-mcp](https://github.com/jjlabsio/korea-stock-mcp)(MCP 서버라 헤드리스 Claude 허용 툴 규칙과 맞지 않음, API 호출 참고용), [NomaDamas/k-skill](https://github.com/NomaDamas/k-skill) `korean-stock-search`(제3자 프록시 경유, 일괄 수집·DB 구축 금지 조건이 매일 저장과 충돌)

## 제외한 스킬 (요약)

- ③: 옵션·선물·크립토·공매도·페어 트레이딩, COT 기반 스킬, Stockbee 단기 이벤트 스킬, 별도 엔진(manifoldbt, MT5), Alpaca 계좌 필수(portfolio-manager), 미국 세무, 스킬 개발 도구
- ④: trader-entry, trader-timemachine, trader-risk, trader-budget, trader-broker (장중 단타·주문용)
- ⑤: **trader-kr-broker(한국투자증권 모의투자 주문, 절대 규칙 1)**, trader-kr-entry·exit·timemachine·budget·risk·alerts·today(5분봉 장중 단타용), trader-kr-journal(토스 계좌 읽기), trader-kr-notes(텔레그램 전송)
- ⑤ 2차 이후 후보: trader-kr-invest·lab(백테스트), trader-kr-masters의 논지 추적
- 2차 이후 후보: market-top-detector, ftd-detector, macro-regime-detector, institutional-flow-tracker, trader-scanner(일봉 스캔만), trader-alerts, 배당 스킬, backtest-expert, skill-idea-miner

## 데이터 주의

- FMP 무료 등급 하루 250회. 무료 플랜에서 확인한 것 (2026-11-23):
  - 되는 것: `/stable/quote`, `/stable/historical-price-eod/full`, `/stable/earnings-calendar`(일부 종목만), `/stable/earnings?symbol=`(대형주 일부만)
  - 막힌 것: `/stable/economic-calendar`(402, 유료), 옛 주소 `/api/v3/*`(403, 2025-08 이후 가입자), 일부 종목의 종목별 실적(유료)
  - 스킬 클라이언트는 새 주소 → 옛 주소 → 야후 순으로 시도해서, 막혀도 대부분 야후로 받는다
- 하루 FMP 요청 예산 (실행 한 번): market-top-detector 약 33, ftd-detector 약 4, macro-regime-detector 몇 회(대부분 야후), 실적 일정 1 + 추적 종목 수. 하루 두 번 돌아도 250회 안
- market-top-detector는 `pandas-market-calendars`가 필요해 `uv run --extra market-calendar`로 실행한다 (`config/skills-registry.yaml` runtimes.uv.extras)
- Yahoo Finance는 공식 API가 아니다. 실패 시 해당 종목만 건너뛴다.
- SEC EDGAR는 `SEC_USER_AGENT` 필수, 초당 요청 제한이 있어 간격을 둔다.
- 공포지수(VIX)는 MVP 제외. 넣는다면 Yahoo로 별도 수집해야 한다.

## VCP 스크리너 우회 (2026-11-24)

vcp-screener는 FMP 무료 플랜에서 여러 종목 시세 요청(batch quote, 402)과 옛 API(403)가 막혀 그대로는 돌지 않는다.
`scripts/skills/vcp_local.py`가 스킬의 FMP 클라이언트만 바꿔 끼워 Atlas `price_bars`(야후 2년 일봉)를 넣는다. 판정 로직은 스킬 그대로이고 네트워크 요청은 없다.

- 범위: ai_daily 추세 후보 최대 150개(시장 전체 종가로 고름, `docs/ai-duel.md`) + 관심 종목
- 없는 값: 시가총액·섹터 (보고서용이라 점수에는 영향 없음)
- 스킬을 업데이트하면 `vcp.adapter.spec.ts`와 실제 실행으로 다시 확인한다 (클라이언트 메서드 이름이 바뀌면 깨진다)

## AI 계좌용 스킬 (2026-12-04)

AI 규칙은 아래 스킬 기준을 그대로 쓴다 (`docs/ai-duel.md`).

| 스킬 | 실행 | 하는 일 |
| --- | --- | --- |
| `us-closes` | `scripts/skills/us_closes.py` (python3) | trader-scanner의 야후 spark 요청으로 미국 보통주 전체 1년 종가 → `closes.json`(작업 파일), `summary.json`(skill_outputs에 남김). 키 불필요 |
| `momentum-burst` | `scripts/skills/burst_local.py` (uv) | stockbee-momentum-burst-screener의 판정 함수에 Atlas 일봉(`bars.json`)을 넣는다. 네트워크 요청 없음. 한국은 날짜 확인을 KRX 장 날짜로 바꾸고 최소 가격 1,000원, 최소 거래량 0, $0.90 트리거 끔 |
| `vcp-screener` | `scripts/skills/vcp_local.py` | 위 "VCP 스크리너 우회" |
| breakout-trade-planner | 스크립트 실행 없이 기준만 옮김 (`backend/src/ai/strategy-v2.ts` `PLANNER`) | 피벗 +0.1% 진입, +2% 최고가, 마지막 수축 저점 −1% 손절, 위험 8% 한도, 등급별 위험 배수 |
| position-sizer | 기준만 옮김 (`strategy.ts` `CHALLENGER`) | 위험 1%, 종목당 10%, 열린 위험 8% |

trader-scanner·trader-kr-scanner 일봉 셋업 스캔은 AI 계좌에서 더 쓰지 않는다 (레지스트리에는 남겨 둠).

## 시장에서 있었던 일 (2026-12-04)

| 출처 | 실행 | 하는 일 |
| --- | --- | --- |
| 나스닥 스크리너 `api.nasdaq.com/api/screener/stocks` | `market_story`에서 직접 요청 (키 불필요, 한 번에 전 종목) | 미국 종목의 sector·industry·시가총액·하루 등락. 업종은 `symbols.sector`·`industry`에도 저장 |
| `kr-sectors` | `scripts/skills/kr_sectors.py` (python3, DART_API_KEY) | day-trader-skill-kr `krcommon.financials`의 회사 고유번호·기업개황으로 한국 종목 업종 코드(KSIC). 캐시(`trader-kr/cache/dart`)를 같이 써서 처음만 몇 분, 그 뒤로는 새 종목만 |

한국 업종 이름은 KSIC 중분류(코드 앞 2자리)를 줄인 표다 (`backend/src/story/kr-sectors.ts`). 삼성전자(264 통신장비)와 SK하이닉스(2612 반도체)가 같은 "반도체·전자부품"으로 묶인다.
