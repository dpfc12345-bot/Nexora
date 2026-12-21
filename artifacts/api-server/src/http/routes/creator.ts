import { Router, type Request, type Response } from 'express';
import {
  CREATOR_MAX_CHARACTERS,
  creatorCharacterIdSchema,
  creatorEditRequestSchema,
  creatorPlotRequestSchema,
  creatorGenerateRequestSchema,
  creatorInterviewRequestSchema,
  creatorImageReadRequestSchema,
  creatorPreviewRequestSchema,
  creatorReportSchema,
  creatorSubmitSchema,
  restoreCreatorVersionSchema,
  saveCreatorCharacterSchema,
  type CreatorCharacter,
  type CreatorPreviewDebug,
  type CreatorStatsResponse,
} from '@nexora/shared';
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ownerKeyOf, parseData, toCreatorCharacter, toCreatorVersion, type CreatorStore } from '../../creator/store';
import { sheetBlockReason, type CreatorWriter } from '../../creator/writer';
import type { ConversationOrchestrator } from '../../conversation/orchestrator';
import { characterPersona, creativityOptions, creatorTurn, recentTextOf } from '../../conversation/persona/character';
import { pickLore } from '@nexora/prompt-rules';
import { publicCards, publishedCard, refreshPublished } from '../../creator/published';
import { appSettings } from '../../content/state';
import type { AssetUseStore } from '../../usage/store';
import { usageSummary } from '../../usage/summary';
import { canAttachUserWorld, isUserWorldId } from '../../worlds/cache';
import type { MemoryOwner } from '../../memory/store';
import { rateLimitPerMinute, sendError } from '../middleware';
import { ownerResolver, rejectCrossSite, type OwnerDeps } from '../owner';

export interface CreatorRouteDeps extends OwnerDeps {
  store: CreatorStore;
  /** 사용 기록 장부 (없으면 /usage 는 0 으로 답한다) */
  usage?: AssetUseStore;
  /** AI 제작 도우미 (사내 LLM). 없으면 /generate·/edit·/interview 는 503 */
  writer?: CreatorWriter;
  /** 미리보기 대화 (채팅과 같은 대화 엔진) */
  chat?: ConversationOrchestrator;
  /** 한 사람이 만들 수 있는 캐릭터 수 (없으면 어드민 운영 설정) */
  maxPerOwner?: number;
  /** 사용자가 대표 이미지로 고른 그림을 저장할 폴더 (/v1/files 로 서빙). 없으면 저장하지 않는다 */
  uploadsDir?: string;
}

/** 시트 하나를 쓰는 데 걸리는 최대 시간 (사내 LLM) */
const AI_TIMEOUT_MS = 90_000;

const list = <T>(items: (T | null)[]) => items.filter((x): x is T => x !== null);

/**
 * Creator Studio — 내가 만든 캐릭터 서버 저장 (회원 또는 게스트 체험 세션).
 * 계약: packages/shared/src/creator.ts
 */
/** 실제 이미지 파일인지 첫 바이트로 확인 */
const IMAGE_MAGIC: Record<string, (b: Buffer) => boolean> = {
  png: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  jpeg: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  webp: (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP',
};

export function creatorRouter({ store, usage, writer, chat, maxPerOwner: fixedMax, uploadsDir, ...ownerDeps }: CreatorRouteDeps): Router {
  const router = Router();
  const settings = () => appSettings().operations.creator;
  const limitOf = () => fixedMax ?? settings().maxCharacters ?? CREATOR_MAX_CHARACTERS;
  /** AI 작가 하루 사용량 (사람별, 24시간 창). 서버를 다시 켜면 0부터 — 비용 상한용 안전장치 */
  const aiUse = new Map<string, number[]>();
  const takeAiUse = (owner: MemoryOwner): boolean => {
    const key = `${owner.kind}:${owner.id}`;
    const since = Date.now() - 24 * 60 * 60 * 1000;
    const recent = (aiUse.get(key) ?? []).filter((t) => t > since);
    if (recent.length >= settings().aiDailyLimit) { aiUse.set(key, recent); return false; }
    recent.push(Date.now());
    aiUse.set(key, recent);
    if (aiUse.size > 20_000) for (const [k, v] of aiUse) if (!v.some((t) => t > since)) aiUse.delete(k);
    return true;
  };
  const { requireOwner } = ownerResolver(ownerDeps);
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  router.get('/characters', rateLimitPerMinute(60), async (req, res) => {
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const characters: CreatorCharacter[] = list((await store.list(owner)).map(toCreatorCharacter));
    return res.json({ characters, max: limitOf() });
  });

  router.put('/characters/:id', rateLimitPerMinute(60), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (rejectCrossSite(req, res)) return;
    const id = creatorCharacterIdSchema.safeParse(req.params.id);
    if (!id.success) return sendError(res, 400, 'INVALID_CHARACTER_ID', 'Use the character id made by the app.');
    const parsed = saveCreatorCharacterSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_CHARACTER', 'Check the required fields: name, age (19+) and personality.');
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const { data, publishing, note } = parsed.data;
    // 사용자가 만든 세계관은 내 것이거나 공개된 것만 붙일 수 있다
    if (isUserWorldId(data.worldId) && !canAttachUserWorld(data.worldId, owner.kind === 'user' ? owner.id : null)) {
      return sendError(res, 409, 'WORLD_NOT_AVAILABLE', 'This world is not available. Choose another world.');
    }
    const before = await store.get(owner, id.data);
    const maxPerOwner = limitOf();
    const saved = await store.save(owner, id.data, data, publishing, note, maxPerOwner);
    // 공개 중이던 캐릭터를 고치면 다시 심사 대기 → 공개 목록에서 바로 내린다
    if (saved.ok && before?.status === 'PUBLISHED') await refreshPublished(store);
    if (!saved.ok && saved.reason === 'LIMIT') return sendError(res, 409, 'CHARACTER_LIMIT', `You can keep up to ${maxPerOwner} characters.`);
    if (!saved.ok) return sendError(res, 409, 'CHARACTER_ID_TAKEN', 'This character id belongs to someone else.');
    return res.json({ character: toCreatorCharacter(saved.row) });
  });

  router.delete('/characters/:id', rateLimitPerMinute(30), async (req, res) => {
    if (rejectCrossSite(req, res)) return;
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const wasPublished = !!publishedCard(String(req.params.id));
    const removed = await store.remove(owner, String(req.params.id));
    if (removed && wasPublished) await refreshPublished(store);
    return res.json({ removed });
  });

  router.get('/characters/:id/versions', rateLimitPerMinute(30), async (req, res) => {
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const rows = await store.versions(owner, String(req.params.id));
    if (!rows) return sendError(res, 404, 'CHARACTER_NOT_FOUND', 'Character not found.');
    return res.json({ versions: list(rows.map(toCreatorVersion)) });
  });

  router.post('/characters/:id/restore', rateLimitPerMinute(20), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (rejectCrossSite(req, res)) return;
    const parsed = restoreCreatorVersionSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_VERSION', 'Send a version number.');
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const id = String(req.params.id);
    const rows = await store.versions(owner, id);
    const old = rows?.find((v) => v.version === parsed.data.version);
    const data = old ? parseData(old.data) : null;
    if (!data) return sendError(res, 404, 'VERSION_NOT_FOUND', 'That version is no longer kept.');
    const saved = await store.save(owner, id, data, undefined, `↺ v${parsed.data.version}`, limitOf());
    if (!saved.ok) return sendError(res, 409, 'CHARACTER_ID_TAKEN', 'This character id belongs to someone else.');
    return res.json({ character: toCreatorCharacter(saved.row) });
  });

  // ── 공개 신청·취소, 공개 목록 ──
  router.post('/characters/:id/submit', rateLimitPerMinute(10), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (rejectCrossSite(req, res)) return;
    const parsed = creatorSubmitSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_PUBLISHING', 'Choose who can see the character.');
    const owner = await requireOwner(req, res);
    if (!owner) return;
    // 공개는 회원만 (게스트 체험 세션은 며칠 뒤 사라지고, 신고·정산 대상이 없다)
    if (owner.kind !== 'user') return res.json({ blocked: 'login_required' });
    if (!settings().publishing) return res.json({ blocked: 'closed' });
    const row = await store.get(owner, String(req.params.id));
    const data = row ? parseData(row.data) : null;
    if (!row || !data) return sendError(res, 404, 'CHARACTER_NOT_FOUND', 'Save the character first.');
    if (!writer) return sendError(res, 503, 'CREATOR_AI_OFF', 'Publishing checks are not available right now.');
    const blocked = await withTimeout(req, res, (signal) => writer.screen(data, signal));
    if (res.headersSent || res.destroyed) return;
    if (blocked) return res.json({ blocked });
    const updated = await store.setStatus(owner, row.id, 'PENDING', parsed.data.publishing);
    if (!updated) return sendError(res, 404, 'CHARACTER_NOT_FOUND', 'Character not found.');
    if (row.status === 'PUBLISHED') await refreshPublished(store);
    return res.json({ character: toCreatorCharacter(updated) });
  });

  router.post('/characters/:id/unpublish', rateLimitPerMinute(10), async (req, res) => {
    if (rejectCrossSite(req, res)) return;
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const updated = await store.setStatus(owner, String(req.params.id), 'PRIVATE', { visibility: 'PRIVATE' });
    if (!updated) return sendError(res, 404, 'CHARACTER_NOT_FOUND', 'Character not found.');
    await refreshPublished(store);
    return res.json({ character: toCreatorCharacter(updated) });
  });

  router.get('/public', rateLimitPerMinute(60), (_req, res) => res.json({ characters: publicCards() }));
  router.get('/public/:id', rateLimitPerMinute(60), (req, res) => {
    const card = publishedCard(String(req.params.id));
    return card ? res.json({ character: card }) : sendError(res, 404, 'CHARACTER_NOT_FOUND', 'This character is not public.');
  });

  // ── 신고 · 리믹스 · 성과 ──
  /** 미성년자·실존 인물 신고가 이만큼 쌓이면 심사 전까지 공개 목록에서 내린다 */
  const SEVERE_HOLD_AT = 3;
  router.post('/public/:id/report', rateLimitPerMinute(10), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (rejectCrossSite(req, res)) return;
    const parsed = creatorReportSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_REPORT', 'Choose a reason.');
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const id = String(req.params.id);
    const out = await store.report(id, ownerKeyOf(owner), parsed.data.reason, parsed.data.details || null);
    if (out === 'missing') return sendError(res, 404, 'CHARACTER_NOT_FOUND', 'This character is not public.');
    if (out === 'ok' && (parsed.data.reason === 'minor' || parsed.data.reason === 'real_person') && (await store.severeOpenReports(id)) >= SEVERE_HOLD_AT) {
      if (await store.hold(id, 'Hidden after several reports — waiting for review.')) await refreshPublished(store);
    }
    return res.json({ ok: true, ...(out === 'already' ? { already: true } : {}) });
  });

  router.post('/public/:id/remix', rateLimitPerMinute(10), async (req, res) => {
    if (rejectCrossSite(req, res)) return;
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const newId = `my-${randomBytes(9).toString('hex')}`;
    const out = await store.remix(owner, String(req.params.id), newId, limitOf());
    if (!out.ok) return res.json({ blocked: out.reason === 'LIMIT' ? 'limit' : 'not_allowed' });
    await refreshPublished(store);
    return res.json({ character: toCreatorCharacter(out.row) });
  });

  router.get('/stats', rateLimitPerMinute(30), async (req, res) => {
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const rows = await store.stats(owner);
    const items = rows.map((r) => ({
      id: r.id, name: r.name, status: r.status as CreatorCharacter['status'],
      chats: r.chatCount ?? 0, chatters: r.chatterCount ?? 0, remixes: r.remixCount ?? 0, openReports: r.openReports,
      ...(r.remixOf ? { remixOf: { id: r.remixOf, name: r.remixOfName ?? '' } } : {}),
    }));
    const body: CreatorStatsResponse = {
      items,
      totals: items.reduce((t, i) => ({ chats: t.chats + i.chats, chatters: t.chatters + i.chatters, remixes: t.remixes + i.remixes }), { chats: 0, chatters: 0, remixes: 0 }),
    };
    return res.json(body);
  });

  // 사용 기록 장부 요약 (?days=30 · 0 이면 전체). 금액은 없다
  router.get('/usage', rateLimitPerMinute(30), async (req, res) => {
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const days = Math.min(365, Math.max(0, Math.trunc(Number(req.query.days ?? 30)) || 0));
    const [rows, counts] = await Promise.all([
      store.stats(owner),
      usage ? usage.countsForOwner(ownerKeyOf(owner), days ? new Date(Date.now() - days * 86_400_000) : undefined) : Promise.resolve([]),
    ]);
    res.json(usageSummary(rows.map((r) => ({ id: r.id, name: r.name })), counts, days));
  });

  // ── AI 제작 도우미 ──
  const withTimeout = async <T>(req: Request, res: Response, run: (signal: AbortSignal) => Promise<T>) => {
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), AI_TIMEOUT_MS);
    res.on('close', () => { if (!res.writableEnded) abort.abort(); });
    try {
      return await run(abort.signal);
    } catch (err) {
      console.error(`[creator] ${req.path} failed: ${err instanceof Error ? err.message : 'unknown'}`);
      if (!res.destroyed) sendError(res, 502, 'CREATOR_AI_FAILED', 'The writer could not finish right now. Please try again.');
      return undefined;
    } finally { clearTimeout(timeout); }
  };
  const ready = (req: Request, res: Response) => {
    if (!req.is('application/json')) { sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.'); return false; }
    if (rejectCrossSite(req, res)) return false;
    if (!writer || !settings().aiWriter) { sendError(res, 503, 'CREATOR_AI_OFF', 'The AI writer is not available.'); return false; }
    return true;
  };
  /** 주인 확인 + 하루 사용량 */
  const aiOwner = async (req: Request, res: Response) => {
    const owner = await requireOwner(req, res);
    if (!owner) return null;
    if (!takeAiUse(owner)) { sendError(res, 429, 'CREATOR_AI_DAILY_LIMIT', 'You have used the AI writer a lot today. Please try again tomorrow.'); return null; }
    return owner;
  };

  router.post('/generate', rateLimitPerMinute(6), async (req, res) => {
    if (!ready(req, res)) return;
    const parsed = creatorGenerateRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_IDEA', 'Describe the character in a sentence (up to 400 characters).');
    if (!(await aiOwner(req, res))) return;
    const out = await withTimeout(req, res, (signal) => writer!.generate(parsed.data, signal));
    if (out && !res.destroyed) return res.json(out);
  });

  router.post('/edit', rateLimitPerMinute(10), async (req, res) => {
    if (!ready(req, res)) return;
    const parsed = creatorEditRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_EDIT', 'Send the character and what to change.');
    if (!(await aiOwner(req, res))) return;
    const out = await withTimeout(req, res, (signal) => writer!.edit(parsed.data.data, parsed.data.request, parsed.data.locale, signal));
    if (out && !res.destroyed) return res.json(out);
  });

  router.post('/plot', rateLimitPerMinute(10), async (req, res) => {
    if (!ready(req, res)) return;
    const parsed = creatorPlotRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_PLOT', 'Send the character, the plot idea and 2–5 episodes.');
    if (!(await aiOwner(req, res))) return;
    const out = await withTimeout(req, res, (signal) => writer!.plot(parsed.data.data, parsed.data.request, parsed.data.episodes, parsed.data.locale, signal));
    if (out && !res.destroyed) return res.json(out);
  });

  router.post('/preview', rateLimitPerMinute(20), async (req, res) => {
    if (!req.is('application/json')) return sendError(res, 415, 'JSON_REQUIRED', 'Send this request as JSON.');
    if (rejectCrossSite(req, res)) return;
    if (!chat || !settings().aiWriter) return sendError(res, 503, 'CREATOR_AI_OFF', 'Preview is not available.');
    const parsed = creatorPreviewRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_PREVIEW', 'Send the character and the preview conversation.');
    const { data, messages, locale, scenarioId, creatorState } = parsed.data;
    if (messages.at(-1)?.role !== 'user') return sendError(res, 400, 'INVALID_PREVIEW', 'The last message must be yours.');
    const blocked = sheetBlockReason(data);
    if (blocked) return res.json({ blocked });
    if (!(await aiOwner(req, res))) return;
    const turn = creatorTurn(data, creatorState, messages, scenarioId);
    const persona = characterPersona('my-preview', locale, data, { worldAccess: 'own', recentText: recentTextOf(messages), ...(scenarioId ? { scenarioId } : {}), ...(turn ? { state: turn.lines } : {}) });
    const result = await withTimeout(req, res, (signal) => chat.chat(messages, {
      mode: 'caring', appLocale: locale ?? 'ko', arabicDialect: 'white', signal, ...creativityOptions(data),
      companionGender: data.gender === 'MALE' ? 'male' : 'female',
      ...(persona ? { character: persona } : {}),
    }));
    if (!result || res.headersSent || res.destroyed) return;
    if (!result.content.trim()) return res.json({ blocked: 'failed' });
    // 디버그 (창작자 설정만): 이번 답장에 들어간 키워드북·이벤트·값
    const used = pickLore(data.keywordBook, recentTextOf(messages));
    const debug: CreatorPreviewDebug = {
      lore: used.map((line) => line.slice(2, line.indexOf(':') > 0 ? line.indexOf(':') : undefined)),
      events: turn?.due ?? [],
      vars: turn?.state.vars ?? {},
      turns: turn?.state.turns ?? 0,
      ...(scenarioId ? { scenarioId } : {}),
      ended: turn?.ended ?? false,
      creativity: data.model?.creativity ?? 'normal',
    };
    return res.json({ reply: result.content, debug, ...(turn ? { creatorState: turn.state, ended: turn.ended } : {}) });
  });

  // 참고 이미지 읽기 (AI 작가 대화). 이미지는 저장하지 않는다. 본문 크기는 app.ts 에서 이 경로만 크게 받는다.
  router.post('/image-read', rateLimitPerMinute(6), async (req, res) => {
    if (!ready(req, res)) return;
    const parsed = creatorImageReadRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_IMAGE', 'Send a PNG, JPEG or WebP image (up to about 1 MB).');
    if (parsed.data.keep && !uploadsDir) return sendError(res, 503, 'CREATOR_IMAGE_STORE_OFF', 'Pictures cannot be saved right now.');
    if (!(await aiOwner(req, res))) return;
    const out = await withTimeout(req, res, (signal) => writer!.readImage(parsed.data.image, parsed.data.locale, signal));
    if (!out || res.destroyed) return;
    // 대표 이미지로 쓰기: 이번 요청에서 다시 검사해 통과한 '캐릭터 그림'만 저장한다 (검사 없이 저장하는 길은 없다)
    if (parsed.data.keep && 'kind' in out) {
      if (out.kind !== 'character') return res.json(out);
      const [, ext = '', b64 = ''] = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(parsed.data.image) ?? [];
      const bytes = Buffer.from(b64, 'base64');
      if (!bytes.length || bytes.length > 1_200_000 || !IMAGE_MAGIC[ext]?.(bytes)) return sendError(res, 415, 'INVALID_IMAGE', 'Send a PNG, JPEG or WebP image (up to about 1 MB).');
      const name = `usr-${Date.now().toString(36)}-${randomBytes(6).toString('hex')}.${ext === 'jpeg' ? 'jpg' : ext}`;
      await writeFile(path.join(uploadsDir!, name), bytes, { flag: 'wx' });
      return res.json({ ...out, imageUrl: `/v1/files/${name}` });
    }
    return res.json(out);
  });

  router.post('/interview', rateLimitPerMinute(20), async (req, res) => {
    if (!ready(req, res)) return;
    const parsed = creatorInterviewRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_INTERVIEW', 'Send the conversation so far.');
    if (!(await aiOwner(req, res))) return;
    const out = await withTimeout(req, res, (signal) => writer!.interview(parsed.data.messages, parsed.data.locale, signal));
    if (out && !res.destroyed) return res.json(out);
  });

  return router;
}
