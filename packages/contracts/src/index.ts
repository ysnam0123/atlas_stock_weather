export type MarketCondition = 'clear' | 'cloudy' | 'rain';

/** 종목이 상장된 시장. 가격 단위도 이걸로 정한다 (us 달러, kr 원) */
export type Market = 'us' | 'kr';

export type RunStatus = 'running' | 'success' | 'partial' | 'failed';

/** 날짜만 있는 값은 'YYYY-MM-DD'(뉴욕 장 날짜), 시각은 ISO 문자열(UTC). 화면에서 KST로 바꾼다 */
export interface HomeWeather {
  tradeDate: string;
  /** 스킬이 실패한 값은 null. 화면은 그 자리만 "데이터 없음" */
  condition: MarketCondition | null;
  exposureCeiling: number | null;
  recommendation: string | null;
  summaryKo: string | null;
  score: number | null;
  scoreZone: string | null;
  /** 점수가 있는 직전 거래일. 시장 점수는 과거를 메울 수 없어 처음엔 없다 */
  prevScore: { tradeDate: string; score: number } | null;
  uptrendRatio: number | null;
  prevUptrendRatio: number | null;
  /** 상승추세 비율의 과거 대비 위치 (0~100, 2023-08 이후) */
  uptrendPercentile: number | null;
  uptrendMedian: number | null;
  /** exposure-coach 판정 점수. 30 미만 비, 50 미만 흐림, 그 이상 맑음 */
  exposureScore: number | null;
  exposureConfidence: string | null;
  /** 판정에 빠진 입력. regime·top_risk는 FMP 키가 있어야 채울 수 있다 */
  exposureMissing: string[];
  /** 시장 점수를 이루는 6개 항목 (0~100, 높을수록 건강) */
  breadthComponents: { key: string; score: number }[] | null;
  /** Claude 해설 (Phase 4). 아직 없거나 실패했으면 null */
  commentary: { headline: string; summary: string[]; why: string[] } | null;
  /** FMP 키로 붙는 판정 입력. 스킬이 실패했거나 키가 없으면 null */
  topRiskScore: number | null;
  topRiskZone: string | null;
  regime: string | null;
  ftdState: string | null;
  /** 한국만: KRX 전 종목에서 직접 센 시장 폭과 상승추세 비율의 방향 (미국은 null) */
  advancers: number | null;
  decliners: number | null;
  /** 상승추세 비율의 분모 (기본 조건을 통과한 종목 수) */
  universe: number | null;
  /** 상승추세 비율 10일 평균의 하루 변화. 양수면 오르는 중 */
  uptrendSlope: number | null;
  analyzedAt: string;
}

export interface HomeEarnings {
  symbol: string;
  nameEn: string;
  nameKo: string | null;
  /** 미국 날짜 YYYY-MM-DD (발표 시각은 무료 데이터에 없다) */
  date: string;
  tracked: 'holding' | 'watch' | 'ai';
}

export interface HomeSector {
  sector: string;
  rank: number;
  uptrendRatio: number;
  prevRank: number | null;
  prevUptrendRatio: number | null;
  trend: string | null;
}

export interface HomeHistoryPoint {
  date: string;
  uptrendRatio: number | null;
  score: number | null;
}

export interface HomeSectorHistory {
  dates: string[];
  /** 마지막 날 순위 순. ranks·ratios는 dates와 같은 길이, 빠진 날은 null */
  sectors: { sector: string; ranks: (number | null)[]; ratios: (number | null)[] }[];
}

export interface HomeResponse {
  market: 'us' | 'kr';
  weather: HomeWeather | null;
  /** 오래된 날부터 최근 1년 */
  history: HomeHistoryPoint[];
  /** 11개 섹터 전부, 순위 순 */
  sectors: { tradeDate: string; items: HomeSector[] } | null;
  sectorHistory: HomeSectorHistory | null;
  run: { status: RunStatus; startedAt: string; finishedAt: string | null } | null;
  /** 내 보유·관심·AI 보유 종목의 다가오는 실적 발표 */
  earnings: HomeEarnings[];
  /** 내 보유·관심 종목의 중요한 새 소식(3일)과 의원 거래 신고(30일) */
  intel: { news: HomeIntelNews[]; congressFlows: HomeCongressFlow[] };
  /** 어젯밤 미국장이 휴장이었거나, 화면의 장이 조기 폐장(오후 1시)이었으면. date는 뉴욕 날짜 */
  sessionNote: { kind: 'holiday' | 'early'; date: string; name: string } | null;
  /** 어제 시장에서 있었던 일 (market_story). 아직 없으면 null */
  story: MarketStory | null;
  nextRunAt: string | null;
}

/** 어제 시장에서 있었던 일: 업종 등락(스크립트)과 그 이유(Claude가 검색, 출처 포함) */
export interface MarketStory {
  /** 장 날짜 (미국은 뉴욕 날짜) */
  tradeDate: string;
  /** 비교 지수 하루 등락 % */
  index: { name: string; changePct: number } | null;
  advancers: number;
  decliners: number;
  /** Claude 한 줄 요약. 실패했으면 null */
  summary: string | null;
  /** Claude가 고른 업종 순서. Claude가 실패했으면 가장 크게 오른·내린 업종 숫자만 (headline·why null) */
  sectors: StorySector[];
}

export interface StorySector {
  id: string;
  /** Claude가 붙인 짧은 한국어 이름, 없으면 스크립트 이름 */
  name: string;
  /** 시가총액 가중 등락 % */
  changePct: number;
  /** 시가총액 큰 순 대표 종목 */
  leaders: { symbol: string; name: string; changePct: number }[];
  headline: string | null;
  why: string | null;
  sources: { title: string; url: string }[];
}

// ── Phase 6: 종목 상세 ──────────────────────────────

export interface PriceBarRow {
  /** 뉴욕 장 날짜 */
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface StockDetail {
  symbol: string;
  market: Market;
  nameEn: string;
  nameKo: string | null;
  type: SymbolType;
  exchange: string;
  lastClose: number | null;
  lastDate: string | null;
  changePct: number | null;
  /** 오래된 순 최대 2년 */
  bars: PriceBarRow[];
  /** 지지·저항 가격대 (최근 1년 스윙 고점·저점을 2% 안에서 묶음, 종가에서 가까운 위아래 3개씩) */
  levels: StockReport['levels'];
  holding: { shares: number; avgCost: number; stopPrice: number | null; targetPrice: number | null; openedAt: string } | null;
  watching: boolean;
  /** AI 원칙형 매수 규칙으로 본 지금 상태 (VCP 판정이 없으면 null) */
  readiness: WatchReadiness | null;
  /** 이 종목의 최근 AI 신호 (두 계좌) */
  signals: {
    date: string;
    version: AiRuleVersion;
    side: 'buy' | 'sell';
    verdict: AiSignal['verdict'];
    status: AiSignal['status'];
    triggerPrice: number | null;
    limitPrice: number | null;
    stopPrice: number | null;
    targetPrice: number | null;
    reasonKo: string;
    note: string | null;
  }[];
  aiPositions: {
    version: AiRuleVersion;
    status: 'open' | 'closed';
    shares: number;
    entryDate: string;
    entryPrice: number;
    stopPrice: number;
    targetPrice: number | null;
    exitDate: string | null;
    exitPrice: number | null;
    exitReason: string | null;
  }[];
  trades: { id: string; date: string; side: 'buy' | 'sell'; shares: number; price: number; realizedPnl: number | null }[];
}

/** 깊게 분석 (버튼을 누를 때만 Claude). 숫자는 스크립트 계산값, Claude는 설명만 */
export interface StockReport {
  id: string;
  symbol: string;
  status: 'running' | 'success' | 'failed';
  createdAt: string;
  finishedAt: string | null;
  /** 분석에 쓴 장 날짜 */
  asOf: string | null;
  /** 웹 검색 포함 여부 */
  web: boolean;
  /** 스크립트가 계산한 지지·저항 (종가 위가 저항) */
  levels: { price: number; kind: 'support' | 'resistance'; touches: number; lastDate: string }[];
  /** 분석에 쓴 가격 계산값 (%는 이미 % 단위) */
  price: {
    close: number;
    changePct: number | null;
    high52w: number;
    low52w: number;
    ma50: number | null;
    ma150: number | null;
    ma200: number | null;
    atrPct: number | null;
    return1m: number | null;
    return3m: number | null;
    return6m: number | null;
    spyReturn6m: number | null;
    volumeVs50d: number | null;
  } | null;
  /** 최근 분기부터 */
  quarters: { fiscal: string; revenueYoyPct: number | null; operatingMarginPct: number | null; epsYoyPct: number | null }[];
  nextEarnings: string | null;
  output: {
    headline: string;
    business: string[];
    growth: string[];
    valuation: string[];
    chart: string[];
    risks: string[];
    watch: string[];
    sources: { title: string; url: string }[];
  } | null;
  error: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
}

// ── Phase 7: 섹터 지도 ──────────────────────────────

/** leading 높고 오르는 중, weakening 높지만 내리는 중, improving 낮지만 오르는 중, lagging 낮고 내리는 중 */
export type SectorPhase = 'leading' | 'weakening' | 'improving' | 'lagging';

export interface SectorRow {
  sector: string;
  rank: number;
  /** 섹터 안 종목 중 상승추세인 비율 (0~1) */
  uptrendRatio: number;
  /** 비율 차이 (0.03 = 3%p). 이력이 모자라면 null */
  change1w: number | null;
  change1m: number | null;
  /** 1개월 전 순위 */
  rank1m: number | null;
  trend: string | null;
  status: string | null;
  /** 최근 1년 가운데값 */
  median1y: number | null;
  /** SectorsResponse.dates와 같은 길이, 빠진 날은 null */
  history: (number | null)[];
  /** 대표 섹터 ETF 수익률 (0.05 = 5%). rs3m은 3개월 수익률 − S&P 500 3개월 수익률 */
  etf: { symbol: string; close: number; w1: number | null; m1: number | null; m3: number | null; rs3m: number | null } | null;
  phase: SectorPhase;
}

export interface SectorsResponse {
  tradeDate: string | null;
  /** 오래된 날부터 최근 1년 */
  dates: string[];
  spy: { w1: number | null; m1: number | null; m3: number | null } | null;
  /** 순위 순 */
  sectors: SectorRow[];
}

// ── Phase 2: 종목 검색, 내 종목, 손절가 ──────────────────────────────

export type SymbolType = 'stock' | 'etf';

export interface SymbolHit {
  symbol: string;
  market: Market;
  exchange: string;
  nameEn: string;
  nameKo: string | null;
  type: SymbolType;
  /** 이미 내 종목에 있으면 어느 쪽인지 */
  tracked: 'holding' | 'watch' | null;
}

interface PriceFields {
  /** 최근 정규장 종가와 그 장 날짜(뉴욕). 일봉을 아직 못 받았으면 null */
  lastClose: number | null;
  lastDate: string | null;
  changePct: number | null;
}

export interface MyHolding extends PriceFields {
  symbol: string;
  market: Market;
  nameEn: string;
  nameKo: string | null;
  type: SymbolType;
  exchange: string;
  shares: number;
  avgCost: number;
  stopPrice: number | null;
  stopMethod: StopMethod | 'manual' | null;
  targetPrice: number | null;
  note: string | null;
  /** 종가가 손절가보다 몇 % 위인지. 0 이하면 손절가 아래로 마감 */
  stopDistancePct: number | null;
  pnlPct: number | null;
  pnl: number | null;
  marketValue: number | null;
  /** 종가에서 손절가까지 떨어지면 잃는 돈. 손절가가 없으면 null */
  openRisk: number | null;
  openedAt: string;
  daysHeld: number;
}

export interface MyWatchItem extends PriceFields {
  symbol: string;
  market: Market;
  nameEn: string;
  nameKo: string | null;
  type: SymbolType;
  exchange: string;
  note: string | null;
  addedAt: string;
  /** AI v2 매수 규칙으로 본 관심 종목 상태. 스캔·일봉이 없으면 null */
  readiness: WatchReadiness | null;
}

/** 규칙으로 계산한 수량 (position-sizer 고정 비율 방식) */
export interface PositionSize {
  shares: number;
  /** 조건부 매수가 × 수량 */
  amount: number;
  /** 손절되면 잃는 돈 */
  risk: number;
}

/** 관심 종목이 왜 매수 대기인지: AI 원칙형 매수 규칙 체크리스트 (docs/ai-duel.md) */
export interface WatchReadiness {
  /** 판단한 장 날짜 (뉴욕) */
  date: string;
  /** buy 모두 통과, hold 종목은 통과했지만 시장이 맑지 않음, watch 종목 조건에서 걸림 */
  verdict: 'buy' | 'hold' | 'watch';
  checks: AiCheck[];
  reasonKo: string;
  /** 조건부 매수가(피벗 + 0.1%), 최고 매수가(피벗 + 2%), 규칙상 손절가 */
  triggerPrice: number;
  limitPrice: number | null;
  stopPrice: number | null;
  /** 내 총 투자금 기준 수량 */
  mySize: PositionSize | null;
  /** vcp-screener 결과. 스캔에 없었으면 null */
  vcp: {
    valid: boolean;
    /** Pre-breakout | Breakout | Extended … */
    state: string;
    rating: string;
    pivot: number;
    /** 종가가 피벗에서 몇 % (음수면 아래) */
    distancePct: number;
    contractions: number;
  } | null;
}

export interface MySummary {
  marketValue: number;
  costBasis: number;
  openRisk: number;
  noStopCount: number;
  /** 총 투자금 대비 주식 비중 (%). 총 투자금을 넣지 않았으면 null */
  exposurePct: number | null;
}

export interface MyResponse {
  /** 총 투자금 (달러). 설정하지 않았으면 null */
  capital: number | null;
  /** 미국 보유 종목만 (달러). 내 주식 비중은 총 투자금(달러)과 견준다 */
  summary: MySummary;
  /** 한국 보유 종목만 (원). 한국 보유가 없으면 null. 원화 환산 전까지 비중은 없다 */
  summaryKr: MySummary | null;
  holdings: MyHolding[];
  watchlist: MyWatchItem[];
}

export type StopMethod = 'percent' | 'atr' | 'support';

export interface StopOption {
  method: StopMethod;
  stopPrice: number | null;
  lossPct: number | null;
  maxLoss: number | null;
  basis: string;
}

export interface StopOptionsResponse {
  symbol: string;
  avgCost: number;
  shares: number | null;
  lastClose: number | null;
  lastDate: string | null;
  options: StopOption[];
}

export interface HoldingInput {
  /** 산 날짜 YYYY-MM-DD */
  openedAt?: string | null;
  shares: number;
  avgCost: number;
  stopPrice: number | null;
  stopMethod: StopMethod | 'manual' | null;
  targetPrice: number | null;
  note: string | null;
}

// ── AI 대결 (AI 모의 계좌 vs 내 매매 기록) ──────────────────────────────

export interface AiCheck {
  key: string;
  label: string;
  pass: boolean;
  detail: string;
}

export interface AiSignal {
  id: string;
  /** 신호가 나온 장 날짜 (그날 종가 기준) */
  date: string;
  symbol: string;
  nameEn: string;
  nameKo: string | null;
  side: 'buy' | 'sell';
  setups: string[];
  setupLabels: string[];
  /** buy: 매수 계획 | hold: 시장 때문에 보류 | watch: 조건 미달 | sell: 매도 신호 */
  verdict: 'buy' | 'hold' | 'watch' | 'sell';
  /** planned(다음 거래일 매수 대기) → filled | expired(조건 가격을 못 넘음) | skipped, held, watch, done(매도 신호) */
  status: 'planned' | 'filled' | 'expired' | 'skipped' | 'held' | 'watch' | 'done';
  checks: AiCheck[];
  closePrice: number;
  /** 도전형: 신호 종가(다음 날 시가에 삼). 원칙형: 조건부 매수가(피벗 + 0.1%). 예전 신호는 null */
  triggerPrice: number | null;
  /** 원칙형: 이 가격보다 높게는 사지 않는다 (피벗 + 2%) */
  limitPrice: number | null;
  /** 스킬 점수 (도전형 모멘텀 버스트, 원칙형 VCP) */
  score: number | null;
  /** 내 총 투자금으로 같은 규칙의 수량 계산을 적용한 수량. 총 투자금이 없으면 null */
  mySize: PositionSize | null;
  stopPrice: number | null;
  targetPrice: number | null;
  shares: number | null;
  riskAmount: number | null;
  reasonKo: string;
  /** 줄바꿈으로 나뉜 매도 규칙 */
  exitPlanKo: string | null;
  /** Claude 한 줄 해설. 판단은 규칙 결과 그대로이고 말로 옮기기만 한다 */
  commentKo: string | null;
  note: string | null;
  lastClose: number | null;
}

export interface AiScore {
  startCapital: number;
  equity: number;
  returnPct: number;
  realizedPnl: number;
  trades: number;
  winRate: number | null;
  maxDrawdownPct: number | null;
  openPositions: number;
}

export interface AiPositionRow {
  id: string;
  symbol: string;
  nameEn: string;
  nameKo: string | null;
  shares: number;
  entryDate: string;
  entryPrice: number;
  /** 원칙형은 +15%를 넘으면 본전으로, 그 뒤 고점 −10%로 따라 올라간다 */
  stopPrice: number;
  /** 지금 규칙은 목표가가 없다. 예전 v1 포지션만 값이 있다 */
  targetPrice: number | null;
  breakeven: boolean;
  lastClose: number | null;
  pnl: number | null;
  pnlPct: number | null;
  /** 다음 날 시가에 팔 예정이면 그 이유 (EXIT_LABEL 키) */
  pendingExit: string | null;
  /** 처음 산 수량 (원칙형 일부 익절로 shares가 줄어든다) */
  initialShares: number;
}

export interface AiClosedRow {
  id: string;
  symbol: string;
  nameEn: string;
  nameKo: string | null;
  shares: number;
  entryDate: string;
  entryPrice: number;
  exitDate: string | null;
  exitPrice: number | null;
  exitReason: string | null;
  pnl: number | null;
  pnlPct: number | null;
}

export type AiRuleVersion = 'v1' | 'v2';

/** 규칙 버전 하나의 모의 계좌 */
export interface AiAccountView {
  version: AiRuleVersion;
  label: string;
  account: { id: string; startCapital: number; cash: number; startedAt: string; lastProcessedDate: string | null };
  score: AiScore;
  positions: AiPositionRow[];
  closed: AiClosedRow[];
  signals: AiSignal[];
}

export interface AiDuelResponse {
  /** 미국(달러)·한국(원) 계좌는 따로다. 한국은 내 성적·내 계좌 기준 수량이 아직 없다 */
  market: Market;
  /** 비교 지수 이름 (S&P 500, 코스피 200). series의 spy 자리에 이 지수가 들어간다 */
  benchmarkLabel: string;
  /** 내 총 투자금. 없으면 내 성적을 잴 수 없다 */
  capital: number | null;
  /** v1, v2 순. 계좌가 없으면 빈 배열 */
  accounts: AiAccountView[];
  me: AiScore | null;
  benchmarkPct: number | null;
  /** 대결 시작 = 0%. 날짜별 수익률 */
  series: { date: string; v1: number | null; v2: number | null; me: number | null; spy: number | null }[];
  lastRun: { status: RunStatus; startedAt: string; finishedAt: string | null; error: string | null } | null;
}

export interface TradeRow {
  id: string;
  symbol: string;
  market: Market;
  nameEn: string;
  nameKo: string | null;
  side: 'buy' | 'sell';
  date: string;
  price: number;
  shares: number;
  realizedPnl: number | null;
  note: string | null;
}

export interface TradeInput {
  symbol: string;
  side: 'buy' | 'sell';
  date: string;
  price: number;
  shares: number;
  note: string | null;
}

// ── Phase 3 종목 소식 ──────────────────────────────────────────────

export interface HomeIntelNews {
  id: string;
  symbol: string;
  nameEn: string;
  nameKo: string | null;
  tracked: 'holding' | 'watch';
  kind: 'headline' | 'sec' | 'dart' | 'insider';
  /** 한국어 번역이 있으면 번역 */
  title: string;
  url: string;
  publishedAt: string;
}

/** 현직 하원 의원 정보 (공개 데이터). 전직이거나 아직 못 받았으면 null */
export interface CongressMemberInfo {
  /** 공화당, 민주당, 무소속 */
  party: string;
  /** "오하이오 6구" */
  seat: string;
  /** 상임위원회 한국어 이름 */
  committees: string[];
}

/** 서로 다른 의원 3명 이상이 30일 안에 한쪽으로 거래한 내 종목 (반대쪽은 1명 이하) */
export interface HomeCongressFlow {
  symbol: string;
  nameEn: string;
  nameKo: string | null;
  tracked: 'holding' | 'watch';
  side: 'buy' | 'sell';
  /** 산 의원 수, 판 의원 수 (사람 수) */
  buyers: number;
  sellers: number;
}

export interface StockIntel {
  symbol: string;
  /** 미국: 뉴스·SEC 공시, 분기 실적(SEC, 달러), 의원 거래. 한국: DART 공시, 분기 실적(DART, 원), 임원·주요주주 보고 */
  market: Market;
  news: {
    id: string;
    /** headline 뉴스 | sec SEC 공시 | dart DART 공시 */
    kind: 'headline' | 'sec' | 'dart';
    source: string;
    title: string;
    titleKo: string | null;
    importance: 'high' | 'normal' | null;
    url: string;
    publishedAt: string;
  }[];
  earnings: {
    fiscal: string;
    periodEnd: string;
    /** 4분기는 연간 − 3개 분기로 만든 값 */
    derived: boolean;
    revenue: number | null;
    revenueYoy: number | null;
    operatingMargin: number | null;
    netMargin: number | null;
    epsDiluted: number | null;
    epsYoy: number | null;
  }[];
  congress: {
    member: string;
    memberInfo: CongressMemberInfo | null;
    type: string;
    typeName: string;
    amount: string;
    tradeDate: string | null;
    filed: string;
    owner: string | null;
  }[];
  /** 한국 종목의 임원·주요주주 소유상황·거래계획 보고 (60일). 미국 종목은 빈 배열 */
  insider: {
    id: string;
    title: string;
    /** 장내 매매가 있거나 거래계획이면 high */
    importance: 'high' | 'normal' | null;
    /** 장내 거래 금액 한 줄 */
    summary: string | null;
    url: string;
    publishedAt: string;
  }[];
}

/** 체결이 일어난 시간대. day = 미국 주간거래(한국 낮), pre·after는 한국 NXT·미국 장 전후 */
export type QuoteSession = 'day' | 'pre' | 'regular' | 'after';

/** 토스증권 현재가 (절대 규칙 6: 화면 참고용, 판정은 종가) */
export interface Quote {
  symbol: string;
  price: number;
  currency: 'USD' | 'KRW';
  /** 마지막 체결 시각 (ISO) */
  at: string;
  /** 체결 시각이 속한 시간대. 시간표 밖이면 null */
  session: QuoteSession | null;
  /** 지금 그 시장 거래 시간 안이면 true (값이 계속 바뀌는 중) */
  live: boolean;
}

/** 원/달러 환율 (GET /quotes/fx). 일봉 마지막 종가. 실패하면 usdKrw null */
export interface FxResponse {
  usdKrw: number | null;
  /** 환율 종가 날짜 YYYY-MM-DD */
  date: string | null;
  source: string;
  error: string | null;
}

export interface QuotesResponse {
  quotes: Quote[];
  /** 토스 호출이 실패하면 이유. 화면은 종가로 돌아간다 */
  error: string | null;
}


// ── AI 모의 계좌 (docs/crew.md) ──────────────────────────────

export type CrewId = "cheetah" | "eagle" | "fox" | "frog" | "horse" | "goat" | "turtle" | "mole" | "meerkat" | "sloth" | "owl";

/** 파는 이유. 화면 글자는 features/crew/labels.ts */
export type CrewExit = "stop" | "trail" | "profit" | "spike" | "noFollow" | "time" | "mean" | "rain" | "swap" | "timing" | "choice" | "delisted";

/** 수익률 %. w1 = 5거래일, m1 = 21, m3 = 63, ytd = 시작한 날부터. 기간보다 늦게 시작했으면 null */
export interface CrewReturns {
  w1: number | null;
  m1: number | null;
  m3: number | null;
  ytd: number;
}

export interface CrewTick {
  symbol: string;
  name: string;
  /** 판 종목이면 끝난 수익률, 들고 있으면 지금 수익률 % */
  ret: number | null;
  reason: CrewExit | null;
}

export interface CrewAi {
  id: CrewId;
  name: string;
  /** 1 아주 안전 ~ 5 아주 과감 */
  risk: 1 | 2 | 3 | 4 | 5;
  tag: string;
  line: string;
  buys: string;
  sells: string;
  pace: string;
  source: string;
  startedAt: string | null;
  returns: CrewReturns;
  /** 시작한 뒤 가장 크게 빠졌을 때 % */
  mdd: number;
  trades: number;
  winRate: number | null;
  holdings: number;
  /** 현금 비중 % */
  cash: number;
  /** CrewResponse.dates와 같은 길이. 시작한 날 = 0 (%). 시작 전은 null */
  curve: (number | null)[];
  /** 마지막 장에서 실제로 산 것과 판 것 */
  bought: CrewTick[];
  sold: CrewTick[];
  /** 다음 거래일 시가에 할 일 */
  next: { buys: CrewTick[]; sells: CrewTick[]; /** 시장 때문에 쉬는 중 */ closed: boolean };
  /** 많이 번 순 */
  top: CrewTick[];
}

/** AI가 고른 종목 하나 */
export interface CrewPick {
  symbol: string;
  name: string;
  close: number;
  changePct: number | null;
  spark: number[];
  by: CrewId[];
  /** next: 다음 거래일 시가에 산다, today: 마지막 장 시가에 샀다 */
  when: "next" | "today";
  why: string;
  stop: number | null;
}

export interface CrewShared {
  symbol: string;
  name: string;
  close: number;
  changePct: number | null;
  spark: number[];
  by: CrewId[];
}

export interface CrewMine {
  symbol: string;
  name: string;
  close: number;
  ret: number;
  by: CrewId[];
  /** AI들이 흔히 쓰는 손절선(산 값 −8%) 아래로 내려왔으면 그 가격 */
  brokenStop: number | null;
}

export interface CrewFollow {
  id: CrewId;
  /** 따라 하는 돈 (그 시장 통화) */
  budget: number;
}

export interface CrewResponse {
  market: Market;
  ready: boolean;
  asOf: string | null;
  /** 다음 거래일 시가 시각 (ISO). AI들이 계획대로 사고파는 때 */
  nextOpen: string | null;
  weather: MarketCondition | null;
  /** 오르는 흐름에 있는 종목 비율 0~1 */
  breadth: number | null;
  index: { label: string; changePct: number | null; returns: CrewReturns; curve: number[] } | null;
  dates: string[];
  ais: CrewAi[];
  picks: CrewPick[];
  /** 여러 AI가 같이 들고 있는 종목 */
  shared: CrewShared[];
  mine: CrewMine[];
  follow: CrewFollow | null;
  /** 부엉이의 오늘 생각 */
  owlNote: { date: string; text: string } | null;
}

export interface CrewPosition {
  symbol: string;
  name: string;
  entryDate: string;
  entry: number;
  close: number;
  ret: number;
  /** 계좌에서 차지하는 비중 % */
  weight: number;
  stop: number | null;
}

export interface CrewClosed {
  symbol: string;
  name: string;
  entryDate: string;
  exitDate: string;
  entry: number;
  exit: number;
  ret: number;
  reason: CrewExit;
}

export interface CrewOrder {
  symbol: string;
  name: string;
  close: number;
  stop: number | null;
  why: string;
}

export interface CrewDetail {
  market: Market;
  asOf: string;
  nextOpen: string;
  ai: CrewAi;
  /** 돈을 몇 칸으로 나누나. 따라 살 수량 = 돈 ÷ slots ÷ 가격 */
  slots: number;
  index: { label: string; returns: CrewReturns; mdd: number; curve: number[] };
  dates: string[];
  positions: CrewPosition[];
  closed: CrewClosed[];
  orders: { buys: CrewOrder[]; sells: (CrewOrder & { ret: number })[] };
  months: { month: string; ai: number; index: number }[];
  notes: { date: string; text: string }[];
}

/** 종목 하나를 AI들이 어떻게 하고 있나 */
export interface CrewStance {
  id: CrewId;
  name: string;
  state: "hold" | "buy" | "sell" | "sold" | "none";
  ret: number | null;
  /** 들고 있으면 산 날, 팔았으면 판 날 */
  date: string | null;
  reason: CrewExit | null;
}
export interface CrewStock {
  symbol: string;
  asOf: string | null;
  sector: string | null;
  stances: CrewStance[];
}

// ── 섹터 지도 ──────────────────────────────

export type BoardPeriod = "d1" | "w1" | "m1" | "m3";
export type BoardChange = Record<BoardPeriod, number | null>;

export interface BoardStock {
  symbol: string;
  name: string;
  cap: number;
  close: number;
  change: BoardChange;
  /** 들고 있는 AI */
  by: CrewId[];
}
export interface BoardSector {
  name: string;
  cap: number;
  count: number;
  up: number;
  down: number;
  change: BoardChange;
  /** 시가총액 큰 순. 지도에서는 앞의 몇 개만, 섹터 하나를 부르면 전부 */
  stocks: BoardStock[];
}
export interface BoardResponse {
  market: Market;
  asOf: string | null;
  index: { label: string; change: BoardChange } | null;
  advancers: number;
  decliners: number;
  sectors: BoardSector[];
}
export interface BoardSectorResponse extends BoardSector {
  market: Market;
  asOf: string;
}

// ── 눈 훈련 ──────────────────────────────

/** 시작 가격 = 100으로 맞춘 봉 */
export interface QuizBar {
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}
export interface Quiz {
  token: string;
  /** 이 자리를 고른 AI */
  ai: CrewId;
  bars: QuizBar[];
  stop: number;
}
export interface QuizAnswer {
  symbol: string;
  name: string;
  signalDate: string;
  after: QuizBar[];
  exitIndex: number | null;
  ret: number;
  reason: CrewExit | null;
}
