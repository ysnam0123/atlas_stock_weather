// AI 모의 계좌의 시장별 차이: 가격 표기, 호가 맞춤, 거래 비용, 비교 지수. 규칙(strategy.ts 도전형, strategy-v2.ts 원칙형) 자체는 같다.
// 한국은 Phase 9 B3 (docs/ai-duel.md 한국 계좌).
import { floorToTick, krTick } from '../holdings/kr-tick.js';

export type AiMarket = 'us' | 'kr';

export interface AiMarketRules {
  market: AiMarket;
  /** 가격 한 개를 화면 문장에 쓸 때 */
  fmt: (n: number) => string;
  /** 이 가격 바로 위 한 호가 (조건부 매수가: 신호 날 고가 + 1센트 / + 1호가) */
  above: (p: number) => number;
  /** 손절가처럼 내려서 맞추는 값 */
  floor: (p: number) => number;
  /** 목표가처럼 가까운 호가로 맞추는 값 */
  round: (p: number) => number;
  /** 조건부 매수가처럼 올려서 맞추는 값 (미국은 breakout-trade-planner처럼 센트 반올림) */
  ceil: (p: number) => number;
  /** 상대 강도·성적 비교 지수 (price_bars 종목) */
  benchmark: string;
  benchmarkLabel: string;
  /** 체결 비용 비율. 살 때는 수수료, 팔 때는 수수료 + 거래세 */
  buyCost: number;
  sellCost: number;
  /** 시작 자금 최소 */
  minCapital: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export const US_AI: AiMarketRules = {
  market: 'us',
  fmt: (n) => `$${n.toFixed(2)}`,
  above: (p) => round2(p + 0.01),
  floor: round2,
  round: round2,
  ceil: round2,
  benchmark: 'SPY',
  benchmarkLabel: 'S&P 500',
  // 미국 계좌는 처음부터 비용 없이 쟀다. 바꾸면 v1·v2 기존 성적과 비교가 어긋난다
  buyCost: 0,
  sellCost: 0,
  minCapital: 100,
};

/** 증권사 온라인 수수료 0.015% (토스증권 기준), 매도 거래세 0.20% (2025년 코스피·코스닥) */
export const KR_COMMISSION = 0.00015;
export const KR_SELL_TAX = 0.002;

export const KR_AI: AiMarketRules = {
  market: 'kr',
  fmt: (n) => `${Math.round(n).toLocaleString('ko-KR')}원`,
  above: (p) => {
    const base = floorToTick(p);
    return base + krTick(base);
  },
  floor: (p) => floorToTick(p),
  round: (p) => {
    const t = krTick(p);
    return Math.round(p / t) * t;
  },
  ceil: (p) => {
    const base = floorToTick(p);
    return base >= p ? base : base + krTick(base);
  },
  // 코스피 지수는 KRX 지수 서비스 이용신청이 따로 필요해서, 코스피 200을 따라가는 KODEX 200으로 잰다
  benchmark: '069500',
  benchmarkLabel: '코스피 200',
  buyCost: KR_COMMISSION,
  sellCost: KR_COMMISSION + KR_SELL_TAX,
  minCapital: 100_000,
};

export const aiMarket = (m: AiMarket) => (m === 'kr' ? KR_AI : US_AI);
