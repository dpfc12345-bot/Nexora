import { Prisma, type PrismaClient } from '@nexora/db';
import type { VideoJob, VideoJobStatus, VideoModelId, VideoAspectRatio, VideoResolution, VideoScene, VideoStoryClip } from '@nexora/shared';
import { videoSceneSchema } from '@nexora/shared';
import { ownerWhere, type MemoryOwner } from '../memory/store';

/** 영상 작업 주인: 회원 또는 게스트 체험 세션 (기억과 같은 규칙) */
export type VideoOwner = MemoryOwner;

export interface VideoJobRow {
  id: string;
  requestId: string;
  userId: string | null;
  guestTrialId: string | null;
  characterId: string;
  model: string;
  provider: string;
  providerModel: string;
  status: string;
  prompt: string;
  negativePrompt: string | null;
  durationSec: number;
  aspectRatio: string;
  resolution: string | null;
  imageUrl: string | null;
  providerJobId: string | null;
  resultUrl: string | null;
  /** 정리된 장면 (videoSceneSchema JSON) · 사용자가 본 장면 글 · 마지막 장면 그림 */
  scene?: unknown;
  sceneText?: string | null;
  lastFrameUrl?: string | null;
  /** 끝 2초 스크린샷 후보 (JSON 배열) */
  frameUrls?: unknown;
  /** 고른 스크린샷의 끝 상태 글 */
  endState?: string | null;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewVideoJob = Pick<VideoJobRow, 'requestId' | 'characterId' | 'model' | 'provider' | 'providerModel' | 'prompt' | 'durationSec' | 'aspectRatio'> &
  Partial<Pick<VideoJobRow, 'negativePrompt' | 'imageUrl' | 'status' | 'error' | 'resolution' | 'sceneText'>> & { scene?: VideoScene };

export type VideoJobPatch = Partial<Pick<VideoJobRow, 'status' | 'providerJobId' | 'resultUrl' | 'error' | 'lastFrameUrl' | 'endState'>> & { frameUrls?: string[] };

export interface VideoJobStore {
  findByRequestId(requestId: string): Promise<VideoJobRow | null>;
  get(owner: VideoOwner, id: string): Promise<VideoJobRow | null>;
  create(owner: VideoOwner, job: NewVideoJob): Promise<VideoJobRow>;
  update(id: string, patch: VideoJobPatch): Promise<VideoJobRow>;
  /** 영상 기억: 이 사람이 이 캐릭터와 만든 완성 영상 (장면이 저장된 것만, 오래된 것부터, 최근 take 개) */
  story(owner: VideoOwner, characterId: string, take: number): Promise<VideoJobRow[]>;
  /** 실패·차단을 뺀, 이 시각 이후 만든 작업 수 (하루 한도용) */
  countSince(owner: VideoOwner, since: Date): Promise<number>;
}

export const isOwnedBy = (row: VideoJobRow, owner: VideoOwner) =>
  owner.kind === 'user' ? row.userId === owner.id : row.guestTrialId === owner.id;

export const TERMINAL_STATUSES: VideoJobStatus[] = ['SUCCEEDED', 'FAILED', 'BLOCKED'];

export const toVideoJob = (r: VideoJobRow): VideoJob => ({
  id: r.id,
  characterId: r.characterId,
  model: r.model as VideoModelId,
  provider: r.provider,
  status: r.status as VideoJobStatus,
  // 최종 프롬프트(품질 규칙 포함)는 서버 노하우라 앱에 돌려주지 않는다 (DB 에만 남긴다)
  durationSec: r.durationSec,
  aspectRatio: r.aspectRatio as VideoAspectRatio,
  resolution: (r.resolution ?? null) as VideoResolution | null,
  url: r.resultUrl,
  error: r.error,
  createdAt: r.createdAt.toISOString(),
  ...(r.lastFrameUrl ? { lastFrameUrl: r.lastFrameUrl } : {}),
  ...(frameList(r).length ? { frames: frameList(r) } : {}),
});

/** 저장된 스크린샷 후보 목록 (깨졌으면 빈 배열) */
export const frameList = (r: Pick<VideoJobRow, 'frameUrls'>): string[] =>
  Array.isArray(r.frameUrls) ? r.frameUrls.filter((u): u is string => typeof u === 'string' && /^\/v1\/files\/[A-Za-z0-9._-]+\.jpg$/.test(u)).slice(0, 8) : [];

/** 저장된 장면 → 영상 기억 한 편 (장면이 없거나 깨졌으면 null) */
export function toStoryClip(r: VideoJobRow): VideoStoryClip | null {
  const parsed = videoSceneSchema.safeParse(r.scene);
  if (!parsed.success || !r.resultUrl) return null;
  const scene = parsed.data;
  const last = scene.shots[scene.shots.length - 1];
  return {
    id: r.id, createdAt: r.createdAt.toISOString(), model: r.model as VideoModelId, url: r.resultUrl, aspectRatio: r.aspectRatio as VideoAspectRatio,
    title: scene.title,
    cast: scene.characters.map((c) => ({ name: c.name, who: c.who, appearance: c.appearance })),
    continuity: { title: scene.title.slice(0, 120), setting: scene.setting.slice(0, 300), time: scene.time.slice(0, 80), lighting: scene.lighting.slice(0, 120), ending: `${last?.action ?? ''}${last?.line ? ` ("${last.line}")` : ''}`.slice(0, 400) },
    ...(r.lastFrameUrl ? { lastFrameUrl: r.lastFrameUrl } : {}),
    ...(frameList(r).length ? { frames: frameList(r) } : {}),
  };
}

export function createVideoJobStore(db: PrismaClient): VideoJobStore {
  const ownerData = (owner: VideoOwner) => (owner.kind === 'user' ? { userId: owner.id } : { guestTrialId: owner.id });
  return {
    findByRequestId: (requestId) => db.videoJob.findUnique({ where: { requestId } }),
    get: (owner, id) => db.videoJob.findFirst({ where: { id, ...ownerWhere(owner) } }),
    create: (owner, job) => db.videoJob.create({ data: { ...job, ...ownerData(owner) } }),
    update: (id, patch) => db.videoJob.update({ where: { id }, data: patch }),
    story: async (owner, characterId, take) =>
      (await db.videoJob.findMany({ where: { ...ownerWhere(owner), characterId, status: 'SUCCEEDED', NOT: { scene: { equals: Prisma.DbNull } } }, orderBy: { createdAt: 'desc' }, take })).reverse(),
    countSince: (owner, since) =>
      db.videoJob.count({ where: { ...ownerWhere(owner), createdAt: { gte: since }, status: { notIn: ['FAILED', 'BLOCKED'] } } }),
  };
}

/** 테스트용 */
export function createInMemoryVideoJobStore(): VideoJobStore {
  const rows = new Map<string, VideoJobRow>();
  let seq = 0;
  return {
    async findByRequestId(requestId) {
      return [...rows.values()].find((r) => r.requestId === requestId) ?? null;
    },
    async get(owner, id) {
      const r = rows.get(id);
      return r && isOwnedBy(r, owner) ? r : null;
    },
    async create(owner, job) {
      const now = new Date();
      const row: VideoJobRow = {
        id: `vj${++seq}`, status: 'QUEUED', negativePrompt: null, resolution: null, imageUrl: null, providerJobId: null, resultUrl: null, error: null,
        userId: owner.kind === 'user' ? owner.id : null, guestTrialId: owner.kind === 'guest' ? owner.id : null,
        createdAt: now, updatedAt: now, ...job,
      } as VideoJobRow;
      rows.set(row.id, row);
      return row;
    },
    async update(id, patch) {
      const row = { ...rows.get(id)!, ...patch, updatedAt: new Date() };
      rows.set(id, row);
      return row;
    },
    async story(owner, characterId, take) {
      return [...rows.values()].filter((r) => isOwnedBy(r, owner) && r.characterId === characterId && r.status === 'SUCCEEDED' && r.scene != null).slice(-take);
    },
    async countSince(owner, since) {
      return [...rows.values()].filter((r) => isOwnedBy(r, owner) && r.createdAt >= since && !['FAILED', 'BLOCKED'].includes(r.status)).length;
    },
  };
}
