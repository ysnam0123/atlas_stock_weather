import { isCommonStock, krBreadth, krWeather, type KrBreadthDay, type KrSeries } from './kr-breadth.js';

const dates = (n: number) => Array.from({ length: n }, (_, i) => `d${String(i).padStart(4, '0')}`);

/** 종가 배열로 한 종목 만들기. 거래대금·시총은 기본 조건을 넉넉히 넘게 */
function series(symbol: string, closes: number[], over: Partial<KrSeries> = {}): KrSeries {
  const n = closes.length;
  return {
    symbol,
    name: `종목${symbol}`,
    dates: dates(n),
    open: closes.slice(),
    high: closes.slice(),
    low: closes.slice(),
    close: closes,
    change: closes.map((c, i) => (i ? c - closes[i - 1] : null)),
    volume: closes.map(() => 1_000_000),
    value: closes.map(() => 5_000_000_000),
    marketCap: closes.map(() => 1e12),
    ...over,
  };
}

describe('krBreadth', () => {
  const rising = Array.from({ length: 260 }, (_, i) => 10_000 + i * 50);
  const falling = Array.from({ length: 260 }, (_, i) => 30_000 - i * 50);

  it('200거래일이 쌓인 날부터, 오르는 종목만 상승추세로 센다', () => {
    const days = krBreadth([series('000010', rising), series('000020', falling)]);
    expect(days[0].date).toBe('d0199');
    expect(days.at(-1)).toMatchObject({ uptrend: 1, universe: 2, advancers: 1, decliners: 1 });
  });

  it('주가 1,000원 미만, 거래대금 부족, 우선주·스팩은 분모에서 뺀다', () => {
    const cheap = rising.map((c) => c / 100);
    const days = krBreadth([
      series('000010', rising),
      series('000030', cheap),
      series('000040', rising, { value: rising.map(() => 1e8) }),
      series('000015', rising),
      series('000050', rising, { name: '대신밸런스제18호스팩' }),
    ]);
    expect(days.at(-1)).toMatchObject({ uptrend: 1, universe: 1 });
  });

  it('분할로 가격이 1/10이 돼도 수정 일봉으로 추세를 본다', () => {
    const split = rising.map((c, i) => (i >= 250 ? c / 10 : c));
    const change = split.map((c, i) => (i === 250 ? c - rising[249] / 10 : i ? c - split[i - 1] : null));
    expect(krBreadth([series('000010', split, { change })]).at(-1)).toMatchObject({ uptrend: 1, universe: 1 });
  });
});

describe('isCommonStock', () => {
  it('우선주·스팩 거르기', () => {
    expect(isCommonStock('005930', '삼성전자')).toBe(true);
    expect(isCommonStock('005935', '삼성전자우')).toBe(false);
    expect(isCommonStock('00104K', 'CJ4우(전환)')).toBe(false);
    expect(isCommonStock('123450', '하나스팩1호')).toBe(false);
  });
});

describe('krWeather', () => {
  const day = (i: number, uptrend: number): KrBreadthDay => ({ date: `d${i}`, uptrend, universe: 100, advancers: 0, decliners: 0 });

  it('이력이 60일 안 되면 날씨를 내지 않는다', () => {
    const out = krWeather(Array.from({ length: 30 }, (_, i) => day(i, 20 + i)));
    expect(out.at(-1)!.condition).toBeNull();
    expect(out.at(-1)!.ratio).toBeCloseTo(0.49);
  });

  it('가운데값 위에서 오르는 중이면 맑음', () => {
    const out = krWeather(Array.from({ length: 100 }, (_, i) => day(i, 10 + Math.floor(i / 3))));
    expect(out.at(-1)).toMatchObject({ condition: 'clear' });
    expect(out.at(-1)!.slope!).toBeGreaterThan(0);
  });

  it('1년 하위 25% 안에서 내려가는 중이면 비', () => {
    const out = krWeather(Array.from({ length: 100 }, (_, i) => day(i, 60 - Math.floor(i / 2))));
    expect(out.at(-1)).toMatchObject({ condition: 'rain' });
    expect(out.at(-1)!.percentile).toBeLessThanOrEqual(25);
  });

  it('높지만 꺾였으면 흐림', () => {
    const up = Array.from({ length: 90 }, (_, i) => day(i, 10 + i / 2));
    const down = Array.from({ length: 10 }, (_, i) => day(90 + i, 50 - i * 2));
    expect(krWeather([...up, ...down]).at(-1)).toMatchObject({ condition: 'cloudy' });
  });
});
