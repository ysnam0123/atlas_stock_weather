// 전 종목 일봉 묶음 파일 (data/matrix/<시장>.json + .bin). matrix 작업이 쓰고 AI 계좌·섹터 지도가 읽는다.
// DB에서 매번 수백만 줄을 읽으면 느려서, 종목 × 날짜 행렬로 묶어 둔다. 언제든 다시 만들 수 있는 파생 자료다.
import { plainName } from './sector-groups.js';
import { existsSync, statSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { repoRoot } from '../common/paths.js';
import type { Matrix } from './engine.js';
import type { Market } from './roster.js';

export interface BarSeries {
  symbol: string;
  name: string;
  dates: string[];
  open: number[];
  high: number[];
  low: number[];
  close: number[];
  value: number[];
  /** 마지막으로 알려진 시가총액. 모르면 0 */
  cap: number;
}

const FIELDS = ['open', 'high', 'low', 'close', 'value'] as const;
const dir = () => join(repoRoot(), 'data', 'matrix');
const path = (m: Market, ext: string) => join(dir(), `${m}.${ext}`);

export function toMatrix(market: Market, series: BarSeries[], benchmark: Map<string, number>): Matrix {
  // 비교 지수가 열린 날을 장 날짜로 삼는다. 종목 자료에만 있는 날짜(잘못된 봉)는 버린다
  const seen = new Map<string, number>();
  for (const s of series) for (const d of s.dates) seen.set(d, (seen.get(d) ?? 0) + 1);
  const dates = [...seen].filter(([, n]) => n >= series.length * 0.1).map(([d]) => d).sort();
  const at = new Map(dates.map((d, i) => [d, i]));
  const D = dates.length;
  const make = () => new Float32Array(series.length * D).fill(NaN);
  const m: Matrix = { market, dates, symbols: series.map((s) => s.symbol), names: series.map((s) => s.name), caps: series.map((s) => s.cap), open: make(), high: make(), low: make(), close: make(), value: make(), benchmark: Float32Array.from(dates, (d) => benchmark.get(d) ?? NaN) };
  series.forEach((s, i) => {
    s.dates.forEach((d, j) => {
      const k = at.get(d);
      if (k == null) return;
      for (const f of FIELDS) m[f][i * D + k] = s[f][j];
    });
  });
  return m;
}

export async function saveMatrix(m: Matrix) {
  await mkdir(dir(), { recursive: true });
  const n = m.symbols.length * m.dates.length;
  const all = new Float32Array(n * FIELDS.length + m.dates.length);
  FIELDS.forEach((f, i) => all.set(m[f], i * n));
  all.set(m.benchmark, n * FIELDS.length);
  // 읽는 쪽이 반만 쓰인 파일을 보지 않게 임시 파일로 쓴 뒤 바꾼다. 날짜가 든 json을 마지막에 바꾼다
  await writeFile(path(m.market, 'bin.tmp'), Buffer.from(all.buffer));
  await writeFile(path(m.market, 'json.tmp'), JSON.stringify({ dates: m.dates, symbols: m.symbols, names: m.names, caps: m.caps }));
  await rename(path(m.market, 'bin.tmp'), path(m.market, 'bin'));
  await rename(path(m.market, 'json.tmp'), path(m.market, 'json'));
}

/** 파일이 바뀌었는지 보는 값. 없으면 0 */
export const matrixStamp = (market: Market) => (existsSync(path(market, 'json')) ? statSync(path(market, 'json')).mtimeMs : 0);

export async function loadMatrix(market: Market): Promise<Matrix | null> {
  if (!matrixStamp(market)) return null;
  const meta = JSON.parse(await readFile(path(market, 'json'), 'utf8')) as { dates: string[]; symbols: string[]; names: string[]; caps?: number[] };
  meta.names = meta.names.map((n, i) => plainName(market, meta.symbols[i], n));
  const buf = await readFile(path(market, 'bin'));
  const all = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const n = meta.symbols.length * meta.dates.length;
  if (all.length !== n * FIELDS.length + meta.dates.length) return null;
  const part = (i: number) => all.subarray(i * n, (i + 1) * n);
  return { market, ...meta, caps: meta.caps ?? meta.symbols.map(() => 0), open: part(0), high: part(1), low: part(2), close: part(3), value: part(4), benchmark: all.subarray(n * FIELDS.length) };
}

/** 행렬 → 종목별 배열 (미국은 새 봉만 받아 여기에 붙인다) */
export function toSeries(m: Matrix): Map<string, BarSeries> {
  const D = m.dates.length;
  return new Map(
    m.symbols.map((symbol, i) => {
      const s: BarSeries = { symbol, name: m.names[i], dates: [], open: [], high: [], low: [], close: [], value: [], cap: m.caps[i] };
      for (let d = 0; d < D; d++) {
        if (!(m.close[i * D + d] > 0)) continue;
        s.dates.push(m.dates[d]);
        for (const f of FIELDS) s[f].push(m[f][i * D + d]);
      }
      return [symbol, s];
    }),
  );
}
