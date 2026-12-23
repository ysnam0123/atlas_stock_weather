# Atlas — 직장인용 주식 시장 날씨 비서 (미국 먼저, 최종 목표는 코스피까지)

Atlas는 미국장이 끝난 뒤 자동으로 시장·섹터·내 종목을 분석해, 출근길과 퇴근길에 한 화면으로 보여주는 **개인 리서치 비서**다. 매매는 하지 않는다. 주문은 사용자가 증권사 앱에서 직접 한다.

**분석은 AI가 하고, 사람은 참고만 한다** (2026-12-01 사용자 결정). 바쁜 직장인이 직접 차트를 보지 않아도 되게, 종목 분석과 타점(진입·손절·목표)은 스킬 스크립트와 AI 규칙이 내고 화면은 그 결과를 보여준다. 증권사 앱을 다시 만들지 않는다: 실시간 가격·차트 도구는 AI 분석을 읽는 데 필요한 만큼만 둔다.

**성격이 다른 AI 동물 여러 마리가 매일 모의로 사고판다** (2026-12-23 사용자 결정). 규칙은 스킬에 있는 것만 쓰고 성적을 보고 숫자를 고치지 않는다. 비용을 뺀 성적과 지수(나무늘보)를 늘 같이 보여주고, 사용자는 한 마리를 골라 참고해서 직접 산다. **사용자는 주식을 전혀 모른다.** 화면에는 쉬운 말만 쓰고, 규칙 숫자를 만지게 하지 않는다.

상세 설계는 `docs/`에 있다. 작업 전에 해당 문서를 먼저 읽는다.

| 문서 | 내용 |
| --- | --- |
| `docs/architecture.md` | 모노레포 구조, 백엔드 서비스, 스케줄, DB 스키마, API |
| `docs/skills.md` | 사용하는 스킬 목록, 호출 방법, 데이터 출처 |
| `docs/frontend.md` | 페이지, 화면 구성, 디자인 토큰, 상태 처리, **프론트 코드 규칙·공통 부품** |
| `docs/roadmap.md` | 개발 순서, 1일차 체크리스트, 미확정 사항 |
| `docs/crew.md` | AI 동물: 열한 마리의 규칙, 성적 계산, 화면 |
| `docs/ai-duel.md` | 예전 AI 대결 (2026-12-23 멈춤, 참고용) |

## 스택

- 프론트: Next.js (App Router), TypeScript, Tailwind CSS, React Query(서버 상태), Zustand(UI 상태만), Lightweight Charts
- 백엔드: NestJS, Prisma, PostgreSQL(docker)
- 분석 엔진: `vendor/`의 스킬 스크립트(Python) + Claude Code 헤드리스(`claude -p`)
- 패키지 관리: pnpm 워크스페이스, Python은 `uv`(③ 스킬용)

## 절대 규칙

1. **주문 기능을 만들지 않는다.** 브로커 연동 스킬(`trader-broker` 등)은 설치하지 않는다.
2. **결정론적인 계산은 스크립트, 판단과 요약만 Claude.** 점수·스크리닝·포지션 크기는 스크립트 결과를 그대로 쓴다.
3. **Claude 출력은 반드시 JSON 스키마로 강제**하고, 허용 툴은 `Read`, `Glob`, `WebSearch`로 제한한다.
4. **스킬 하나가 실패해도 전체가 멈추지 않는다.** 실패는 해당 카드만 "데이터 없음"으로 표시한다.
5. **화면의 모든 시각은 한국 시간(KST).** 원본 데이터의 뉴욕 시간은 저장 시 변환한다.
6. **판정·계산은 정규장 종가 기준.** 시장 날씨, AI 규칙 신호, 손절 판단은 종가로 한다. 실시간 가격은 안정적인 공식 출처가 있을 때만 보여준다(토스증권 Open API, 한국·미국). 실시간 값에는 출처와 시각을 붙이고, 출처가 끊기면 마지막 종가로 돌아간다. 화면에 어떤 기준인지 항상 명시한다 (2026-12-01 사용자 결정으로 "실시간 가격은 만들지 않는다"에서 바꿈).
7. **판정은 예측이 아니다.** "예보", "상승 확률" 같은 표현을 쓰지 않는다. 날씨는 "현재 상태"다. AI가 산 종목은 모의 매매임을 밝히고 산 이유와 파는 기준을 같이 보여준다. 선택은 사용자 몫이다 (2026-11-23 사용자 결정, 2026-12-23 AI 동물에 맞게 고침).
8. **API 키는 코드에 넣지 않는다.** 전부 `.env`로 받는다.
9. 스킬 원본 출력은 `skill_outputs`에 jsonb로 통째 저장하고, 화면용 값은 Adapter가 정규화 테이블로 뽑는다.

## 자주 쓰는 명령 (구현하면서 채운다)

```bash
pnpm install
docker compose up -d          # PostgreSQL
pnpm --filter backend prisma migrate dev
pnpm dev                          # API + 화면을 한 터미널에서 같이 (아래 두 줄을 합친 것)
pnpm --filter backend dev         # NestJS API
pnpm --filter backend worker      # 스케줄러 + 분석 워커 (켜 두면 밀린 실행을 자동 보충)
pnpm --filter backend job market_daily   # 시장 날씨 수집을 지금 한 번 실행
pnpm --filter backend job backfill_uptrend   # 과거 상승추세·섹터 이력 채우기 (이미 있는 날은 건너뜀)
pnpm --filter backend job symbols_weekly     # 종목 목록 + 한글명 갱신 (검색용)
pnpm --filter backend job symbols_kr         # 한국 종목 목록 (토스 전 종목, 코스피·코스닥 주식·ETF)
pnpm --filter backend job prices_daily       # 보유·관심 종목 일봉 갱신 (미국)
pnpm --filter backend job krx_daily          # KRX 전 종목 일봉 (처음엔 2년치 몇 분, 그 뒤 하루치) + 한국 보유·관심 수정 일봉
pnpm --filter backend job market_daily_kr    # 한국 시장 날씨 (kr_daily로 상승추세 비율·날씨 계산)
pnpm --filter backend job prices_daily_kr    # 한국 보유·관심 일봉 (KRX 수정 일봉 + KRX 자료 오기 전 그날 봉만 야후)
pnpm --filter backend job matrix             # 미국 전 종목 일봉 묶음 (AI 동물·섹터 지도의 바탕, 처음엔 5년치, 그 뒤 한 달치만 몇 분)
pnpm --filter backend job matrix_kr          # 한국 전 종목 일봉 묶음 (krx_daily 다음)
pnpm --filter backend job owl_daily          # 부엉이(Claude)가 미국 종목 고르기 (장 날짜마다 한 번)
pnpm --filter backend job owl_daily_kr       # 부엉이가 한국 종목 고르기
pnpm --filter backend job market_story       # 어젯밤 미국 시장에서 있었던 일 (업종 등락 + Claude가 이유 검색)
pnpm --filter backend job market_story_kr    # 한국 시장에서 있었던 일 (DART_API_KEY, 처음엔 업종 코드 받느라 몇 분)
pnpm --filter backend job earnings_calendar  # 실적 발표 일정 (FMP)
pnpm --filter backend job stock_intel        # 내 종목 뉴스·공시·분기 실적·의원 거래 (SEC_USER_AGENT 필요)
pnpm --filter backend job stock_intel_kr     # 한국 종목 DART 공시·분기 실적·임원·주요주주 보고 (DART_API_KEY 필요)
# 토스 연결 점검 (키 값은 찍지 않음): .env의 TOSS_*와 certifi SSL_CERT_FILE을 넣고 python3 vendor/day-trader-skill-kr/krcommon/doctor.py
pnpm --filter backend test        # Adapter·스케줄 단위 테스트 (fixture: backend/test/fixtures/skills)
pnpm --filter frontend dev         # Next.js
```

## 디자인 원칙

프론트 코드는 `docs/frontend.md` "코드 규칙"을 따른다. 사용자는 코드를 직접 보지 않으니 Claude가 공통 훅·컴포넌트·규칙을 정해 가며 맞추고, 공통으로 묶을 때가 되면(같은 모양이 두 번째로 나오거나 다른 기능 파일을 가져다 쓸 때) 작업 보고 끝에 "리팩토링 필요"로 먼저 알린다. 목록은 `TODO.md`.

`docs/frontend.md`의 디자인 토큰과 규칙을 따른다. 프로젝트 스킬로 `.claude/skills/apple-design`(emilkowalski/skills)을 둔다. 목업: https://claude.ai/artifact/RDQjHgzf9QEJGqPe3svWFj

피해야 할 것(생성된 디자인처럼 보이는 패턴): 헤드라인의 한 단어만 색칠, 모든 걸 똑같은 둥근 카드에 담기, "A · B · C" 식 가운뎃점 메타 줄, 대문자 라벨, 장식용 그라데이션, 실제 브랜드 로고, 특정 앱(아이폰 날씨 앱 등) 화면 구성 그대로 따라 하기.

## 진행 모드

지금은 **빌드 모드**다(2026-11-22부터, 화면이 어느 정도 모양을 갖출 때까지). 사용자가 "학습 모드로"라고 하면 아래 학습 모드로 돌아간다.

### 빌드 모드

- Claude가 Phase 단위로 직접 코드를 쓰고, 명령을 실행하고, 동작을 확인한다.
- Phase가 끝나면 바뀐 것과 확인 방법만 짧게 보고한다.
- 확인받는 것: API 키 입력, git 커밋·push, 설계 문서에서 벗어나는 결정.

### 학습 모드

이 프로젝트의 목적은 사용자가 직접 배우는 것이다. 아래 방식으로 진행한다.

- 한 번에 한 단계만 진행한다.
- 단계를 시작하기 전에 무엇을, 왜 하는지 개념부터 설명한다.
- 명령어는 사용자가 직접 터미널에서 실행하게 제안만 하고, 결과를 보고 다음으로 간다.
- 파일을 만들거나 고치면 핵심 부분이 무슨 역할인지 설명한다.
- 단계가 끝나면 바뀐 것과 배운 개념을 3줄로 정리한다.

## 답변 머리말

- 학습 모드 답변(개념 설명, 직접 해보기 안내)은 제목 앞에 `[학습]`을 붙인다.
- 코드 작업 답변(파일 수정, 명령 실행 결과 보고)은 제목 앞에 `[code]`를 붙인다.

## TODO.md

- "나중에 하자", "더 생각해보자", 결정을 미룬 내용은 루트 `TODO.md`에 영역별(기획·프론트·백엔드·인프라)로 정리한다.
- 항목에는 날짜를 적고, 끝나면 `[x]`로 바꾼다.
- `docs/roadmap.md`의 "미확정 사항"과 겹치는 건 중복해서 적지 않는다.
