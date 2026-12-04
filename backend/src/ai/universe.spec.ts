import { burstPrefilter, pickStage2, templatePasses, weightedReturn } from './universe.js';

const rising = (n: number, from = 50, step = 0.2) => Array.from({ length: n }, (_, i) => from + i * step);

describe('후보 1단계 (종가)', () => {
  it('꾸준히 오르는 종목은 추세 템플릿 1~6을 다 통과한다', () => {
    expect(templatePasses(rising(260))).toBe(6);
  });

  it('200일선 상승을 볼 수 없는 짧은 이력은 판정하지 않는다', () => {
    expect(templatePasses(rising(221))).toBeNull();
  });

  it('미너비니 가중 수익률: 3개월 40%, 6·9·12개월 20%씩', () => {
    const c = Array.from({ length: 253 }, () => 100);
    c[c.length - 1] = 110;
    expect(weightedReturn(c)).toBeCloseTo(0.1);
  });

  it('버스트 1단계: +2% 이상이거나 (미국) $0.90 이상', () => {
    expect(burstPrefilter([100, 102], false)).toBe(true);
    expect(burstPrefilter([100, 101], false)).toBe(false);
    expect(burstPrefilter([100, 101], true)).toBe(true);
    expect(burstPrefilter([10, 10.1], true)).toBe(false);
  });

  it('추세 쪽은 상대 강도 순, 템플릿이 모자라면 뺀다', () => {
    const strong = rising(260, 50, 0.4);
    const weak = rising(260, 50, 0.1);
    const down = rising(260, 150, -0.2);
    const { trend } = pickStage2(
      [
        { symbol: 'WEAK', closes: weak, value: 1 },
        { symbol: 'STRONG', closes: strong, value: 1 },
        { symbol: 'DOWN', closes: down, value: 1 },
      ],
      true,
    );
    expect(trend).toEqual(['STRONG', 'WEAK']);
  });
});
