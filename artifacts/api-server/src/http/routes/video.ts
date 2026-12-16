import { Router, type Request, type Response } from 'express';
import { CUSTOM_CHARACTER_PREFIX, videoDraftRequestSchema, videoFormatRequestSchema, videoIdeasRequestSchema, videoJobRequestSchema, type VideoModelsResponse } from '@nexora/shared';
import type { AuthDependencies } from '../../auth/dependencies';
import { resolveSession } from '../../auth/session';
import type { GuestDependencies } from '../../guest/dependencies';
import { findCharacter } from '../../content/state';
import { characterPersona } from '../../conversation/persona/character';
import { mockVideoSvg } from '../../video/provider';
import { PORTRAIT_FILES, portraitPath } from '../../video/portraits';
import { PORTRAIT_LOOKS } from '../../video/portrait-looks';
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

  // 기본 캐릭터 대표 이미지 (앱에 들어 있는 그림) — 영상 업체가 참조 이미지로 받아 간다
  router.get('/ref/:file', (req, res) => {
    const m = /^([a-z0-9-]{1,40})\.(png|webp)$/.exec(String(req.params.file));
    const file = m && PORTRAIT_FILES[m[1]!]?.endsWith(`.${m[2]}`) ? portraitPath(m[1]!) : undefined;
    if (!file) return sendError(res, 404, 'NOT_FOUND', 'Not found');
    res.set('X-Content-Type-Options', 'nosniff').set('Cross-Origin-Resource-Policy', 'cross-origin');
    return res.sendFile(file, { maxAge: '1d', dotfiles: 'deny' });
  });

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
    const body: VideoModelsResponse = { provider: video.providerName, models: video.models(), remainingToday: await video.remainingToday(owner), ...(video.unlimited ? { unlimited: true } : {}) };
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
    const registered = body.characterId.startsWith(CUSTOM_CHARACTER_PREFIX) ? undefined : findCharacter(body.characterId);
    const visualStyle = registered?.visualStyle;
    // 기본 캐릭터: 대표 이미지에 보이는 머리색·길이·의상을 글로도 고정 (관리자가 다른 사진을 올렸으면 쓰지 않는다)
    const look = custom?.lookPrompt ?? (registered && !registered.imageUrl ? PORTRAIT_LOOKS[registered.portrait] : undefined);
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), DRAFT_TIMEOUT_MS);
    res.on('close', () => { if (!res.writableEnded) abort.abort(); });
    try {
      const draft = await video.draft({
        character: persona,
        ...(visualStyle ? { visualStyle } : {}),
        ...(look ? { look } : {}),
        model: body.model,
        messages: body.messages,
        ...(body.memory ? { memory: body.memory } : {}),
        ...(body.focus ? { focus: body.focus } : {}),
        ...(body.locale ? { locale: body.locale } : {}),
        ...(body.durationSec ? { durationSec: body.durationSec } : {}),
        ...(body.cast?.length ? { cast: body.cast } : {}),
        referenceImage: !!referenceFor(req, registered),
      }, abort.signal);
      return res.json(draft);
    } catch (err) {
      console.error(`[video] draft failed: ${err instanceof Error ? err.message : 'unknown'}`);
      if (!res.destroyed) return sendError(res, 502, 'VIDEO_DRAFT_FAILED', 'The scene could not be prepared right now.');
    } finally { clearTimeout(timeout); }
  });

  // 사용자가 고친 장면 → 프롬프트 (LLM·업체 호출 없음, 비용 0)
  router.post('/format', rateLimitPerMinute(30), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (crossSite(req, res)) return;
    const parsed = videoFormatRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_VIDEO_SCENE', 'Send a model and a scene.');
    if (!(await requireOwner(req, res))) return;
    return res.json(video.format(parsed.data.model, parsed.data.scene));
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
    // 참조 이미지·허용 이름은 서버에 등록된 캐릭터에서만 가져온다 (앱이 보낸 이미지·스튜디오 사진은 쓰지 않는다)
    const registered = body.characterId.startsWith(CUSTOM_CHARACTER_PREFIX) ? undefined : findCharacter(body.characterId);
    const ref = referenceFor(req, registered);
    const fictionalNames = registered ? characterNames(registered) : [];
    const result = await video.createJob(owner, {
      requestId: body.requestId,
      characterId: body.characterId,
      model: body.model,
      prompt: body.prompt,
      durationSec: body.durationSec,
      aspectRatio: body.aspectRatio,
      ...(body.resolution ? { resolution: body.resolution } : {}),
      ...(body.negativePrompt ? { negativePrompt: body.negativePrompt } : {}),
      ...(ref ? { imageUrl: ref.url, ...(ref.path ? { imagePath: ref.path } : {}) } : {}),
      fictionalNames,
    });
    switch (result.kind) {
      case 'ok': return res.status(201).json({ job: toVideoJob(result.job) });
      case 'blocked':
        if (result.reason === 'real_person') return sendError(res, 422, 'VIDEO_REAL_PERSON_BLOCKED', 'Videos cannot show real people or lookalikes.');
        return sendError(res, 422, 'VIDEO_PROMPT_BLOCKED', result.reason === 'minor' ? 'Videos cannot include minors.' : 'This scene cannot be made into a video.');
      case 'check_failed': return sendError(res, 503, 'VIDEO_CHECK_UNAVAILABLE', 'The prompt could not be checked right now. Try again.');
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

type Registered = NonNullable<ReturnType<typeof findCharacter>>;

/** 우리 캐릭터 이름 (모든 언어) — 실존 인물 검사에서 가상 인물로 인정 */
function characterNames(c: Registered): string[] {
  const names = new Set<string>([c.name]);
  for (const v of Object.values(c as unknown as Record<string, unknown>)) {
    if (v && typeof v === 'object' && typeof (v as { name?: unknown }).name === 'string') names.add((v as { name: string }).name);
  }
  return [...names];
}

/** 참조 이미지: 어드민이 올린 대표 이미지 → 없으면 앱 기본 그림. 둘 다 없으면 이미지 없이 만든다 */
function referenceFor(req: Request, c: Registered | undefined): { url: string; path?: string } | undefined {
  if (!c) return undefined;
  const uploaded = imageUrlFor(req, c.imageUrl);
  if (uploaded) return { url: uploaded };
  const file = portraitPath(c.portrait);
  const url = file ? imageUrlFor(req, `/v1/video/ref/${c.portrait}${file.slice(file.lastIndexOf('.'))}`) : undefined;
  return url ? { url, path: file } : undefined;
}

/** 캐릭터 대표 이미지를 업체가 받을 수 있는 전체 주소로 (상대 주소면 이 서버 기준) */
function imageUrlFor(req: Request, url: string | undefined): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//.test(url)) return url;
  const host = req.get('host');
  return host ? `${req.protocol}://${host}/${url.replace(/^\/+/, '')}` : undefined;
}
