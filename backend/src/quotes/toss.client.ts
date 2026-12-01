import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const BASE = 'https://openapi.tossinvest.com';
/** 만료 5분 전이면 새로 받는다 (day-trader-skill-kr krcommon/toss.py와 같은 값) */
const TOKEN_MARGIN_SEC = 300;
const MAX_RETRY = 3;

/**
 * 토큰은 클라이언트당 하나만 유효하다. 스킬 스크립트(krcommon/toss.py)와 같은 파일을 같이 써야
 * 서로의 토큰을 무효로 만들지 않는다. 형식도 같다: { access_token, expires_at(초) }
 */
const TOKEN_PATH = join(homedir(), '.tossinvest', 'token.json');

interface Token {
  access_token: string;
  expires_at: number;
}

export class TossError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 토스증권 Open API 조회 전용 클라이언트. GET만 부른다. 주문·정정·취소 API는 만들지 않는다 (절대 규칙 1).
 * 키: .env의 TOSS_CLIENT_ID, TOSS_CLIENT_SECRET. 허용 IP에 이 컴퓨터의 공인 IP가 등록돼 있어야 한다 (아니면 403).
 */
export class TossClient {
  private token: Token | null = null;
  private issuing: Promise<Token> | null = null;

  static configured(): boolean {
    return Boolean(process.env.TOSS_CLIENT_ID && process.env.TOSS_CLIENT_SECRET);
  }

  async get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    const url = `${BASE}${path}${Object.keys(params).length ? `?${new URLSearchParams(params)}` : ''}`;
    let refreshed = false;
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${await this.accessToken()}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) {
        const doc = (await res.json()) as { result?: T } | T;
        return (doc && typeof doc === 'object' && 'result' in doc ? doc.result : doc) as T;
      }
      if (res.status === 401 && !refreshed) {
        // 다른 프로세스가 새 토큰을 받아 이 토큰이 무효가 됐을 수 있다. 파일부터 다시 본다
        this.token = null;
        const fromFile = await this.loadToken();
        if (!fromFile) await rm(TOKEN_PATH, { force: true });
        refreshed = true;
        continue;
      }
      if (res.status === 429 && attempt < MAX_RETRY) {
        const wait = Number(res.headers.get('retry-after'));
        await sleep(Number.isFinite(wait) && wait > 0 ? wait * 1000 : 2 ** attempt * 1000);
        continue;
      }
      if (res.status === 403) {
        throw new TossError('토스증권이 막았어요 (403). 허용 IP에 이 컴퓨터의 공인 IP가 등록됐는지 확인하세요', 403);
      }
      throw new TossError(`토스증권 ${path} 응답 ${res.status}`, res.status);
    }
  }

  private async accessToken(): Promise<string> {
    const now = Date.now() / 1000;
    if (this.token && this.token.expires_at - now > TOKEN_MARGIN_SEC) return this.token.access_token;
    const fromFile = await this.loadToken();
    if (fromFile) return fromFile.access_token;
    // 동시에 여러 요청이 와도 토큰은 한 번만 받는다 (새로 받으면 앞의 토큰이 무효가 된다)
    this.issuing ??= this.issueToken().finally(() => (this.issuing = null));
    return (await this.issuing).access_token;
  }

  private async loadToken(): Promise<Token | null> {
    try {
      const tok = JSON.parse(await readFile(TOKEN_PATH, 'utf8')) as Partial<Token>;
      if (tok.access_token && Number(tok.expires_at) - Date.now() / 1000 > TOKEN_MARGIN_SEC) {
        this.token = { access_token: tok.access_token, expires_at: Number(tok.expires_at) };
        return this.token;
      }
    } catch {
      // 파일이 없거나 깨졌으면 새로 받는다
    }
    return null;
  }

  private async issueToken(): Promise<Token> {
    const id = process.env.TOSS_CLIENT_ID;
    const secret = process.env.TOSS_CLIENT_SECRET;
    if (!id || !secret) throw new TossError('TOSS_CLIENT_ID, TOSS_CLIENT_SECRET이 .env에 없어요');
    const res = await fetch(`${BASE}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: secret }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 403) {
      throw new TossError('토큰 발급이 막혔어요 (403). 허용 IP에 이 컴퓨터의 공인 IP를 등록하세요', 403);
    }
    if (!res.ok) throw new TossError(`토큰 발급 실패 (${res.status})`, res.status);
    const doc = (await res.json()) as { access_token: string; expires_in?: number };
    const tok = { access_token: doc.access_token, expires_at: Date.now() / 1000 + Number(doc.expires_in ?? 3600) };
    this.token = tok;
    try {
      await mkdir(dirname(TOKEN_PATH), { recursive: true });
      await writeFile(TOKEN_PATH, JSON.stringify(tok));
      await chmod(TOKEN_PATH, 0o600);
    } catch {
      // 파일에 못 써도 이번 프로세스는 메모리 토큰으로 계속한다
    }
    return tok;
  }
}
