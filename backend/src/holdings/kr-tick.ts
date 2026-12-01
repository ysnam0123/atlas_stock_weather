/**
 * 한국거래소 호가 단위 (2023-01-25부터 코스피·코스닥 같은 표, day-trader-skill-kr krcommon/krx.py TICK_TABLE과 같다).
 * ETF·ETN은 따로: 2,000원 미만 1원, 그 이상 5원.
 */
export function krTick(price: number, type: 'stock' | 'etf' = 'stock'): number {
  if (type === 'etf') return price < 2_000 ? 1 : 5;
  if (price < 2_000) return 1;
  if (price < 5_000) return 5;
  if (price < 20_000) return 10;
  if (price < 50_000) return 50;
  if (price < 200_000) return 100;
  if (price < 500_000) return 500;
  return 1_000;
}

/** 손절가처럼 아래로 맞춰야 하는 값: 그 가격대 호가 단위로 내림 */
export function floorToTick(price: number, type: 'stock' | 'etf' = 'stock'): number {
  const tick = krTick(price, type);
  return Math.floor(price / tick) * tick;
}
