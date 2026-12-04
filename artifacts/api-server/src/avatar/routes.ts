import { timingSafeEqual } from 'node:crypto';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { sendError } from '../http/middleware';
import type { AvatarMode } from './types';
import { LimitExceededError, type UsageLedger } from './usage-ledger';

export interface AvatarRouteConfig {
  /** 서버 설정 모드 (AVATAR_MODE) */
  mode: AvatarMode;
  /** 승인된 외부 업체 (없으면 'none') */
  provider: string;
  /** 업체 1분당 추정 비용 (mock은 0) */
  estUsdPerMinute: number;
  /** live 활성화용 관리자 토큰 */
  adminToken?: string;
}

const startSchema = z.object({ mode: z.enum(['mock', 'live']).default('mock') });
const speechSchema = z.object({
  /** 메시지 ID (같은 메시지 재생은 캐시 재생으로 집계) */
  messageId: z.string().min(1).max(100),
  lang: z.enum(['en', 'ar']),
  chars: z.number().int().min(0).max(10_000),
  seconds: z.number().min(0).max(600),
  cached: z.boolean(),
});

function isAdmin(req: Request, token?: string): boolean {
  const given = req.header('x-qa-admin-token');
  if (!token || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * /v1/qa/avatar — 사내 QA용 Avatar/Voice 세션·사용량 API.
 * 대화 내용은 받지 않고 길이·시간만 기록한다.
 */
export function avatarRouter(ledger: UsageLedger, cfg: AvatarRouteConfig): Router {
  const router = Router();
  const liveConfigured = cfg.mode === 'live' && cfg.provider !== 'none';

  router.get('/config', (req, res) => {
    res.json({
      mode: cfg.mode,
      provider: cfg.provider,
      liveConfigured,
      isAdmin: isAdmin(req, cfg.adminToken),
      ...ledger.limits,
    });
  });

  router.get('/usage', (_req, res) => {
    res.json(ledger.summary());
  });

  router.post('/sessions', (req, res) => {
    const parsed = startSchema.safeParse(req.body ?? {});
    if (!parsed.success) return sendError(res, 400, 'INVALID_REQUEST', 'Invalid request');
    const { mode } = parsed.data;
    if (mode === 'live') {
      if (!isAdmin(req, cfg.adminToken)) {
        return sendError(res, 403, 'ADMIN_ONLY', 'Live avatar API is admin-only.');
      }
      if (!liveConfigured) {
        return sendError(res, 501, 'LIVE_NOT_CONFIGURED', 'No live avatar provider is configured.');
      }
    }
    const s = ledger.start(mode, mode === 'live' ? cfg.provider : 'mock-browser');
    res
      .status(201)
      .json({ sessionId: s.id, mode: s.mode, maxSeconds: s.maxSeconds, usage: s.usage });
  });

  router.post('/sessions/:id/speech', (req, res) => {
    const parsed = speechSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_REQUEST', 'Invalid request');
    const session = ledger.get(req.params.id);
    if (!session || session.endedAt) {
      return sendError(res, 404, 'SESSION_NOT_ACTIVE', 'Session is not active');
    }
    try {
      const s = ledger.recordSpeech(session.id, {
        ...parsed.data,
        estUsdPerMinute: session.mode === 'live' ? cfg.estUsdPerMinute : 0,
      });
      const remaining = Math.max(0, s.maxSeconds - s.usage.seconds);
      res.json({ usage: s.usage, remainingSeconds: remaining, limitReached: remaining <= 0 });
    } catch (err) {
      if (err instanceof LimitExceededError) {
        ledger.end(session.id);
        return sendError(
          res,
          409,
          err.scope === 'session' ? 'SESSION_LIMIT' : 'DAILY_LIMIT',
          `Avatar ${err.scope} limit reached (${err.limitSeconds}s).`,
        );
      }
      throw err;
    }
  });

  router.post('/sessions/:id/end', (req, res) => {
    const s = ledger.end(req.params.id);
    if (!s) return sendError(res, 404, 'SESSION_NOT_FOUND', 'Session not found');
    res.json({ usage: s.usage });
  });

  return router;
}
