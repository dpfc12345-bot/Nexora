import { createHash, randomBytes } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { CUSTOM_CHARACTER_PREFIX, GUEST_TRIAL_TTL_MS, chatMemoryRequestSchema, guestChatRequestSchema, publicCharacter, type GuestTrial } from '@nexora/shared';
import { readCookie, sessionTokenHash } from '../../auth/session';
import type { GuestDependencies } from '../../guest/dependencies';
import type { TrialRecord } from '../../guest/store';
import { findCharacter, guestTrialCap, publishedCharacters } from '../../content/state';
import { characterPersona, creativityOptions, creatorTurn, recentTextOf } from '../../conversation/persona/character';
import { notePublicChat, publishedSheet } from '../../creator/published';
import { rateLimitPerMinute, sendError } from '../middleware';
import type { MemoryService } from '../../memory/service';
import { memoryTurn } from '../../memory/turn';
import { playableWorldId } from '../../worlds/cache';
import { noteWorldUse } from '../../usage/ledger';

export const GUEST_COOKIE = 'justu_trial';
const hashToken = (token: string, secret: string) => sessionTokenHash(`guest:${token}`, secret);
const summary = (trial: TrialRecord): GuestTrial => ({
  limit: guestTrialCap(), used: trial.used,
  remaining: Math.max(0, guestTrialCap() - trial.used), expiresAt: trial.expiresAt.toISOString(),
});

/** 요청의 게스트 체험 세션 (쿠키). 없거나 만료됐으면 null */
export async function resolveGuestTrial(req: Request, { store, session }: Pick<GuestDependencies, 'store' | 'session'>): Promise<TrialRecord | null> {
  const token = readCookie(req, GUEST_COOKIE);
  if (!token) return null;
  const trial = await store.find(hashToken(token, session.secret));
  return trial && trial.expiresAt.getTime() > Date.now() ? trial : null;
}

/** memory: 장기 기억 RAG (게스트는 체험 세션 = 24시간 동안 기억한다) */
export function guestRouter({ store, session, chat }: GuestDependencies, memory?: MemoryService): Router {
  const router = Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const resolve = (req: Request) => resolveGuestTrial(req, { store, session });
  router.get('/characters', (_req, res) => res.json({ characters: publishedCharacters() }));
  router.get('/characters/:characterId', (req, res) => {
    const character = findCharacter(req.params.characterId);
    return character ? res.json({ character: publicCharacter(character) }) : sendError(res, 404, 'CHARACTER_NOT_FOUND', 'Character not found.');
  });
  router.get('/session', rateLimitPerMinute(120), async (req, res) => {
    let trial = await resolve(req);
    if (!trial) {
      const token = randomBytes(32).toString('base64url');
      trial = await store.create(hashToken(token, session.secret), new Date(Date.now() + GUEST_TRIAL_TTL_MS));
      res.append('Set-Cookie', [
        `${GUEST_COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Strict',
        `Max-Age=${GUEST_TRIAL_TTL_MS / 1000}`, ...(session.secure ? ['Secure'] : []),
      ].join('; '));
    }
    await store.recover(trial.id);
    const refreshed = await resolve(req);
    return res.json(summary(refreshed ?? trial));
  });
  /**
   * 비회원 장기 기억 메모 갱신. 체험 세션이 있어야 하고, 체험 답장 횟수는 쓰지 않는다
   * (분당 횟수 제한 + 앱은 대화가 길어질 때만 부른다).
   */
  router.post('/chat/memory', rateLimitPerMinute(10), async (req, res: Response) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (['cross-site', 'same-site'].includes(req.get('sec-fetch-site') ?? '')) {
      return sendError(res, 403, 'ORIGIN_REJECTED', 'Use the app’s same-origin API.');
    }
    const parsed = chatMemoryRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_MEMORY_REQUEST', 'Send a valid character and messages.');
    const trial = await resolve(req);
    if (!trial) return sendError(res, 401, 'TRIAL_SESSION_REQUIRED', 'Start a guest preview session first.');
    const body = parsed.data;
    const custom = body.characterId.startsWith(CUSTOM_CHARACTER_PREFIX) ? (body.customCharacter ?? publishedSheet(body.characterId)) : undefined;
    const persona = characterPersona(body.characterId, body.locale, custom, { worldAccess: body.customCharacter ? 'own' : 'public' });
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 30_000);
    res.on('close', () => { if (!res.writableEnded) abort.abort(); });
    try {
      const memory = await chat.updateMemory({
        ...(body.memory ? { previous: body.memory } : {}),
        messages: body.messages,
        characterName: persona?.name ?? 'the companion',
        lang: body.locale ?? 'en',
        ...(body.localTime ? { localTime: body.localTime } : {}),
        signal: abort.signal,
      });
      return res.json({ memory: memory || body.memory || '' });
    } catch {
      if (!res.destroyed) return sendError(res, 502, 'MEMORY_UNAVAILABLE', 'Memory could not be updated right now.');
    } finally { clearTimeout(timeout); }
  });
  /**
   * 채팅 리셋: 이 게스트가 이 캐릭터와 쌓은 장기 기억을 지운다 (대화 기록 자체는 기기에만 있다).
   *   DELETE /v1/guest/chat/memory?characterId=yuna
   */
  router.delete('/chat/memory', rateLimitPerMinute(10), async (req, res: Response) => {
    if (['cross-site', 'same-site'].includes(req.get('sec-fetch-site') ?? '')) {
      return sendError(res, 403, 'ORIGIN_REJECTED', 'Use the app’s same-origin API.');
    }
    const characterId = String(req.query.characterId ?? '');
    if (!/^[A-Za-z0-9_:-]{1,64}$/.test(characterId)) return sendError(res, 400, 'INVALID_CHARACTER', 'Choose a character.');
    const trial = await resolve(req);
    if (!trial) return sendError(res, 401, 'TRIAL_SESSION_REQUIRED', 'Start a guest preview session first.');
    const removed = memory ? await memory.store.removeAll({ kind: 'guest', id: trial.id }, characterId) : 0;
    return res.json({ removed });
  });
  router.post('/chat', rateLimitPerMinute(60), async (req, res: Response) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (['cross-site', 'same-site'].includes(req.get('sec-fetch-site') ?? '')) {
      return sendError(res, 403, 'ORIGIN_REJECTED', 'Use the app’s same-origin API.');
    }
    // Application/json + same-origin checks prevent cross-site cookie spending.
    const origin = req.get('origin');
    const referer = req.get('referer');
    if (origin && referer) {
      try {
        if (new URL(origin).origin !== new URL(referer).origin) return sendError(res, 403, 'ORIGIN_REJECTED', 'Request origin rejected.');
      } catch { return sendError(res, 403, 'ORIGIN_REJECTED', 'Request origin rejected.'); }
    }
    const parsed = guestChatRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_TRIAL_MESSAGE', 'Send a valid character, request ID and conversation.');
    const body = parsed.data;
    // 카탈로그 캐릭터, 스튜디오에서 직접 만든 캐릭터('my-' + customCharacter), 또는 승인된 공개 캐릭터(서버가 저장된 설정으로)
    const custom = body.characterId.startsWith(CUSTOM_CHARACTER_PREFIX) ? (body.customCharacter ?? publishedSheet(body.characterId)) : undefined;
    const character = custom ? { id: body.characterId, gender: custom.gender } : findCharacter(body.characterId);
    if (!character) return sendError(res, 404, 'CHARACTER_NOT_FOUND', 'Character not found.');
    // 레고식 조립: 채팅방에서 고른 세계관 (게스트는 기본 세계관과 공개된 세계관만)
    const playWorld = playableWorldId(body.worldId, null);
    const creator = creatorTurn(custom, body.creatorState, body.messages, body.scenarioId);
    const persona = characterPersona(character.id, body.locale, custom, { worldAccess: body.customCharacter ? 'own' : 'public', ...(playWorld ? { worldId: playWorld } : {}), recentText: recentTextOf(body.messages), ...(body.scenarioId ? { scenarioId: body.scenarioId } : {}), ...(creator ? { state: creator.lines } : {}) });
    const withState = creator ? { creatorState: creator.state } : {};
    if (body.messages.at(-1)?.role !== 'user') {
      return sendError(res, 400, 'INVALID_TRIAL_MESSAGE', 'The last message must be yours. System messages are not accepted.');
    }
    let trial = await resolve(req);
    if (!trial) return sendError(res, 401, 'TRIAL_SESSION_REQUIRED', 'Start a guest preview session first.');
    await store.recover(trial.id);
    const requestHash = createHash('sha256').update(JSON.stringify({ characterId: body.characterId, messages: body.messages, locale: body.locale, customCharacter: body.customCharacter })).digest('hex');
    const reservation = await store.reserve(trial.id, body.requestId, requestHash);
    if (reservation.kind === 'exhausted') return sendError(res, 403, 'TRIAL_LIMIT_REACHED', 'Your free preview is complete. Create an account to continue.');
    if (reservation.kind === 'existing') {
      if (reservation.request.requestHash !== requestHash) return sendError(res, 409, 'TRIAL_REQUEST_CONFLICT', 'Use the original request when retrying.');
      if (!reservation.request.reply) return sendError(res, 409, 'TRIAL_REQUEST_PENDING', 'This reply is still being prepared. Please retry shortly.');
      trial = await resolve(req) ?? trial;
      return res.json({ reply: reservation.request.reply, trial: summary(trial), ...withState });
    }
    if (custom && !body.customCharacter) notePublicChat(body.characterId, `guest:${trial.id}`);
    noteWorldUse('CHAT_REPLY', `guest:${trial.id}`, playWorld, body.characterId);
    const turn = memory
      ? memoryTurn(memory, {
          owner: { kind: 'guest', id: trial.id },
          characterId: body.characterId,
          characterName: persona?.name ?? body.characterId,
          ...(body.locale ? { locale: body.locale } : {}),
          messages: body.messages,
          ...(body.timing?.localTime ? { localTime: body.timing.localTime } : {}),
        })
      : null;
    const recalled = turn ? await turn.recall() : '';
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 30_000);
    res.on('close', () => { if (!res.writableEnded) abort.abort(); });
    try {
      const result = await chat.chat(body.messages, {
        mode: 'caring', appLocale: body.locale, arabicDialect: 'white', signal: abort.signal, ...creativityOptions(custom),
        companionGender: character.gender === 'MALE' ? 'male' : 'female',
        // 캐릭터 카탈로그의 성격·세계관으로 대화한다.
        ...(persona ? { character: persona } : {}),
        // 장기 기억 메모와 시간 감각 (체험 요청 중복 확인 해시에는 넣지 않는다)
        ...(body.memory ? { memory: body.memory } : {}),
        ...(recalled ? { recalled } : {}),
        ...(body.timing ? { timing: body.timing } : {}),
      });
      if (abort.signal.aborted || !result.content.trim()) throw new Error('No completed reply');
      await store.complete(reservation.request.id, result.content);
      turn?.learnAfter(result.content);
      trial = await resolve(req) ?? trial;
      return res.json({ reply: result.content, trial: summary(trial), ...withState });
    } catch {
      await store.release(reservation.request.id, trial.id);
      if (!res.destroyed) return sendError(res, 502, 'TRIAL_REPLY_UNAVAILABLE', 'The preview reply could not be completed. Retry without using another reply.');
    } finally { clearTimeout(timeout); }
  });
  return router;
}
