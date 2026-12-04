import { randomUUID } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { AvatarMode, SpeechLang, UsageTotals } from './types';

export interface AvatarSession {
  id: string;
  mode: AvatarMode;
  provider: string;
  startedAt: number;
  endedAt?: number;
  maxSeconds: number;
  usage: UsageTotals;
}

export interface LedgerOptions {
  sessionMaxSeconds: number;
  dailyMaxSeconds: number;
  /** JSONL 로그 경로 (대화 내용은 기록하지 않음). 없으면 메모리만 */
  logFile?: string;
  now?: () => number;
}

export class LimitExceededError extends Error {
  constructor(
    readonly scope: 'session' | 'daily',
    readonly limitSeconds: number,
  ) {
    super(`${scope} limit of ${limitSeconds}s reached`);
  }
}

const emptyTotals = (): UsageTotals => ({
  sessions: 0,
  clips: 0,
  cachedReplays: 0,
  chars: 0,
  seconds: 0,
  estUsd: 0,
});

/** 로컬 날짜 키 (YYYY-MM-DD) */
const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Avatar/Voice 사용량 장부.
 * - 세션별·일별 재생 시간, 글자 수, 생성 클립 수, 캐시 재생 수, 추정 비용
 * - 세션 최대 시간 / 하루 최대 시간 초과 시 LimitExceededError
 * - 기록은 메모리 + JSONL 파일 (DB 단계에서 테이블로 이전)
 */
export class UsageLedger {
  readonly #sessions = new Map<string, AvatarSession>();
  readonly #daily = new Map<string, UsageTotals>();
  readonly #opts: LedgerOptions;
  readonly #now: () => number;

  constructor(opts: LedgerOptions) {
    this.#opts = opts;
    this.#now = opts.now ?? Date.now;
  }

  get limits() {
    return {
      sessionMaxSeconds: this.#opts.sessionMaxSeconds,
      dailyMaxSeconds: this.#opts.dailyMaxSeconds,
    };
  }

  #today(): UsageTotals {
    const key = dayKey(this.#now());
    let t = this.#daily.get(key);
    if (!t) {
      t = emptyTotals();
      this.#daily.set(key, t);
    }
    return t;
  }

  #log(record: Record<string, unknown>): void {
    const file = this.#opts.logFile;
    if (!file) return;
    const line = `${JSON.stringify({ ts: new Date(this.#now()).toISOString(), ...record })}\n`;
    void mkdir(dirname(file), { recursive: true })
      .then(() => appendFile(file, line, 'utf8'))
      .catch((err: unknown) =>
        console.warn('[avatar] usage log write failed', (err as Error).message),
      );
  }

  start(mode: AvatarMode, provider: string): AvatarSession {
    const session: AvatarSession = {
      id: randomUUID(),
      mode,
      provider,
      startedAt: this.#now(),
      maxSeconds: this.#opts.sessionMaxSeconds,
      usage: emptyTotals(),
    };
    session.usage.sessions = 1;
    this.#sessions.set(session.id, session);
    this.#today().sessions++;
    this.#log({ event: 'session_start', session: session.id, mode, provider });
    return session;
  }

  get(id: string): AvatarSession | undefined {
    return this.#sessions.get(id);
  }

  /** 재생 1건 기록. 한도를 넘으면 기록하지 않고 예외 */
  recordSpeech(
    id: string,
    input: {
      chars: number;
      seconds: number;
      cached: boolean;
      lang: SpeechLang;
      estUsdPerMinute: number;
    },
  ): AvatarSession {
    const s = this.#sessions.get(id);
    if (!s || s.endedAt) throw new Error('SESSION_NOT_ACTIVE');
    const today = this.#today();
    if (s.usage.seconds >= s.maxSeconds) throw new LimitExceededError('session', s.maxSeconds);
    if (today.seconds >= this.#opts.dailyMaxSeconds) {
      throw new LimitExceededError('daily', this.#opts.dailyMaxSeconds);
    }

    // 캐시 재생은 새로 생성하지 않으므로 비용 0, 클립 수에 포함하지 않음
    const est = input.cached ? 0 : (input.seconds / 60) * input.estUsdPerMinute;
    for (const t of [s.usage, today]) {
      t.seconds += input.seconds;
      t.chars += input.cached ? 0 : input.chars;
      t.estUsd += est;
      if (input.cached) t.cachedReplays++;
      else t.clips++;
    }
    this.#log({
      event: 'speech',
      session: s.id,
      mode: s.mode,
      provider: s.provider,
      lang: input.lang,
      chars: input.chars,
      seconds: Math.round(input.seconds * 10) / 10,
      cached: input.cached,
      estUsd: Math.round(est * 10000) / 10000,
    });
    return s;
  }

  end(id: string): AvatarSession | undefined {
    const s = this.#sessions.get(id);
    if (!s || s.endedAt) return s;
    s.endedAt = this.#now();
    this.#log({
      event: 'session_end',
      session: s.id,
      durationSec: Math.round((s.endedAt - s.startedAt) / 1000),
      speechSec: Math.round(s.usage.seconds),
      clips: s.usage.clips,
      estUsd: Math.round(s.usage.estUsd * 10000) / 10000,
    });
    // 종료 세션은 잠시 후 메모리에서 정리
    setTimeout(() => this.#sessions.delete(id), 10 * 60_000).unref?.();
    return s;
  }

  summary() {
    const active = [...this.#sessions.values()].filter((s) => !s.endedAt).length;
    return { today: { ...this.#today() }, activeSessions: active, limits: this.limits };
  }
}
