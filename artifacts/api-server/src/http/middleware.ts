import type { ApiErrorBody } from '@nexora/shared';
import type { ErrorRequestHandler, RequestHandler, Response } from 'express';
import { isInternalAddress } from '@nexora/shared';

export function sendError(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } } satisfies ApiErrorBody);
}

/**
 * 사내망 외 접속 차단.
 * X-Forwarded-For는 위조 가능하므로 신뢰하지 않고, 실제 TCP 연결 주소만 본다.
 */
export const internalNetworkOnly: RequestHandler = (req, res, next) => {
  if (isInternalAddress(req.socket.remoteAddress)) return next();
  sendError(
    res,
    403,
    'FORBIDDEN_NETWORK',
    'This server is available on the internal network only.',
  );
};

/** 단순 고정 윈도우 rate limiter (단일 프로세스 QA 용도). */
export function rateLimitPerMinute(limit: number): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req, res, next) => {
    const key = req.socket.remoteAddress ?? 'unknown';
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + 60_000 });
      if (hits.size > 10_000) {
        for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      }
      return next();
    }
    if (++entry.count > limit) {
      res.setHeader('Retry-After', Math.ceil((entry.resetAt - now) / 1000));
      return sendError(res, 429, 'RATE_LIMITED', 'Too many requests. Please wait a moment.');
    }
    next();
  };
}

export const notFound: RequestHandler = (_req, res) => {
  sendError(res, 404, 'NOT_FOUND', 'Not found');
};

export const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  const e = err as { type?: string; status?: number };
  if (e?.type === 'entity.parse.failed')
    return sendError(res, 400, 'INVALID_JSON', 'Invalid JSON body');
  if (e?.type === 'entity.too.large')
    return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Body too large');
  console.error('[api] unhandled error', err);
  if (res.headersSent) return res.end();
  sendError(res, 500, 'INTERNAL', 'Internal server error');
};
