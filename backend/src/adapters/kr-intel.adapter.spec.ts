import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { adaptKrDisclosures, adaptKrEarnings, adaptKrInsider, quarterEnd } from './kr-intel.adapter.js';

// 2026-12-01 삼성전자(005930) 실제 출력 일부
const fixture = (name: string) => JSON.parse(readFileSync(join(__dirname, `../../test/fixtures/skills/${name}.json`), 'utf8')) as unknown;

describe('DART 공시 (trader-kr-news)', () => {
  it('임원·주요주주 보고는 빼고, 제목은 번역하지 않는다', () => {
    const rows = adaptKrDisclosures(fixture('trader-kr-news'));
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.kind === 'dart' && r.titleKo === r.title && r.id.startsWith('dart:'))).toBe(true);
    expect(rows.some((r) => r.title.includes('소유상황'))).toBe(false);
  });

  it('접수일은 한국 날짜 0시', () => {
    const [first] = adaptKrDisclosures({
      by_symbol: { '005930': [{ rcept_no: '1', date: '2026-12-01', symbol: '005930', report: '잠정실적', url: 'u', hot: true }] },
    });
    expect(first.publishedAt.toISOString()).toBe('2026-11-30T15:00:00.000Z');
    expect(first.importance).toBe('high');
  });
});

describe('임원·주요주주 보고 (trader-kr-insider)', () => {
  it('누가 몇 주를 왜 바꿨는지 한 줄로, 장내 매매가 없으면 보통', () => {
    const rows = adaptKrInsider(fixture('trader-kr-insider'));
    expect(rows[0]).toMatchObject({ kind: 'insider', importance: 'normal', title: '임원 비등기임원 상무 최정현: 보통주 +362주 (신규선임(+))' });
  });

  it('장내 매매 금액이 있거나 거래계획이면 중요', () => {
    const rows = adaptKrInsider({
      items: [
        { rcept_no: '1', date: '2026-12-01', symbol: '005930', reporter: '홍길동', url: 'u', net: { 보통주: -1000 }, market_rows: 1, market_amount: 193_200_000 },
        { rcept_no: '2', date: '2026-12-01', symbol: '005930', reporter: '김철수', url: 'u', kind: '거래계획' },
      ],
    });
    expect(rows.map((r) => r.importance)).toEqual(['high', 'high']);
    expect(rows[0].title).toBe('홍길동: 보통주 −1,000주');
    expect(rows[1].title).toBe('김철수: 거래계획 보고');
  });
});

describe('DART 분기 실적 (trader-kr-earnings)', () => {
  it('분기 끝 날짜, 영업이익률, 전년 같은 분기 대비 증가율(%)', () => {
    const rows = adaptKrEarnings(fixture('trader-kr-earnings'));
    expect(rows[0]).toMatchObject({ symbol: '005930', fiscal: '2026 Q3', derived: false, form: '3분기보고서' });
    expect(rows[0].periodEnd.toISOString().slice(0, 10)).toBe('2026-09-30');
    expect(rows[0].operatingMargin).toBeCloseTo(55.03, 1);
    expect(rows[0].revenueYoy).toBeCloseTo(126.9, 0);
    // 4분기는 사업보고서에서 앞 세 분기를 뺀 값
    expect(rows.find((r) => r.fiscal === '2025 Q4')?.derived).toBe(true);
  });

  it('결산월이 3월이면 1분기는 6월 말', () => {
    expect(quarterEnd(2026, 1, 3).toISOString().slice(0, 10)).toBe('2025-06-30');
    expect(quarterEnd(2026, 4, 3).toISOString().slice(0, 10)).toBe('2026-03-31');
  });

  it('적자였던 분기와 견줄 때도 방향이 맞다', () => {
    const [r] = adaptKrEarnings([{ symbol: 'X', acc_mt: '12', quarters: [{ year: 2026, q: 1, cur: { revenue: 100, eps: 50 }, prev: { revenue: 80, eps: -100 } }] }]);
    expect(r.epsYoy).toBe(150);
  });
});
