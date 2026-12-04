import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { adaptVcp } from './vcp.adapter.js';

const fixture = JSON.parse(readFileSync(join(__dirname, '../../test/fixtures/skills/vcp-screener.json'), 'utf8')) as unknown;

describe('adaptVcp', () => {
  it('2026-11-24 실제 출력(vcp_local.py): 피벗·마지막 수축 저점·추세 템플릿·상대 강도', () => {
    const map = adaptVcp(fixture);
    expect(map.get('BIIB')).toMatchObject({
      valid: false,
      state: 'Pre-breakout',
      score: 65.2,
      pivot: 261,
      lastLow: 243.58,
      template: { passed: true, criteria: 7, total: 7 },
      rsRank: 90,
    });
    expect(map.get('IBN')).toMatchObject({ valid: true, state: 'Overextended', lastLow: 28.6 });
  });

  it('빈 출력이나 이상한 줄은 건너뛴다', () => {
    expect(adaptVcp(null).size).toBe(0);
    expect(adaptVcp({ results: [{ symbol: 'X' }, null] }).size).toBe(0);
  });
});
