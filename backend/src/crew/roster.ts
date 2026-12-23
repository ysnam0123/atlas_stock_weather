// AI 열한 마리 (docs/crew.md). 성격은 동물로, 규칙과 숫자는 설치한 스킬 문서에 있는 것만 쓴다 (2026-12-23 사용자 결정:
// "규칙은 이미 스킬에 있다. 과감한 애, 안전한 애처럼 여러 AI를 돌려서 매일 사고팔게 하자").
// 부엉이만 Claude가 매일 고르고, 나머지는 전부 결정론적 계산이다 (절대 규칙 2).

export type Market = 'us' | 'kr';
export type Entry = 'burst' | 'breakout' | 'pullback' | 'rebound';
export type Size = 'large' | 'mid';
export type Basket = 'momentum' | 'high52' | 'lowvol' | 'value';

/** 그날 종가로 정하고 다음 거래일 시가에 산다. 며칠에서 몇 주 */
export interface SwingRule {
  kind: 'swing';
  entry: Entry;
  /** always: 날씨를 안 본다. notRain: 비만 아니면. clear: 맑을 때만 */
  gate: 'always' | 'notRain' | 'clear';
  size: Size;
  slots: number;
  /** 산 값에서 이만큼(%) 빠지면 판다. signalLow: 산 이유가 된 날의 저가가 깨지면 */
  stop: number | 'signalLow';
  /** 이만큼 오르면 손절가를 산 값으로 올리고, 그 뒤 고점에서 trail% 내려오면 판다 */
  breakevenAt?: number;
  trail?: number;
  /** 이만큼 오르면 판다 */
  takeProfit?: number;
  /** 하루에 이만큼 튀면 판다 */
  spike?: number;
  /** 이 거래일째 종가가 산 값 이하면 판다 */
  noFollowDay?: number;
  /** 20일 평균까지 돌아오면 판다 */
  exitAtMa20?: boolean;
  /** 시장이 비가 되면 전부 판다 */
  rainExit?: boolean;
  maxDays?: number;
}
/** 큰 회사 300개 안에서 순위를 매겨 정해진 때에만 갈아탄다 (trader-kr-invest) */
export interface BasketRule {
  kind: 'basket';
  pick: Basket;
  count: number;
  every: 'month' | 'quarter' | 'year';
}
/** 지수 하나만. timing: 최근 n개 월말 평균보다 아래면 전부 현금 */
export interface IndexRule {
  kind: 'index';
  timing?: number;
}
/** Claude가 다른 AI들의 추천을 읽고 고른다 */
export interface ClaudeRule {
  kind: 'claude';
  slots: number;
  stop: number;
}
export type Rule = SwingRule | BasketRule | IndexRule | ClaudeRule;

export const AI_IDS = ['cheetah', 'eagle', 'fox', 'frog', 'horse', 'goat', 'turtle', 'mole', 'meerkat', 'sloth', 'owl'] as const;
export type AiId = (typeof AI_IDS)[number];

export interface CrewMember {
  id: AiId;
  name: string;
  /** 1 아주 안전 ~ 5 아주 과감 */
  risk: 1 | 2 | 3 | 4 | 5;
  /** 성격 한마디 */
  tag: string;
  /** 무엇을 하는 애인지 한 문장. 주식을 몰라도 읽히게 */
  line: string;
  buys: string;
  sells: string;
  /** 얼마나 자주 사고파나 */
  pace: string;
  /** 규칙을 가져온 스킬 */
  source: string;
  rule: Rule;
}

export const CREW: CrewMember[] = [
  {
    id: 'cheetah',
    name: '치타',
    risk: 5,
    tag: '치고 빠지기',
    line: '오늘 확 튀어 오른 종목을 바로 잡아서 5일 안에 팔아요.',
    buys: '하루에 4% 넘게 오르고 거래가 몰린 종목',
    sells: '하루에 10% 더 튀거나, 사흘째 안 오르거나, 5일이 지나면',
    pace: '거의 매일',
    source: 'stockbee-momentum-burst-screener',
    rule: { kind: 'swing', entry: 'burst', gate: 'always', size: 'mid', slots: 10, stop: 'signalLow', spike: 10, noFollowDay: 3, maxDays: 5 },
  },
  {
    id: 'eagle',
    name: '독수리',
    risk: 4,
    tag: '강한 놈만',
    line: '시장이 맑을 때만, 신고가를 뚫고 올라가는 종목에 올라타요.',
    buys: '잘 오르던 종목이 최근 한 달 최고가를 새로 넘을 때',
    sells: '산 값에서 8% 빠지거나, 많이 오른 뒤 고점에서 10% 내려오거나, 시장이 비가 되면',
    pace: '맑은 날에만',
    source: 'vcp-screener, canslim-screener',
    rule: { kind: 'swing', entry: 'breakout', gate: 'clear', size: 'mid', slots: 10, stop: 8, breakevenAt: 15, trail: 10, rainExit: true },
  },
  {
    id: 'fox',
    name: '여우',
    risk: 3,
    tag: '쉴 때 줍기',
    line: '잘 오르던 종목이 잠깐 쉬었다가 다시 고개를 들 때 사요.',
    buys: '오르는 흐름의 큰 종목이 20일 평균 가격을 다시 넘을 때',
    sells: '20% 벌거나, 8% 잃거나, 8주가 지나면',
    pace: '일주일에 몇 번',
    source: 'trader-kr-scanner, canslim-screener',
    rule: { kind: 'swing', entry: 'pullback', gate: 'notRain', size: 'large', slots: 10, stop: 8, takeProfit: 20, maxDays: 40 },
  },
  {
    id: 'frog',
    name: '청개구리',
    risk: 4,
    tag: '남들 던질 때',
    line: '다들 겁나서 던진 큰 종목이 다시 튀기 시작하면 사요.',
    buys: '너무 많이 떨어졌다가(RSI 30 아래) 오늘 오르며 끝난 큰 종목',
    sells: '20일 평균 가격까지 돌아오거나, 8% 더 빠지면',
    pace: '시장이 빠질 때 몰아서',
    source: 'trader-kr-scanner',
    rule: { kind: 'swing', entry: 'rebound', gate: 'always', size: 'large', slots: 10, stop: 8, exitAtMa20: true, maxDays: 20 },
  },
  {
    id: 'horse',
    name: '경주마',
    risk: 4,
    tag: '잘 뛰는 말에 타기',
    line: '지난 1년 동안 가장 많이 오른 큰 회사 30곳을 들고 가요.',
    buys: '1년 수익률이 가장 높은 큰 회사 30곳 (최근 한 달은 빼고 봄)',
    sells: '한 달에 한 번 순위를 다시 매겨 밀려난 종목만',
    pace: '한 달에 한 번',
    source: 'trader-kr-invest 모멘텀12-1',
    rule: { kind: 'basket', pick: 'momentum', count: 30, every: 'month' },
  },
  {
    id: 'goat',
    name: '산양',
    risk: 3,
    tag: '꼭대기만 밟기',
    line: '지금 1년 최고가에 가장 가까이 있는 큰 회사 30곳만 골라요.',
    buys: '1년 최고가에 가장 가까운 큰 회사 30곳',
    sells: '한 달에 한 번, 꼭대기에서 멀어진 종목만',
    pace: '한 달에 한 번',
    source: 'trader-kr-invest 52주고가근접',
    rule: { kind: 'basket', pick: 'high52', count: 30, every: 'month' },
  },
  {
    id: 'turtle',
    name: '거북이',
    risk: 1,
    tag: '안 흔들리는 것만',
    line: '하루하루 가격이 가장 덜 출렁이는 큰 회사 30곳을 담아요.',
    buys: '지난 1년 동안 가장 덜 출렁인 큰 회사 30곳',
    sells: '석 달에 한 번, 출렁임이 커진 종목만',
    pace: '석 달에 한 번',
    source: 'trader-kr-invest 저변동성',
    rule: { kind: 'basket', pick: 'lowvol', count: 30, every: 'quarter' },
  },
  {
    id: 'mole',
    name: '두더지',
    risk: 2,
    tag: '싼 알짜 파내기',
    line: '돈은 잘 버는데 값이 싼 회사 30곳을 1년 내내 들고 있어요.',
    buys: '회사가 가진 재산보다 값이 싸고, 이익을 잘 내는 큰 회사 30곳',
    sells: '1년에 한 번, 새 사업보고서가 나온 4월 말에만',
    pace: '1년에 한 번',
    source: 'trader-kr-invest 저PBR+고ROE',
    rule: { kind: 'basket', pick: 'value', count: 30, every: 'year' },
  },
  {
    id: 'meerkat',
    name: '미어캣',
    risk: 2,
    tag: '위험하면 도망',
    line: '평소엔 시장 전체를 사 두고, 분위기가 꺾이면 전부 팔고 숨어요.',
    buys: '시장 지수가 최근 10개월 평균보다 위에 있을 때 지수 하나',
    sells: '월말에 10개월 평균 아래로 내려가면 전부',
    pace: '1년에 한두 번',
    source: 'trader-kr-invest 추세타이밍',
    rule: { kind: 'index', timing: 10 },
  },
  {
    id: 'sloth',
    name: '나무늘보',
    risk: 2,
    tag: '그냥 가만히',
    line: '시장 전체를 한 번 사고 아무것도 안 해요. 얘를 못 이기면 따라 할 이유가 없어요.',
    buys: '첫날 지수 하나',
    sells: '안 팔아요',
    pace: '사고 끝',
    source: 'trader-kr-invest 기준',
    rule: { kind: 'index' },
  },
  {
    id: 'owl',
    name: '부엉이',
    risk: 3,
    tag: '읽고 생각하기',
    line: '매일 밤 뉴스와 다른 동물들의 추천을 다 읽고 직접 골라요. 진짜 Claude예요.',
    buys: '다른 동물들이 고른 것 중에 이유가 납득되는 종목',
    sells: '산 이유가 사라졌거나, 8% 빠지면',
    pace: '매일 생각, 가끔 매매',
    source: 'Claude',
    rule: { kind: 'claude', slots: 10, stop: 8 },
  },
];

export const member = (id: string) => CREW.find((m) => m.id === id);

/** 모두 이날 같은 돈으로 시작했다. 이날부터 지금까지는 저장하지 않고 늘 처음부터 다시 계산한다 */
export const SEASON_FROM = '2026-01-02';

/** 시장마다 다른 값 */
export const MARKET: Record<Market, { buyCost: number; sellCost: number; etfCost: number; sizes: Record<Size, number>; minValue: number; benchmark: string; benchmarkLabel: string; minPrice: number }> = {
  // 비용에는 체결이 밀리는 정도(한쪽 0.1%)를 넣는다. 수수료 0.015%, 거래세 0.20%(ETF는 없음)
  // sizes: 20일 평균 거래대금. minValue: 날씨를 잴 때 세는 종목
  kr: { buyCost: 0.00115, sellCost: 0.00315, etfCost: 0.00115, sizes: { large: 20e9, mid: 5e9 }, minValue: 1e9, benchmark: '069500', benchmarkLabel: '코스피 200', minPrice: 1000 },
  // 국내 증권사 미국 주식 수수료 약 0.1% + 밀림 0.05%
  us: { buyCost: 0.0015, sellCost: 0.0015, etfCost: 0.0015, sizes: { large: 200e6, mid: 50e6 }, minValue: 10e6, benchmark: 'SPY', benchmarkLabel: 'S&P 500', minPrice: 5 },
};
