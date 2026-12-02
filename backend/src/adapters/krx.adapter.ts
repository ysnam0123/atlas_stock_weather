// KRX Open API 일별매매정보 → kr_daily 행, kr_daily → 수정 일봉.
// 호출·필드는 vendor/day-trader-skill-kr/krcommon/krxdata.py와 같다 (docs/skills.md 한국 시장).
import type { Bar } from './yahoo-chart.adapter.js';

const BASE = 'https://data-dbg.krx.co.kr/svc/apis/sto/';
export const KRX_BOARDS = [
  { board: 'KOSPI', endpoint: 'stk_bydd_trd', service: '유가증권 일별매매정보' },
  { board: 'KOSDAQ', endpoint: 'ksq_bydd_trd', service: '코스닥 일별매매정보' },
] as const;
export type KrxBoard = (typeof KRX_BOARDS)[number]['board'];

export const krxUrl = (endpoint: string, date: string) => `${BASE}${endpoint}?basDd=${date.replace(/-/g, '')}`;

export interface KrDailyRow {
  date: string; // 한국 장 날짜 YYYY-MM-DD
  symbol: string;
  name: string;
  board: KrxBoard;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number;
  change: number | null;
  volume: number;
  value: number | null;
  marketCap: number | null;
  shares: number | null;
}

/** '1,234' → 1234, '-'·'' → null */
function num(s: string | undefined): number | null {
  const t = String(s ?? '').replace(/,/g, '').trim();
  if (t === '' || t === '-') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** 거래가 없던 날(거래정지)은 시가·고가·저가가 0으로 온다 */
const price = (s: string | undefined) => {
  const n = num(s);
  return n != null && n > 0 ? n : null;
};

/**
 * 응답 한 번(한 시장, 하루) → 행. 휴장일은 빈 배열.
 * 키나 이용신청 문제는 200에 오류 문구로 올 수도 있어서 OutBlock_1이 없으면 오류로 본다.
 */
export function adaptKrxDaily(json: unknown, date: string, board: KrxBoard): KrDailyRow[] {
  const doc = json as { OutBlock_1?: Record<string, string | undefined>[]; respCode?: string; respMsg?: string };
  if (!doc || !Array.isArray(doc.OutBlock_1)) {
    throw new Error(`KRX ${board} 응답에 OutBlock_1이 없습니다 (${doc?.respCode ?? ''} ${doc?.respMsg ?? ''})`.trim());
  }
  const rows: KrDailyRow[] = [];
  for (const r of doc.OutBlock_1) {
    const symbol = String(r.ISU_CD ?? '').trim();
    const close = price(r.TDD_CLSPRC);
    if (!symbol || close == null) continue;
    rows.push({
      date,
      symbol,
      name: String(r.ISU_NM ?? symbol).trim(),
      board,
      open: price(r.TDD_OPNPRC),
      high: price(r.TDD_HGPRC),
      low: price(r.TDD_LWPRC),
      close,
      change: num(r.CMPPREVDD_PRC),
      volume: num(r.ACC_TRDVOL) ?? 0,
      value: num(r.ACC_TRDVAL),
      marketCap: num(r.MKTCAP),
      shares: num(r.LIST_SHRS),
    });
  }
  return rows;
}

/** 한 종목의 하루. adjustKrBars 입력 (kr_daily에서 날짜순으로 읽은 것) */
export type KrRawBar = Pick<KrDailyRow, 'date' | 'open' | 'high' | 'low' | 'close' | 'change' | 'volume'>;

/**
 * KRX 원래 가격 → 수정 일봉 (가장 최근 가격 기준).
 * KRX의 change는 "기준가" 대비인데, 분할·병합·감자·권리락이 있던 날은 기준가가 전날 종가와 다르게 조정된다.
 * 그 날 기준가 / 전날 종가 비율을 그 전 모든 봉에 곱하면 끊김 없는 이력이 된다 (거래량은 나눈다).
 * 평소에는 기준가 = 전날 종가라 아무것도 바뀌지 않는다.
 */
export function adjustKrBars(rows: KrRawBar[]): Bar[] {
  const out: Bar[] = [];
  let factor = 1;
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i];
    const p = (x: number | null) => round2((x ?? r.close) * factor);
    out[i] = {
      date: r.date,
      open: p(r.open),
      high: p(r.high),
      low: p(r.low),
      close: round2(r.close * factor),
      volume: factor === 1 ? r.volume : Math.round(r.volume / factor),
    };
    if (i > 0 && r.change != null) {
      const base = r.close - r.change;
      const prev = rows[i - 1].close;
      // 원 단위 가격이라 0.5원 넘게 다르면 기준가가 조정된 날이다
      if (base > 0 && prev > 0 && Math.abs(base - prev) > 0.5) factor *= base / prev;
    }
  }
  return out;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
