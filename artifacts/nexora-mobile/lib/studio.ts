import type {
  CreatorEditResponse,
  CreatorPlotResponse,
  CreatorGenerateRequest,
  CreatorGenerateResponse,
  CreatorImageReadResponse,
  CreatorInterviewResponse,
  CreatorMode,
  CreatorPreviewResponse,
  CreatorState,
  CustomCharacter,
} from '@nexora/shared';
import { ApiError, apiRequest } from '@/lib/query-client';

/**
 * Creator Studio 도우미: 화면 사이 초안 전달, 캐릭터 카드 가져오기·내보내기, AI 제작 API.
 */

export type SheetDraft = Partial<CustomCharacter>;

// 화면 사이에 넘기는 초안 (주소에 넣기엔 크다). 한 번 꺼내면 비운다.
let pending: SheetDraft | null = null;
export const setStudioDraft = (d: SheetDraft) => { pending = d; };
export const takeStudioDraft = () => { const d = pending; pending = null; return d; };

const text = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, n) : undefined);

/** 우리 형식 + 널리 쓰이는 캐릭터 카드(V1·V2)를 시트 초안으로. 나이는 사용자가 꼭 확인한다 (19세 이상). */
export function importCard(raw: string): SheetDraft | null {
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return null; }
  if (!json || typeof json !== 'object') return null;
  const o = json as Record<string, unknown>;
  if (o.format === 'nexora-character' && o.data && typeof o.data === 'object') {
    const { imageUrl: _drop, ...rest } = o.data as Record<string, unknown>;
    return rest as SheetDraft;
  }
  const d = (o.spec === 'chara_card_v2' || o.spec === 'chara_card_v3') && o.data && typeof o.data === 'object' ? (o.data as Record<string, unknown>) : o;
  const name = text(d.name, 30);
  if (!name) return null;
  const examples = typeof d.mes_example === 'string'
    ? d.mes_example.split('\n').map((l) => l.replace(/^\s*\{\{char\}\}\s*:\s*/i, '').trim()).filter((l) => l && !/^<START>|\{\{user\}\}/i.test(l)).slice(0, 5).map((l) => l.slice(0, 150))
    : [];
  const swap = (v: string | undefined) => v?.replace(/\{\{char\}\}/gi, name).replace(/\{\{user\}\}/gi, 'you');
  const personality = swap(text(d.personality, 300)) ?? swap(text(d.description, 300));
  return {
    name,
    ...(personality ? { personality } : {}),
    ...(swap(text(d.description, 500)) ? { bio: swap(text(d.description, 500))! } : {}),
    ...(swap(text(d.scenario, 400)) ? { scenarios: [{ id: 'imported', title: name, setting: swap(text(d.scenario, 400))! }] } : {}),
    ...(swap(text(d.first_mes, 400)) ? { openingLine: swap(text(d.first_mes, 400))! } : {}),
    ...(examples.length ? { sampleLines: examples.map((l) => swap(l)!) } : {}),
    ...(Array.isArray(d.tags) ? { tags: d.tags.map((t) => text(t, 20)).filter((t): t is string => !!t).slice(0, 8) } : {}),
    mode: 'advanced',
  };
}

/** 내 캐릭터 카드 (JSON). 이미지 주소는 빼고 외모 설명은 남긴다. */
export function exportCard(sheet: CustomCharacter) {
  const { imageUrl: _drop, portrait: _p, ...data } = sheet;
  return JSON.stringify({ format: 'nexora-character', version: 1, data }, null, 2);
}

export type StudioError = 'minor' | 'real_person' | 'failed' | 'network' | 'limit' | 'off';
export class StudioBlocked extends Error {
  constructor(public reason: StudioError) { super(reason); }
}

const unwrap = <R extends object>(res: R): Exclude<R, { blocked: unknown }> => {
  if ('blocked' in res) throw new StudioBlocked((res as { blocked: StudioError }).blocked);
  return res as Exclude<R, { blocked: unknown }>;
};
const call = async <T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> => {
  try {
    return await apiRequest<T>(path, { method: 'POST', body: JSON.stringify(body), ...(signal ? { signal } : {}) });
  } catch (e) {
    if (e instanceof StudioBlocked) throw e;
    if (e instanceof ApiError && e.code === 'CREATOR_AI_DAILY_LIMIT') throw new StudioBlocked('limit');
    if (e instanceof ApiError && e.code === 'CREATOR_AI_OFF') throw new StudioBlocked('off');
    throw new StudioBlocked('network');
  }
};

export async function aiGenerate(req: CreatorGenerateRequest, signal?: AbortSignal) {
  return unwrap(await call<CreatorGenerateResponse>('/v1/creator/generate', req, signal)).data;
}
export async function aiEdit(data: CustomCharacter, request: string, locale: string, signal?: AbortSignal) {
  return unwrap(await call<CreatorEditResponse>('/v1/creator/edit', { data, request, locale }, signal));
}
/** AI로 에피소드 플롯 짜기 (사내 LLM, AI 작가 하루 사용량에 포함) */
export async function aiPlot(data: CustomCharacter, request: string, episodes: number, locale: string, signal?: AbortSignal) {
  return unwrap(await call<CreatorPlotResponse>('/v1/creator/plot', { data, request, episodes, locale }, signal));
}
export async function aiInterview(messages: { role: 'user' | 'assistant'; content: string }[], locale: string, signal?: AbortSignal) {
  return unwrap(await call<CreatorInterviewResponse>('/v1/creator/interview', { messages, locale }, signal));
}

/** 참고 이미지 읽기 (서버에 저장하지 않음). 실제 사람 사진·미성년으로 보이면 StudioBlocked */
export async function aiReadImage(image: string, locale: string, signal?: AbortSignal, keep = false) {
  return unwrap(await call<CreatorImageReadResponse>('/v1/creator/image-read', { image, locale, ...(keep ? { keep: true } : {}) }, signal));
}

/** 저장하지 않은 시트로 몇 마디 주고받기 (기록 안 남음, AI 작가 하루 사용량에 포함) */
export async function aiPreview(req: { data: CustomCharacter; messages: { role: 'user' | 'assistant'; content: string }[]; locale: string; scenarioId?: string; creatorState?: CreatorState }, signal?: AbortSignal) {
  return unwrap(await call<CreatorPreviewResponse>('/v1/creator/preview', req, signal));
}

/** 어드민이 켜 둔 모드 중 하나 (원하는 모드가 꺼져 있으면 켜진 첫 모드) */
export function allowedMode(modes: Record<CreatorMode, boolean>, want: CreatorMode | undefined): CreatorMode {
  if (want && modes[want]) return want;
  return (['beginner', 'advanced', 'professional'] as const).find((m) => modes[m]) ?? 'beginner';
}
