import { Injectable, Logger } from '@nestjs/common';
import { type MarketCalendar, type QuoteSession, type Window, sessionAt, windowsOf } from './sessions.js';
import { TossClient } from './toss.client.js';

/** 같은 종목을 이 시간 안에 다시 물으면 토스를 부르지 않는다 */
const QUOTE_TTL_MS = 10_000;
/** 장 운영 정보는 자주 안 바뀐다 */
const CALENDAR_TTL_MS = 30 * 60_000;
/** 토스 현재가 한 번 호출에 넣을 수 있는 종목 수 */
const BATCH = 200;
const MAX_SYMBOLS = 400;

/** 응답 모양은 packages/contracts의 Quote, QuotesResponse */
export interface Quote {
  symbol: string;
  price: number;
  currency: 'USD' | 'KRW';
  at: string;
  session: QuoteSession | null;
  live: boolean;
}

export interface QuotesResponse {
  quotes: Quote[];
  error: string | null;
}

interface TossPrice {
  symbol: string;
  timestamp: string;
  lastPrice: string;
  currency: string;
}

/**
 * 토스증권 현재가 (Phase 9 A1). 절대 규칙 6: 화면 참고용이고, 날씨·AI 신호·손절 판단은 계속 종가로 한다.
 * 토스가 실패하면 error만 채워 돌려주고 화면은 종가를 보여준다 (절대 규칙 4).
 */
@Injectable()
export class QuotesService {
  private readonly logger = new Logger(QuotesService.name);
  private readonly toss = new TossClient();
  private readonly cache = new Map<string, { quote: Omit<Quote, 'session' | 'live'>; fetchedAt: number }>();
  private readonly calendars = new Map<'US' | 'KR', { windows: Window[]; fetchedAt: number }>();

  async get(symbols: string[]): Promise<QuotesResponse> {
    const wanted = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))].slice(0, MAX_SYMBOLS);
    if (!wanted.length) return { quotes: [], error: null };
    if (!TossClient.configured()) return { quotes: [], error: '토스 키가 없어요 (.env TOSS_CLIENT_ID, TOSS_CLIENT_SECRET)' };

    let error: string | null = null;
    const now = Date.now();
    const stale = wanted.filter((s) => {
      const c = this.cache.get(s);
      return !c || now - c.fetchedAt > QUOTE_TTL_MS;
    });
    try {
      for (let i = 0; i < stale.length; i += BATCH) {
        const rows = await this.toss.get<TossPrice[]>('/api/v1/prices', { symbols: stale.slice(i, i + BATCH).join(',') });
        for (const r of rows ?? []) {
          const price = Number(r.lastPrice);
          if (!Number.isFinite(price) || (r.currency !== 'USD' && r.currency !== 'KRW')) continue;
          this.cache.set(r.symbol.toUpperCase(), {
            quote: { symbol: r.symbol.toUpperCase(), price, currency: r.currency, at: new Date(r.timestamp).toISOString() },
            fetchedAt: now,
          });
        }
      }
    } catch (err) {
      // 캐시에 있는 예전 값은 그대로 쓴다. 체결 시각이 같이 나가서 오래된 값인지 화면이 안다
      error = String((err as Error).message ?? err);
      this.logger.warn(`토스 현재가 실패: ${error}`);
    }

    const [us, kr] = await Promise.all([this.windows('US'), this.windows('KR')]);
    const quotes: Quote[] = [];
    for (const s of wanted) {
      const c = this.cache.get(s);
      if (!c) continue;
      const windows = c.quote.currency === 'KRW' ? kr : us;
      quotes.push({ ...c.quote, session: sessionAt(windows, Date.parse(c.quote.at)), live: sessionAt(windows, now) != null });
    }
    return { quotes, error };
  }

  /** 시장별 시간대. 실패하면 빈 목록 (시간대 표시만 빠지고 가격은 나간다) */
  private async windows(market: 'US' | 'KR'): Promise<Window[]> {
    const c = this.calendars.get(market);
    if (c && Date.now() - c.fetchedAt < CALENDAR_TTL_MS) return c.windows;
    try {
      const windows = windowsOf(await this.toss.get<MarketCalendar>(`/api/v1/market-calendar/${market}`));
      this.calendars.set(market, { windows, fetchedAt: Date.now() });
      return windows;
    } catch (err) {
      this.logger.warn(`토스 장 운영 정보(${market}) 실패: ${String(err).slice(0, 120)}`);
      return c?.windows ?? [];
    }
  }
}
