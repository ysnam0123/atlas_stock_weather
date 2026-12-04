import { describe, expect, it } from 'vitest';
import { krSectorKey, krSectorName } from './kr-sectors.js';
import { cleanName, groupMoves, nasdaqMoves, type StockMove } from './market-moves.js';

const s = (symbol: string, group: string, changePct: number, marketCap: number): StockMove => ({ symbol, name: symbol, group, changePct, marketCap });

describe('groupMoves', () => {
  const rules = { minCount: 2, minGroupCap: 100, top: 2 };

  it('업종 등락은 시가총액 가중, 큰 종목 순으로 대표 종목', () => {
    const r = groupMoves([s('A', 'semi', -6, 300), s('B', 'semi', -2, 100), s('C', 'bank', 1, 60), s('D', 'bank', 2, 60)], rules);
    expect(r.down).toHaveLength(1);
    expect(r.down[0]).toMatchObject({ id: 'semi', changePct: -5, count: 2 });
    expect(r.down[0].leaders.map((l) => l.symbol)).toEqual(['A', 'B']);
    expect(r.up[0]).toMatchObject({ id: 'bank', changePct: 1.5 });
    expect(r.advancers).toBe(2);
    expect(r.decliners).toBe(2);
  });

  it('작은 업종과 거의 안 움직인 업종은 뺀다', () => {
    const r = groupMoves([s('A', 'tiny', 9, 10), s('B', 'tiny', 9, 10), s('C', 'flat', 0.1, 100), s('D', 'flat', 0.2, 100), s('E', 'solo', 5, 1000)], rules);
    expect(r.up).toEqual([]);
    expect(r.down).toEqual([]);
  });
});

describe('nasdaqMoves', () => {
  it('문자열 숫자를 읽고 소형주·업종 없는 종목은 뺀다', () => {
    const rows = [
      { symbol: 'NVDA ', name: 'NVIDIA Corporation Common Stock', pctchange: '-2.5%', marketCap: '4000000000000', sector: 'Technology', industry: 'Semiconductors' },
      { symbol: 'TINY', name: 'Tiny Inc.', pctchange: '20%', marketCap: '100000000', sector: 'Technology', industry: 'Semiconductors' },
      { symbol: 'NOIND', name: 'X', pctchange: '1%', marketCap: '9000000000', sector: '', industry: '' },
    ];
    expect(nasdaqMoves(rows)).toEqual([{ symbol: 'NVDA', name: 'NVIDIA Corporation', group: 'Semiconductors', changePct: -2.5, marketCap: 4e12 }]);
  });

  it('회사 이름 꼬리를 뗀다', () => {
    expect(cleanName('Agilent Technologies Inc. Common Stock')).toBe('Agilent Technologies Inc.');
    expect(cleanName('Cisco Systems Inc. Common Stock (DE)')).toBe('Cisco Systems Inc.');
    expect(cleanName('Seagate Technology Holdings PLC Ordinary Shares (Ireland)')).toBe('Seagate Technology Holdings PLC');
  });
});

describe('kr sectors', () => {
  it('삼성전자(264)와 SK하이닉스(2612)는 같은 묶음', () => {
    expect(krSectorKey('264')).toBe('26');
    expect(krSectorKey('2612')).toBe('26');
    expect(krSectorName('26')).toBe('반도체·전자부품');
    expect(krSectorKey('')).toBeNull();
  });
});
