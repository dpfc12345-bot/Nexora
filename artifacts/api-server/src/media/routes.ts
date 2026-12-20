import { Router, type Response } from 'express';
import { mediaGenerateRequestSchema, type CreditBalance, type MediaKind } from '@nexora/shared';
import type { AuthDependencies } from '../auth/dependencies';
import { getAuthenticatedUser, requireSession } from '../auth/session';
import { rateLimitPerMinute, sendError } from '../http/middleware';
import { mockMediaSvg, type MediaProvider } from './provider';
import { toMediaGeneration, type CreditStore } from './store';
import { promptBlockReason } from '../video/prompts';

export interface MediaDependencies {
  credits: CreditStore;
  provider: MediaProvider;
  costs: Record<MediaKind, number>;
  /** 개발·QA 에서만: 테스트 크레딧 지급 엔드포인트 허용 */
  allowDevGrant: boolean;
}

const DEV_GRANT_AMOUNT = 100;
const GENERATE_TIMEOUT_MS = 120_000;

const rejectCrossSite = (req: { get(name: string): string | undefined }, res: Response) => {
  if (['same-site', 'cross-site'].includes(req.get('sec-fetch-site') ?? '')) {
    sendError(res, 403, 'ORIGIN_REJECTED', 'Use the app’s same-origin API.');
    return true;
  }
  return false;
};

/** /v1/me/credits — 잔액·단가 조회, (개발용) 테스트 크레딧 지급 */
export function creditsRouter(auth: AuthDependencies, deps: MediaDependencies): Router {
  const router = Router();
  router.use(requireSession(auth.store, auth.session));
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const summary = (balance: number): CreditBalance => ({ balance, costs: deps.costs, provider: deps.provider.name });
  router.get('/', async (_req, res) => {
    const user = getAuthenticatedUser(res.locals);
    return res.json(summary(await deps.credits.balance(user.id)));
  });
  router.post('/dev-grant', rateLimitPerMinute(10), async (req, res) => {
    // 결제 연동 전 테스트용. production 에서는 경로 자체가 없다.
    if (!deps.allowDevGrant) return sendError(res, 404, 'NOT_FOUND', 'Not found.');
    if (rejectCrossSite(req, res)) return;
    const user = getAuthenticatedUser(res.locals);
    return res.json(summary(await deps.credits.grant(user.id, DEV_GRANT_AMOUNT, 'dev_grant')));
  });
  return router;
}

/** /v1/media — AI 외모 생성 (크레딧 선차감 → 업체 호출 → 실패 시 환불) */
export function mediaRouter(auth: AuthDependencies, deps: MediaDependencies): Router {
  const router = Router();
  // mock 결과 이미지 (로그인 없이 표시 가능, 내용 없는 테스트 그림)
  if (deps.provider.name === 'mock') {
    router.get('/mock/:file', (req, res) => {
      const id = String(req.params.file).replace(/\.svg$/, '').slice(0, 64);
      res.set('Content-Type', 'image/svg+xml').set('Cache-Control', 'public, max-age=86400');
      return res.send(mockMediaSvg(id, String(req.query.style ?? ''), String(req.query.g ?? '')));
    });
  }
  router.post('/generate', requireSession(auth.store, auth.session), rateLimitPerMinute(20), async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (rejectCrossSite(req, res)) return;
    const parsed = mediaGenerateRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_MEDIA_REQUEST', 'Describe the look and choose image or video.');
    // 업체 미연결: 크레딧을 건드리지 않고 거절
    if (deps.provider.name === 'none') return sendError(res, 503, 'MEDIA_PROVIDER_NOT_CONNECTED', 'AI generation is not connected yet.');
    const body = parsed.data;
    // 미성년·실존 인물(딥페이크) 외모는 업체에 보내기 전에, 크레딧을 건드리지 않고 거절
    const blocked = promptBlockReason(body.prompt);
    if (blocked) return sendError(res, 400, blocked === 'minor' ? 'MEDIA_MINOR_BLOCKED' : 'MEDIA_REAL_PERSON_BLOCKED', blocked === 'minor' ? 'Characters must be adults.' : 'Real people or lookalikes cannot be generated.');
    const user = getAuthenticatedUser(res.locals);
    const cost = deps.costs[body.kind];
    const reservation = await deps.credits.reserve(user.id, {
      requestId: body.requestId, kind: body.kind, prompt: body.prompt, style: body.style, provider: deps.provider.name, cost,
    });
    if (reservation.kind === 'insufficient') {
      return sendError(res, 402, 'INSUFFICIENT_CREDITS', 'Not enough credits for this generation.');
    }
    if (reservation.kind === 'existing') {
      return res.json({ generation: toMediaGeneration(reservation.generation), balance: await deps.credits.balance(user.id) });
    }
    const generation = reservation.generation;
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), GENERATE_TIMEOUT_MS);
    try {
      const out = await deps.provider.generate(
        { id: generation.id, kind: body.kind, prompt: body.prompt, style: body.style, ...(body.gender ? { gender: body.gender } : {}) },
        abort.signal,
      );
      if (abort.signal.aborted || !out.url) throw new Error('No media result');
      const done = await deps.credits.complete(generation.id, out.url);
      return res.json({ generation: toMediaGeneration(done), balance: await deps.credits.balance(user.id) });
    } catch (err) {
      await deps.credits.refund(generation.id);
      console.error(`[media] ${deps.provider.name} generation failed: ${err instanceof Error ? err.message : 'unknown'}`);
      return sendError(res, 502, 'MEDIA_GENERATION_FAILED', 'The generation could not be completed. Your credits were refunded.');
    } finally { clearTimeout(timeout); }
  });
  return router;
}
