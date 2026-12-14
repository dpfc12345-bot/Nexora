import { Router, type Request, type Response } from 'express';
import { CUSTOM_CHARACTER_PREFIX, videoDraftRequestSchema, videoIdeasRequestSchema, videoJobRequestSchema, type VideoModelsResponse } from '@nexora/shared';
import type { AuthDependencies } from '../../auth/dependencies';
import { resolveSession } from '../../auth/session';
import type { GuestDependencies } from '../../guest/dependencies';
import { findCharacter } from '../../content/state';
import { characterPersona } from '../../conversation/persona/character';
import { mockVideoSvg } from '../../video/provider';
import type { VideoService } from '../../video/service';
import { toVideoJob, type VideoOwner } from '../../video/store';
import { rateLimitPerMinute, sendError } from '../middleware';
import { resolveGuestTrial } from './guest';

export interface VideoRouteDeps {
  video: VideoService;
  auth?: AuthDependencies;
  guest?: Pick<GuestDependencies, 'store' | 'session'>;
}

const DRAFT_TIMEOUT_MS = 60_000;

/**
 * 채팅 → 영상 (회원 또는 게스트 체험 세션)
 *   GET  /v1/video/models          모델 목록 + 오늘 남은 횟수
 *   POST /v1/video/ideas           대화 → 영상으로 만들 만한 장면 후보 몇 개
 *   POST /v1/video/draft           대화 → 장면 → 모델별 프롬프트 (생성 전 미리보기)
 *   POST /v1/video/jobs            생성 시작
 *   GET  /v1/video/jobs/:id        진행 상태 (앱이 몇 초마다 조회)
 */
export function videoRouter({ video, auth, guest }: VideoRouteDeps): Router {
  const router = Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  if (video.providerName === 'mock') {
    router.get('/mock/:file', (req, res) => {
      const id = String(req.params.file).replace(/\.svg$/, '').slice(0, 64);
      res.set('Content-Type', 'image/svg+xml').set('Cache-Control', 'public, max-age=86400');
      return res.send(mockVideoSvg(id, String(req.query.ar ?? '9:16')));
    });
  }

  const ownerOf = async (req: Request): Promise<VideoOwner | null> => {
    if (auth) {
      const session = await resolveSession(req, auth.store, auth.session).catch(() => null);
      if (session) return { kind: 'user', id: session.user.id };
    }
    if (guest) {
      const trial = await resolveGuestTrial(req, guest).catch(() => null);
      if (trial) return { kind: 'guest', id: trial.id };
    }
    return null;
  };
  const requireOwner = async (req: Request, res: Response) => {
    const owner = await ownerOf(req);
    if (!owner) sendError(res, 401, 'SESSION_REQUIRED', 'Sign in or start a guest preview first.');
    return owner;
  };
  const crossSite = (req: Request, res: Response) => {
    if (['same-site', 'cross-site'].includes(req.get('sec-fetch-site') ?? '')) {
      sendError(res, 403, 'ORIGIN_REJECTED', 'Use the app’s same-origin API.');
      return true;
    }
    return false;
  };

  router.get('/models', rateLimitPerMinute(60), async (req, res) => {
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const body: VideoModelsResponse = { provider: video.providerName, models: video.models(), remainingToday: await video.remainingToday(owner) };
    return res.json(body);
  });

  router.post('/ideas', rateLimitPerMinute(10), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (crossSite(req, res)) return;
    const parsed = videoIdeasRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_VIDEO_IDEAS', 'Send a character and recent messages.');
    if (!(await requireOwner(req, res))) return;
    const body = parsed.data;
    const custom = body.characterId.startsWith(CUSTOM_CHARACTER_PREFIX) ? body.customCharacter : undefined;
    const persona = characterPersona(body.characterId, 'en', custom);
    if (!persona) return sendError(res, 404, 'CHARACTER_NOT_FOUND', 'Character not found.');
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), DRAFT_TIMEOUT_MS);
    res.on('close', () => { if (!res.writableEnded) abort.abort(); });
    try {
      return res.json(await video.ideas({
        character: persona,
        messages: body.messages,
        ...(body.memory ? { memory: body.memory } : {}),
        ...(body.locale ? { locale: body.locale } : {}),
      }, abort.signal));
    } catch (err) {
      console.error(`[video] ideas failed: ${err instanceof Error ? err.message : 'unknown'}`);
      if (!res.destroyed) return sendError(res, 502, 'VIDEO_IDEAS_FAILED', 'Scene ideas could not be prepared right now.');
    } finally { clearTimeout(timeout); }
  });

  router.post('/draft', rateLimitPerMinute(10), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (crossSite(req, res)) return;
    const parsed = videoDraftRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_VIDEO_DRAFT', 'Send a character, a model and recent messages.');
    if (!(await requireOwner(req, res))) return;
    const body = parsed.data;
    const custom = body.characterId.startsWith(CUSTOM_CHARACTER_PREFIX) ? body.customCharacter : undefined;
    // 장면은 영어로 정리한다 (영상 모델용). 대사 한 줄만 대화 언어로.
    const persona = characterPersona(body.characterId, 'en', custom);
    if (!persona) return sendError(res, 404, 'CHARACTER_NOT_FOUND', 'Character not found.');
    const visualStyle = findCharacter(body.characterId)?.visualStyle;
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), DRAFT_TIMEOUT_MS);
    res.on('close', () => { if (!res.writableEnded) abort.abort(); });
    try {
      const draft = await video.draft({
        character: persona,
        ...(visualStyle ? { visualStyle } : {}),
        ...(custom?.lookPrompt ? { look: custom.lookPrompt } : {}),
        model: body.model,
        messages: body.messages,
        ...(body.memory ? { memory: body.memory } : {}),
        ...(body.focus ? { focus: body.focus } : {}),
        ...(body.durationSec ? { durationSec: body.durationSec } : {}),
      }, abort.signal);
      return res.json(draft);
    } catch (err) {
      console.error(`[video] draft failed: ${err instanceof Error ? err.message : 'unknown'}`);
      if (!res.destroyed) return sendError(res, 502, 'VIDEO_DRAFT_FAILED', 'The scene could not be prepared right now.');
    } finally { clearTimeout(timeout); }
  });

  router.post('/jobs', rateLimitPerMinute(10), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (crossSite(req, res)) return;
    if (video.providerName === 'none') return sendError(res, 503, 'VIDEO_PROVIDER_NOT_CONNECTED', 'Video generation is not connected yet.');
    const parsed = videoJobRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_VIDEO_JOB', 'Send a prompt, a model, a length and a ratio.');
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const body = parsed.data;
    const imageUrl = imageUrlFor(req, findCharacter(body.characterId)?.imageUrl);
    const result = await video.createJob(owner, {
      requestId: body.requestId,
      characterId: body.characterId,
      model: body.model,
      prompt: body.prompt,
      durationSec: body.durationSec,
      aspectRatio: body.aspectRatio,
      ...(body.negativePrompt ? { negativePrompt: body.negativePrompt } : {}),
      ...(imageUrl ? { imageUrl } : {}),
    });
    switch (result.kind) {
      case 'ok': return res.status(201).json({ job: toVideoJob(result.job) });
      case 'blocked': return sendError(res, 422, 'VIDEO_PROMPT_BLOCKED', result.reason === 'minor' ? 'Videos cannot include minors.' : 'This scene is too explicit to make into a video.');
      case 'limit': return sendError(res, 429, 'VIDEO_DAILY_LIMIT', 'You have reached today’s video limit.');
      case 'conflict': return sendError(res, 409, 'REQUEST_ID_CONFLICT', 'Use a new request ID.');
      case 'unsupported': return sendError(res, 400, 'VIDEO_OPTION_UNSUPPORTED', 'This model does not support that length or ratio.');
    }
  });

  router.get('/jobs/:id', rateLimitPerMinute(120), async (req, res) => {
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const job = await video.getJob(owner, String(req.params.id).slice(0, 64));
    if (!job) return sendError(res, 404, 'NOT_FOUND', 'Video not found.');
    return res.json({ job: toVideoJob(job) });
  });

  return router;
}

/** 캐릭터 대표 이미지를 업체가 받을 수 있는 전체 주소로 (상대 주소면 이 서버 기준) */
function imageUrlFor(req: Request, url: string | undefined): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//.test(url)) return url;
  const host = req.get('host');
  return host ? `${req.protocol}://${host}/${url.replace(/^\/+/, '')}` : undefined;
}
