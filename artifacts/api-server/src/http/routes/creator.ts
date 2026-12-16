import { Router } from 'express';
import {
  CREATOR_MAX_CHARACTERS,
  creatorCharacterIdSchema,
  restoreCreatorVersionSchema,
  saveCreatorCharacterSchema,
  type CreatorCharacter,
} from '@nexora/shared';
import { parseData, toCreatorCharacter, toCreatorVersion, type CreatorStore } from '../../creator/store';
import { rateLimitPerMinute, sendError } from '../middleware';
import { ownerResolver, rejectCrossSite, type OwnerDeps } from '../owner';

export interface CreatorRouteDeps extends OwnerDeps {
  store: CreatorStore;
  /** 한 사람이 만들 수 있는 캐릭터 수 (기본 50) */
  maxPerOwner?: number;
}

const list = <T>(items: (T | null)[]) => items.filter((x): x is T => x !== null);

/**
 * Creator Studio — 내가 만든 캐릭터 서버 저장 (회원 또는 게스트 체험 세션).
 * 계약: packages/shared/src/creator.ts
 */
export function creatorRouter({ store, maxPerOwner = CREATOR_MAX_CHARACTERS, ...ownerDeps }: CreatorRouteDeps): Router {
  const router = Router();
  const { requireOwner } = ownerResolver(ownerDeps);
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  router.get('/characters', rateLimitPerMinute(60), async (req, res) => {
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const characters: CreatorCharacter[] = list((await store.list(owner)).map(toCreatorCharacter));
    return res.json({ characters, max: maxPerOwner });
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
    const saved = await store.save(owner, id.data, data, publishing, note, maxPerOwner);
    if (!saved.ok && saved.reason === 'LIMIT') return sendError(res, 409, 'CHARACTER_LIMIT', `You can keep up to ${maxPerOwner} characters.`);
    if (!saved.ok) return sendError(res, 409, 'CHARACTER_ID_TAKEN', 'This character id belongs to someone else.');
    return res.json({ character: toCreatorCharacter(saved.row) });
  });

  router.delete('/characters/:id', rateLimitPerMinute(30), async (req, res) => {
    if (rejectCrossSite(req, res)) return;
    const owner = await requireOwner(req, res);
    if (!owner) return;
    const removed = await store.remove(owner, String(req.params.id));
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
    const saved = await store.save(owner, id, data, undefined, `↺ v${parsed.data.version}`, maxPerOwner);
    if (!saved.ok) return sendError(res, 409, 'CHARACTER_ID_TAKEN', 'This character id belongs to someone else.');
    return res.json({ character: toCreatorCharacter(saved.row) });
  });

  return router;
}
