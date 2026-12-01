// Phase 9 A4 한국 종목 소식 스킬 출력 → 테이블 값. day-trader-skill-kr의 trader-kr-news(DART 공시),
// trader-kr-earnings(DART 분기 실적), trader-kr-insider(임원·주요주주 보고). 미국 쪽 stock-intel.adapter와 같은 테이블에 넣는다.
import type { NewsRow } from './stock-intel.adapter.js';

/** 공시 제목은 원래 한국어라 번역하지 않는다. titleKo에 그대로 넣어 번역 단계에서 빠지게 한다 */
export type KrNewsRow = NewsRow & { titleKo: string; importance: 'high' | 'normal' };

/** 임원·주요주주 보고는 따로(insider) 다룬다. 공시 목록에서는 뺀다 (삼성전자는 2주에 60건 넘게 나온다) */
const INSIDER_REPORT = /소유상황보고서|거래계획보고서/;

/** DART 접수일(YYYY-MM-DD)은 한국 날짜다. 시각이 없어 그날 0시(KST)로 둔다 (절대 규칙 5) */
const kstDay = (d: string) => new Date(`${d}T00:00:00+09:00`);

interface RawDisclosure {
  rcept_no?: string;
  date?: string;
  symbol?: string;
  report?: string;
  filer?: string;
  tags?: string[];
  hot?: boolean;
  url?: string;
}

/** trader-kr-news --json → 공시 행. hot(잠정실적·유상증자·거래정지 등 스킬이 ! 붙인 것)은 중요 */
export function adaptKrDisclosures(json: unknown): KrNewsRow[] {
  const bySymbol = (json as { by_symbol?: Record<string, RawDisclosure[]> })?.by_symbol;
  if (!bySymbol || typeof bySymbol !== 'object') return [];
  return Object.values(bySymbol)
    .flat()
    .flatMap((x) => {
      if (!x.rcept_no || !x.symbol || !x.report || !x.date || !x.url || INSIDER_REPORT.test(x.report)) return [];
      return [
        {
          id: `dart:${x.rcept_no}`,
          symbol: x.symbol,
          kind: 'dart',
          source: 'DART',
          title: x.report,
          titleKo: x.report,
          importance: x.hot ? ('high' as const) : ('normal' as const),
          summary: x.filer ?? null,
          url: x.url,
          publishedAt: kstDay(x.date),
          tags: Array.isArray(x.tags) ? x.tags : [],
        },
      ];
    });
}

interface RawInsiderRow {
  reason?: string | null;
  change?: number | null;
}

interface RawInsider {
  rcept_no?: string;
  date?: string;
  symbol?: string;
  report?: string;
  kind?: string;
  reporter?: string;
  relation?: string | null;
  url?: string;
  rows?: RawInsiderRow[];
  net?: Record<string, number>;
  market_rows?: number;
  market_amount?: number | null;
}

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toLocaleString('ko-KR')}주`;

/**
 * trader-kr-insider --json → 보고 한 줄씩 (news_items, kind insider).
 * 장내에서 사고판 금액이 있거나 거래계획(사기 30일 전 신고)이면 중요. 신규 선임 같은 보고는 보통.
 * 원문을 못 읽은 보고는 누가 냈는지만 적는다.
 */
export function adaptKrInsider(json: unknown): KrNewsRow[] {
  const items = (json as { items?: RawInsider[] })?.items;
  if (!Array.isArray(items)) return [];
  return items.flatMap((x) => {
    if (!x.rcept_no || !x.symbol || !x.date || !x.url || !x.reporter) return [];
    const who = [x.relation, x.reporter].filter(Boolean).join(' ');
    const net = Object.entries(x.net ?? {}).map(([kind, n]) => `${kind} ${signed(n)}`);
    const reasons = [...new Set((x.rows ?? []).map((r) => r.reason).filter((r): r is string => !!r))];
    const plan = x.kind === '거래계획';
    const title = net.length
      ? `${who}: ${net.join(', ')}${reasons.length ? ` (${reasons.join(', ')})` : ''}`
      : `${who}: ${plan ? '거래계획 보고' : '소유상황 보고'}`;
    const traded = (x.market_rows ?? 0) > 0 || (x.market_amount ?? 0) > 0;
    return [
      {
        id: `dart:${x.rcept_no}`,
        symbol: x.symbol,
        kind: 'insider',
        source: 'DART',
        title,
        titleKo: title,
        importance: traded || plan ? ('high' as const) : ('normal' as const),
        summary: x.market_amount ? `장내 거래 ${Math.round(x.market_amount).toLocaleString('ko-KR')}원` : null,
        url: x.url,
        publishedAt: kstDay(x.date),
        tags: plan ? ['거래계획'] : [],
      },
    ];
  });
}

interface RawQuarter {
  year?: number;
  q?: number;
  report?: string;
  filed?: string;
  derived?: boolean;
  cur?: { revenue?: number | null; gross_profit?: number | null; op?: number | null; ni?: number | null; eps?: number | null };
  prev?: { revenue?: number | null; eps?: number | null } | null;
}

export interface KrEarningsRow {
  symbol: string;
  periodEnd: Date;
  fiscal: string;
  derived: boolean;
  revenue: number | null;
  netIncome: number | null;
  epsDiluted: number | null;
  grossMargin: number | null;
  operatingMargin: number | null;
  netMargin: number | null;
  revenueYoy: number | null;
  epsYoy: number | null;
  form: string | null;
  filed: Date | null;
}

const ratio = (a: number | null | undefined, b: number | null | undefined) => (a != null && b ? (a / b) * 100 : null);
const growth = (cur: number | null | undefined, prev: number | null | undefined) =>
  cur != null && prev != null && prev !== 0 ? (cur / Math.abs(prev) - (prev < 0 ? -1 : 1)) * 100 : null;

/**
 * 결산월(acc_mt)과 분기로 분기 끝 날짜를 만든다. 12월 결산이면 1분기는 3월 말.
 * 결산월이 다르면 사업연도 year가 끝나는 달을 4분기로 보고 거꾸로 센다.
 */
export function quarterEnd(year: number, q: number, accMonth: number): Date {
  const monthsBeforeYearEnd = (4 - q) * 3;
  const end = new Date(Date.UTC(year, accMonth - 1 - monthsBeforeYearEnd + 1, 0));
  return end;
}

/** trader-kr-earnings --json → 분기 실적 행. 전년 같은 분기(prev)와 견준 증가율, 비율은 %로 */
export function adaptKrEarnings(json: unknown): KrEarningsRow[] {
  if (!Array.isArray(json)) return [];
  return (json as { symbol?: string; acc_mt?: string; quarters?: RawQuarter[] }[]).flatMap((co) => {
    if (!co.symbol || !Array.isArray(co.quarters)) return [];
    const accMonth = Number(co.acc_mt) || 12;
    return co.quarters.flatMap((x) => {
      if (!x.year || !x.q || !x.cur) return [];
      const c = x.cur;
      return [
        {
          symbol: co.symbol!,
          periodEnd: quarterEnd(x.year, x.q, accMonth),
          fiscal: `${x.year} Q${x.q}`,
          derived: !!x.derived,
          revenue: c.revenue ?? null,
          netIncome: c.ni ?? null,
          epsDiluted: c.eps ?? null,
          grossMargin: ratio(c.gross_profit, c.revenue),
          operatingMargin: ratio(c.op, c.revenue),
          netMargin: ratio(c.ni, c.revenue),
          revenueYoy: growth(c.revenue, x.prev?.revenue),
          epsYoy: growth(c.eps, x.prev?.eps),
          form: x.report ?? null,
          filed: x.filed ? new Date(`${x.filed}T00:00:00Z`) : null,
        },
      ];
    });
  });
}
