import { adaptKrxDaily, adjustKrBars, type KrRawBar } from './krx.adapter.js';

describe('adaptKrxDaily', () => {
  // 2026-12-01 실제 응답의 삼성전자 한 줄과 거래정지 종목 모양
  const json = {
    OutBlock_1: [
      {
        BAS_DD: '20261201', ISU_CD: '005930', ISU_NM: '삼성전자', MKT_NM: 'KOSPI', SECT_TP_NM: '',
        TDD_CLSPRC: '193200', CMPPREVDD_PRC: '1500', FLUC_RT: '0.78', TDD_OPNPRC: '194100', TDD_HGPRC: '198700',
        TDD_LWPRC: '189200', ACC_TRDVOL: '17916945', ACC_TRDVAL: '3480221055828', MKTCAP: '1129501027065600',
        LIST_SHRS: '5846278608',
      },
      { ISU_CD: '000001', ISU_NM: '정지', TDD_CLSPRC: '5,000', CMPPREVDD_PRC: '0', TDD_OPNPRC: '0', TDD_HGPRC: '0', TDD_LWPRC: '0', ACC_TRDVOL: '0' },
      { ISU_CD: '000002', ISU_NM: '값없음', TDD_CLSPRC: '-' },
    ],
  };

  it('숫자를 풀고 날짜·시장을 붙인다', () => {
    const [row] = adaptKrxDaily(json, '2026-12-01', 'KOSPI');
    expect(row).toEqual({
      date: '2026-12-01', symbol: '005930', name: '삼성전자', board: 'KOSPI', open: 194100, high: 198700, low: 189200,
      close: 193200, change: 1500, volume: 17916945, value: 3480221055828, marketCap: 1129501027065600, shares: 5846278608,
    });
  });

  it('거래정지 날의 0 가격은 비우고, 종가가 없는 줄은 버린다', () => {
    const rows = adaptKrxDaily(json, '2026-12-01', 'KOSPI');
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ close: 5000, open: null, high: null, low: null });
  });

  it('휴장일은 빈 배열, 오류 응답은 예외', () => {
    expect(adaptKrxDaily({ OutBlock_1: [] }, '2026-11-28', 'KOSDAQ')).toEqual([]);
    expect(() => adaptKrxDaily({ respCode: '401', respMsg: 'Unauthorized' }, '2026-11-28', 'KOSDAQ')).toThrow(/401/);
  });
});

describe('adjustKrBars', () => {
  const bar = (date: string, close: number, change: number | null, volume = 100): KrRawBar => ({
    date, open: close, high: close, low: close, close, change, volume,
  });

  it('평소에는 그대로', () => {
    const rows = [bar('2026-11-27', 1000, null), bar('2026-11-30', 1100, 100), bar('2026-12-01', 1050, -50)];
    expect(adjustKrBars(rows).map((b) => b.close)).toEqual([1000, 1100, 1050]);
  });

  it('1:5 분할 날 이전 봉을 1/5로, 거래량은 5배로', () => {
    // 분할 뒤 기준가 200 (= 1000/5), 그날 종가 210 → change +10
    const rows = [bar('2026-11-26', 950, null), bar('2026-11-27', 1000, 50), bar('2026-11-30', 210, 10), bar('2026-12-01', 220, 10)];
    const out = adjustKrBars(rows);
    expect(out.map((b) => b.close)).toEqual([190, 200, 210, 220]);
    expect(out[0].volume).toBe(500);
    expect(out[3].volume).toBe(100);
  });

  it('조정이 두 번 있으면 곱해진다', () => {
    // 2:1 병합(기준가 2배), 다음에 1:2 분할(기준가 절반)
    const rows = [bar('d1', 100, null), bar('d2', 210, 10), bar('d3', 105, 0)];
    // d2 기준가 200 / 전날 100 → d1에 ×2. d3 기준가 105 / 전날 210 → d1·d2에 ×0.5
    expect(adjustKrBars(rows).map((b) => b.close)).toEqual([100, 105, 105]);
  });

  it('거래정지 날의 빈 시가·고가·저가는 종가로 채운다', () => {
    const [b] = adjustKrBars([{ date: 'd', open: null, high: null, low: null, close: 5000, change: 0, volume: 0 }]);
    expect(b).toMatchObject({ open: 5000, high: 5000, low: 5000, close: 5000 });
  });
});
