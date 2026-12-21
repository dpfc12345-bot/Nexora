import { USER_WORLD_LIMITS, userWorldSchema, type UserWorld, type UserWorldDraftRequest, type UserWorldDraftResponse } from '@nexora/shared';
import { WORLD_DRAFT_PARTS, worldWriterMessages } from '@nexora/prompt-rules';
import type { LlmAdapter } from '../ai/types';
import { inputBlockReason, readJsonObject } from '../creator/writer';
import { checkRealPerson } from '../video/realperson';

/**
 * 세계관 AI 초안 (사내 LLM). 규칙 문구는 @nexora/prompt-rules (creator/world-writer.ts).
 * LLM 답은 그대로 믿지 않는다: 항목마다 길이·개수를 자르고 스키마로 다시 검사한 뒤 미성년·실존 인물 검사를 한 번 더 한다.
 * 사용자가 이미 쓴 칸(keep)은 AI 답과 상관없이 그대로 둔다.
 */

/** 세계관에 쓴 글 전부 (미성년·실존 인물 검사용) */
export const worldText = (w: Partial<UserWorld>) =>
  [
    w.name, w.genre, w.tagline, w.tone, w.era, w.place, w.premise, w.history, w.powers, w.society, w.narration,
    ...(w.rules ?? []), ...(w.hooks ?? []), ...(w.avoid ?? []),
    ...(w.groups ?? []).flatMap((g) => [g.name, g.about]),
    ...(w.places ?? []).flatMap((p) => [p.name, p.about]),
    ...(w.terms ?? []).flatMap((t) => [t.word, t.meaning]),
  ].filter(Boolean).join('\n');

const oneLine = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, n) : undefined);
const block = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n) : undefined);
/** 글 목록. 모델이 줄마다 {"rule": "…"} 처럼 감싸 보내기도 해서, 객체면 첫 글 값을 쓴다 */
const lines = (v: unknown, count: number, n: number) =>
  Array.isArray(v)
    ? v.map((x) => oneLine(x && typeof x === 'object' ? Object.values(x as Record<string, unknown>).find((y) => typeof y === 'string') : x, n)).filter((x): x is string => !!x).slice(0, count)
    : undefined;
const pairs = <A extends string, B extends string>(v: unknown, a: A, b: B, count: number, na: number, nb: number) =>
  Array.isArray(v)
    ? v.map((x) => {
      const o = x && typeof x === 'object' ? (x as Record<string, unknown>) : {};
      const ka = oneLine(o[a], na); const kb = oneLine(o[b], nb);
      return ka && kb ? ({ [a]: ka, [b]: kb } as Record<A | B, string>) : null;
    }).filter((x): x is Record<A | B, string> => !!x).slice(0, count)
    : undefined;

/** LLM JSON → 세계관 후보 (잘리고 형식이 맞지 않는 항목은 버림) */
export function sanitizeWorld(raw: Record<string, unknown>): Partial<UserWorld> {
  const out: Record<string, unknown> = {
    name: oneLine(raw.name, 30), genre: oneLine(raw.genre, 30), tagline: oneLine(raw.tagline, 80), tone: oneLine(raw.tone, 80), era: oneLine(raw.era, 120),
    place: block(raw.place, 300), history: block(raw.history, 800), powers: block(raw.powers, 600), society: block(raw.society, 600),
    premise: block(raw.premise, 600), narration: block(raw.narration, 300),
    places: pairs(raw.places, 'name', 'about', USER_WORLD_LIMITS.places, 30, 200),
    groups: pairs(raw.groups, 'name', 'about', USER_WORLD_LIMITS.groups, 30, 160),
    terms: pairs(raw.terms, 'word', 'meaning', USER_WORLD_LIMITS.terms, 30, 200),
    hooks: lines(raw.hooks, USER_WORLD_LIMITS.hooks, 160),
    rules: lines(raw.rules, USER_WORLD_LIMITS.rules, 120),
    avoid: lines(raw.avoid, USER_WORLD_LIMITS.avoid, 80),
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length))) as Partial<UserWorld>;
}

const filledKeys = (w: Partial<UserWorld>) => Object.entries(w).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)).map(([k]) => k);
const warn = (why: string) => console.warn(`[worlds] draft failed: ${why}`);

export function createWorldWriter({ llm }: { llm: LlmAdapter }) {
  const realPerson = async (text: string, signal?: AbortSignal) => {
    try {
      return (await checkRealPerson(llm, text, [], signal)) === 'real_person';
    } catch (e) {
      warn(e instanceof Error ? e.name : 'real-person check');
      return null;
    }
  };

  const once = async (input: UserWorldDraftRequest, signal?: AbortSignal): Promise<UserWorldDraftResponse> => {
    const keep = input.keep ? Object.fromEntries(Object.entries(input.keep).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length))) as Partial<UserWorld> : {};
    const said = [input.idea, worldText(keep)].join('\n');
    const pre = inputBlockReason(said);
    if (pre) return { blocked: pre };
    const rp = await realPerson(said, signal);
    if (rp === null) return { blocked: 'failed' };
    if (rp) return { blocked: 'real_person' };
    // 두 번에 나눠 쓴다: 2차는 1차 결과를 '이미 쓴 칸'으로 받아 맞춰 쓴다. 이미 다 쓴 부분은 건너뛴다
    let ai: Partial<UserWorld> = {};
    for (const part of WORLD_DRAFT_PARTS) {
      const todo = part.filter((k) => !(k in keep));
      if (!todo.length) continue;
      const known = { ...ai, ...keep };
      const result = await llm.chat({ messages: worldWriterMessages({ idea: input.idea, ...(input.locale ? { locale: input.locale } : {}), ...(Object.keys(known).length ? { keep: known } : {}), only: todo }), temperature: 0.85, maxOutputTokens: 2500 }, signal);
      const json = readJsonObject(result.content);
      if (json && 'blocked' in json) return { blocked: json.blocked === 'minor' ? 'minor' : json.blocked === 'real_person' ? 'real_person' : 'failed' };
      if (!json) { warn('not json'); return { blocked: 'failed' }; }
      const got = sanitizeWorld(json);
      ai = { ...ai, ...Object.fromEntries(Object.entries(got).filter(([k]) => (todo as string[]).includes(k))) };
    }
    // 사용자가 쓴 칸이 언제나 이긴다
    const candidate = { ...ai, ...keep };
    const parsed = userWorldSchema.safeParse(candidate);
    if (!parsed.success) { warn(parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}:${i.code}`).join(', ')); return { blocked: 'failed' }; }
    const after = inputBlockReason(worldText(parsed.data));
    if (after) return { blocked: after };
    const kept = new Set(Object.keys(keep));
    return { data: parsed.data, filled: filledKeys(ai).filter((k) => !kept.has(k)) };
  };

  return {
    /** 형식이 깨진 답은 한 번만 다시 쓴다. 안전 판정(minor/real_person)은 다시 시도하지 않는다. */
    async draft(input: UserWorldDraftRequest, signal?: AbortSignal): Promise<UserWorldDraftResponse> {
      const first = await once(input, signal);
      return 'blocked' in first && first.blocked === 'failed' && !signal?.aborted ? once(input, signal) : first;
    },
  };
}
export type WorldWriter = ReturnType<typeof createWorldWriter>;
