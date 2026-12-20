import {
  creatorLoreSchema,
  creatorScenarioSchema,
  creatorVariableSchema,
  customCharacterSchema,
  CREATOR_TRAITS,
  type CreatorBlockedReason,
  type CreatorEditResponse,
  type CreatorGenerateRequest,
  type CreatorGenerateResponse,
  type CreatorImageReadResponse,
  type CreatorInterviewResponse,
  type CreatorPlotResponse,
  type CreatorScenario,
  type CreatorVariable,
  type CustomCharacter,
} from '@nexora/shared';
import {
  MINOR_VIDEO,
  POSSIBLE_MINOR,
  PHOTOREAL_LOOK,
  imageReaderMessages,
  interviewerMessages,
  mentionsRealPerson,
  plotWriterMessages,
  sheetEditorMessages,
  sheetWriterMessages,
} from '@nexora/prompt-rules';
import type { LlmAdapter } from '../ai/types';
import { checkRealPerson } from '../video/realperson';

/**
 * Creator Studio AI 제작 도우미 (사내 LLM). 규칙 문구는 @nexora/prompt-rules (creator/writer.ts).
 * LLM 결과는 그대로 믿지 않는다: 항목마다 길이를 자르고 스키마로 다시 검사한 뒤,
 * 미성년·실존 인물 검사를 한 번 더 한다.
 */

const TEXT_LIMITS: Record<string, number> = {
  name: 30, occupation: 40, personality: 300, bio: 500, openingLine: 400, nickname: 30, nationality: 30, outfit: 200,
  likes: 200, dislikes: 200, habits: 200, values: 200, secret: 300, backstory: 600, relationship: 200, speechStyle: 200,
  tagline: 80, lookPrompt: 500,
};
const LIST_LIMITS: Record<string, [number, number]> = { sampleLines: [5, 150], neverDo: [5, 120], tags: [8, 20] };
/** LLM 이 고칠 수 있는 항목 (변수·이벤트·이미지·세계관은 손대지 않는다) */
export const AI_EDITABLE = [...Object.keys(TEXT_LIMITS), ...Object.keys(LIST_LIMITS), 'gender', 'age', 'traits', 'style', 'scenarios', 'keywordBook'] as const;

const str = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, n) : undefined);
const strList = (v: unknown, count: number, n: number) =>
  Array.isArray(v) ? v.map((x) => str(x, n)).filter((x): x is string => !!x).slice(0, count) : undefined;
const slugify = (v: unknown, i: number) => {
  const s = typeof v === 'string' ? v.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) : '';
  return /^[a-z0-9]/.test(s) ? s : `story-${i + 1}`;
};

const pick = <T extends object>(o: T | undefined, keys: (keyof T)[]) =>
  Object.fromEntries(keys.filter((k) => o && o[k] !== undefined).map((k) => [k, o![k]]));

/** LLM JSON → 캐릭터 시트 후보 (잘린 값, 버린 항목 포함). base 는 이미 있는 값 (수정 때). */
export function sanitizeSheet(raw: Record<string, unknown>, base?: Partial<CustomCharacter>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(base ?? {}) };
  for (const [k, n] of Object.entries(TEXT_LIMITS)) {
    if (k in raw) { const v = str(raw[k], n); if (v) out[k] = v; else if (raw[k] === '' || raw[k] === null) delete out[k]; }
  }
  for (const [k, [count, n]] of Object.entries(LIST_LIMITS)) {
    if (k in raw) { const v = strList(raw[k], count, n); if (v?.length) out[k] = v; else delete out[k]; }
  }
  if (raw.gender === 'FEMALE' || raw.gender === 'MALE') out.gender = raw.gender;
  if ('age' in raw) { const age = Math.round(Number(raw.age)); if (Number.isFinite(age)) out.age = age; }
  if (raw.traits && typeof raw.traits === 'object') {
    const t = raw.traits as Record<string, unknown>;
    const traits: Record<string, number> = {};
    for (const k of CREATOR_TRAITS) { const v = Math.round(Number(t[k])); if (Number.isFinite(v)) traits[k] = Math.min(100, Math.max(0, v)); }
    if (Object.keys(traits).length) out.traits = traits;
  }
  if (raw.style && typeof raw.style === 'object') {
    const s = raw.style as Record<string, unknown>;
    const style: Record<string, unknown> = { ...((base?.style as object) ?? {}) };
    if (s.speech === 'formal' || s.speech === 'casual' || s.speech === 'auto') style.speech = s.speech;
    if (s.narration === 'story' || s.narration === 'chat') style.narration = s.narration;
    if (s.length === 'short' || s.length === 'medium' || s.length === 'long') style.length = s.length;
    if (s.pov === 'first' || s.pov === 'third') style.pov = s.pov;
    if (typeof s.emoji === 'boolean') style.emoji = s.emoji;
    out.style = style;
  }
  if (Array.isArray(raw.scenarios)) {
    const seen = new Set<string>();
    out.scenarios = raw.scenarios.slice(0, 5).flatMap((x, i) => {
      const d = (x ?? {}) as Record<string, unknown>;
      let id = slugify(d.id ?? d.title, i);
      while (seen.has(id)) id = `${id.slice(0, 20)}-${i}`;
      const parsed = creatorScenarioSchema.safeParse({
        id, title: str(d.title, 40) ?? `Story ${i + 1}`, setting: str(d.setting, 400) ?? '',
        ...(str(d.genre, 40) ? { genre: str(d.genre, 40) } : {}),
        ...(str(d.userRole, 120) ? { userRole: str(d.userRole, 120) } : {}),
        ...(str(d.opening, 400) ? { opening: str(d.opening, 400) } : {}),
        ...(str(d.ending, 160) ? { ending: str(d.ending, 160) } : {}),
        // AI 가 글만 고친다: 이미 있던 이야기의 커버·끝나는 조건은 그대로
        ...pick(base?.scenarios?.find((b) => b.id === id), ['endWhen', 'branches', 'final', 'coverUrl', 'coverPrompt']),
      });
      if (!parsed.success) return [];
      seen.add(id);
      return [parsed.data];
    });
  }
  if (Array.isArray(raw.keywordBook)) {
    out.keywordBook = raw.keywordBook.slice(0, 20).flatMap((x) => {
      const d = (x ?? {}) as Record<string, unknown>;
      const parsed = creatorLoreSchema.safeParse({ keys: strList(d.keys, 5, 30) ?? [], content: str(d.content, 400) ?? '', ...(d.priority ? { priority: Math.min(5, Math.max(1, Math.round(Number(d.priority)) || 3)) } : {}) });
      return parsed.success ? [parsed.data] : [];
    });
  }
  return out;
}

/**
 * AI 가 쓴 플롯 → 시트의 이야기·상태 값. 화 id 는 ep1~epN 으로 다시 붙이고, 없는 변수를 쓰는 조건은 버린다.
 * 갈래는 뒤 화로만 (되돌아가는 고리 없음). 끝나는 조건이 없거나 깨지면 메시지 20개.
 */
const varKey = (v: unknown) => {
  const s = typeof v === 'string' ? v.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) : '';
  return /^[a-z0-9]/.test(s) ? s : undefined;
};

export function sanitizePlot(raw: Record<string, unknown>, sheet: CustomCharacter, episodes: number): { scenarios: CreatorScenario[]; variables: CreatorVariable[] } | null {
  const list = Array.isArray(raw.episodes) ? raw.episodes.slice(0, episodes) : [];
  if (list.length < 2) return null;
  const variables: CreatorVariable[] = [...(sheet.variables ?? [])];
  for (const x of Array.isArray(raw.variables) ? raw.variables.slice(0, 2) : []) {
    const d = (x ?? {}) as Record<string, unknown>;
    const key = varKey(d.key) ?? `value${variables.length + 1}`;
    if (variables.length >= 8 || variables.some((v) => v.key === key)) continue;
    const min = Number.isFinite(Number(d.min)) ? Math.round(Number(d.min)) : 0;
    const max = Number.isFinite(Number(d.max)) ? Math.round(Number(d.max)) : 100;
    const initial = Math.min(max, Math.max(min, Number.isFinite(Number(d.initial)) ? Math.round(Number(d.initial)) : min));
    const rules = (Array.isArray(d.rules) ? d.rules.slice(0, 6) : []).flatMap((r) => {
      const rr = (r ?? {}) as Record<string, unknown>;
      const keywords = strList(rr.keywords, 6, 30);
      const delta = Math.max(-100, Math.min(100, Math.round(Number(rr.delta))));
      return keywords?.length && Number.isFinite(delta) && delta !== 0 ? [{ keywords, delta }] : [];
    });
    const parsed = creatorVariableSchema.safeParse({ key, label: str(d.label, 20) ?? key, initial, min, max, ...(rules.length ? { rules } : {}) });
    if (parsed.success) variables.push(parsed.data);
  }
  const has = (k: unknown) => { const kk = varKey(k); return !!kk && variables.some((v) => v.key === kk); };
  const op = (o: unknown) => (o === 'lte' ? 'lte' : 'gte') as 'gte' | 'lte';
  const num = (v: unknown) => Math.max(-9999, Math.min(9999, Math.round(Number(v)) || 0));
  const scenarios = list.map((x, i) => {
    const d = (x ?? {}) as Record<string, unknown>;
    const e = (d.end ?? {}) as Record<string, unknown>;
    const endWhen = e.kind === 'variable' && has(e.key) ? { kind: 'variable' as const, key: varKey(e.key)!, op: op(e.op), value: num(e.value) }
      : e.kind === 'keyword' && str(e.keyword, 30) ? { kind: 'keyword' as const, keyword: str(e.keyword, 30)! }
      : { kind: 'turns' as const, count: Math.min(200, Math.max(4, Math.round(Number(e.count)) || 20)) };
    const branches = (Array.isArray(d.branches) ? d.branches : []).flatMap((b) => {
      const bb = (b ?? {}) as Record<string, unknown>;
      const to = Math.round(Number(bb.to));
      if (!Number.isFinite(to) || to <= i + 1 || to > list.length) return [];
      const w = (bb.if ?? bb.when) as Record<string, unknown> | undefined;
      if (w && !has(w.key)) return [];
      return [{ ...(w ? { when: { key: varKey(w.key)!, op: op(w.op), value: num(w.value) } } : {}), to: `ep${to}` }];
    }).slice(0, 3);
    return creatorScenarioSchema.safeParse({
      id: `ep${i + 1}`, title: str(d.title, 40) ?? `${i + 1}`, setting: str(d.setting, 400) ?? '',
      ...(str(d.userRole, 120) ? { userRole: str(d.userRole, 120) } : {}),
      ...(str(d.opening, 400) ? { opening: str(d.opening, 400) } : {}),
      ...(str(d.ending, 160) ? { ending: str(d.ending, 160) } : {}),
      endWhen,
      // 엔딩 화는 갈래 없이 여기서 끝 (마지막 화는 원래 끝이라 표시하지 않는다)
      ...(d.final === true && i + 1 < list.length ? { final: true } : {}),
      // 갈래가 있는데 '그 외' 가 없으면 조건이 안 맞을 때 끝나 버린다: 다음 화를 기본 갈래로 붙인다
      ...(branches.length && !(d.final === true) ? { branches: branches.some((b) => !('when' in b)) || i + 2 > list.length ? branches : [...branches.slice(0, 2), { to: `ep${i + 2}` }] } : {}),
    });
  });
  if (scenarios.some((r) => !r.success)) return null;
  return { scenarios: scenarios.map((r) => r.data!), variables };
}

export function readJsonObject(raw: string): Record<string, unknown> | null {
  const json = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
  if (!json) return null;
  try {
    const v = JSON.parse(json) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const blockedOf = (o: Record<string, unknown> | null): CreatorBlockedReason | undefined =>
  o && 'blocked' in o ? (o.blocked === 'minor' ? 'minor' : o.blocked === 'real_person' ? 'real_person' : 'failed') : undefined;

/** 사용자가 쓴 글 검사 (정규식) */
export function inputBlockReason(text: string): CreatorBlockedReason | undefined {
  if (POSSIBLE_MINOR.test(text)) return 'minor';
  if (mentionsRealPerson(text)) return 'real_person';
  return undefined;
}

/** 만들어진 시트 검사: 나이, 미성년으로 보이는 외모·직업, 실존 인물 이름 */
export function sheetBlockReason(c: CustomCharacter): CreatorBlockedReason | undefined {
  if (c.age < 19 || c.cast?.some((m) => m.age < 19)) return 'minor';
  const surface = [
    c.occupation, c.tagline, c.lookPrompt, c.outfit, ...(c.tags ?? []),
    // 함께 등장하는 인물·이야기 커버 설명도 같은 기준
    ...(c.cast ?? []).flatMap((m) => [m.role, m.personality]),
    ...(c.scenarios ?? []).map((s) => s.coverPrompt),
  ].filter(Boolean).join(' ');
  if (MINOR_VIDEO.test(surface)) return 'minor';
  if (mentionsRealPerson([c.name, c.lookPrompt ?? '', ...(c.cast ?? []).map((m) => m.name), ...(c.scenarios ?? []).map((s) => s.coverPrompt ?? '')].join(' '))) return 'real_person';
  return undefined;
}

/** 실패 이유만 남긴다 (사용자 글·생성된 내용은 로그에 쓰지 않는다) */
const warn = (stage: string, why: string) => console.warn(`[creator] ${stage} failed: ${why}`);
const issuesOf = (e: { issues: { path: PropertyKey[]; code: string }[] }) => e.issues.slice(0, 5).map((i) => `${i.path.map(String).join('.') || '(root)'}:${i.code}`).join(', ');

export interface CreatorWriterDeps { llm: LlmAdapter }

export function createCreatorWriter({ llm }: CreatorWriterDeps) {
  /** 사용자 입력 실존 인물 최종 판정 (사내 LLM). 애매하면 만들지 않는다. */
  const realPersonGate = async (text: string, signal?: AbortSignal): Promise<CreatorBlockedReason | undefined> => {
    try {
      return (await checkRealPerson(llm, text, [], signal)) === 'real_person' ? 'real_person' : undefined;
    } catch (e) {
      warn('real-person check', e instanceof Error ? e.name : 'error');
      return 'failed';
    }
  };

  const writer = {
    /**
     * 공개 신청 전 검사: 미성년(나이·외모·직업 표현)과 실존 인물. 통과해도 어드민이 한 번 더 본다.
     * 사내 LLM 판정이 애매하면 통과시키지 않는다 ('failed').
     */
    async screen(sheet: CustomCharacter, signal?: AbortSignal): Promise<CreatorBlockedReason | undefined> {
      const quick = sheetBlockReason(sheet) ?? inputBlockReason([sheet.name, sheet.nickname, sheet.bio].filter(Boolean).join('\n'));
      if (quick) return quick;
      return realPersonGate([`Name: ${sheet.name}`, `Occupation: ${sheet.occupation}`, sheet.lookPrompt ? `Looks: ${sheet.lookPrompt}` : '', `Bio: ${sheet.bio}`].filter(Boolean).join('\n'), signal);
    },

    async generate(input: CreatorGenerateRequest, signal?: AbortSignal): Promise<CreatorGenerateResponse> {
      const first = await writer.generateOnce(input, signal);
      // 형식이 깨진 답(JSON 아님·필수 항목 누락)은 한 번만 다시 쓴다. 안전 판정(minor/real_person)은 다시 시도하지 않는다.
      return 'blocked' in first && first.blocked === 'failed' && !signal?.aborted ? writer.generateOnce(input, signal) : first;
    },

    async generateOnce(input: CreatorGenerateRequest, signal?: AbortSignal): Promise<CreatorGenerateResponse> {
      const keep = Object.fromEntries(Object.entries(input.keep ?? {}).filter(([, v]) => v !== undefined && v !== ''));
      const said = [input.idea, ...Object.values(keep).map(String), ...(input.interview ?? []).filter((m) => m.role === 'user').map((m) => m.content)].join('\n');
      if (typeof keep.age === 'number' && keep.age < 19) return { blocked: 'minor' };
      const pre = inputBlockReason(said) ?? (await realPersonGate(said, signal));
      if (pre) return { blocked: pre };
      const idea = input.interview?.length
        ? `${input.idea}\n\nInterview with the creator:\n${input.interview.map((m) => `${m.role === 'user' ? 'Creator' : 'Writer'}: ${m.content}`).join('\n')}`
        : input.idea;
      const result = await llm.chat({
        messages: sheetWriterMessages({ idea, ...(input.locale ? { locale: input.locale } : {}), ...(input.gender ? { gender: input.gender } : {}), ...(input.genre ? { genre: input.genre } : {}), ...(input.relationship ? { relationship: input.relationship } : {}), ...(Object.keys(keep).length ? { keep } : {}) }),
        temperature: 0.8,
        maxOutputTokens: 3000,
      }, signal);
      const json = readJsonObject(result.content);
      const blocked = blockedOf(json);
      if (blocked) return { blocked };
      if (!json) { warn('generate', 'not json'); return { blocked: 'failed' }; }
      // 사용자가 직접 쓴 항목은 AI 답과 상관없이 그대로 (상세 모드)
      const candidate = { ...sanitizeSheet(json, { gender: input.gender ?? 'FEMALE', age: 25, mode: 'beginner', style: { narration: 'story' } }), ...keep, ...(input.gender ? { gender: input.gender } : {}) };
      const age = (candidate as { age?: unknown }).age;
      if (typeof age === 'number' && age < 19) return { blocked: 'minor' };
      const parsed = customCharacterSchema.safeParse(candidate);
      if (!parsed.success) { warn('generate', issuesOf(parsed.error)); return { blocked: 'failed' }; }
      const after = sheetBlockReason(parsed.data);
      return after ? { blocked: after } : { data: parsed.data };
    },

    async edit(sheet: CustomCharacter, request: string, locale: string | undefined, signal?: AbortSignal): Promise<CreatorEditResponse> {
      const pre = inputBlockReason(request) ?? (await realPersonGate(request, signal));
      if (pre) return { blocked: pre };
      const editable = Object.fromEntries(Object.entries(sheet).filter(([k]) => (AI_EDITABLE as readonly string[]).includes(k)));
      const result = await llm.chat({ messages: sheetEditorMessages(editable, request, locale), temperature: 0.5, maxOutputTokens: 2500 }, signal);
      const json = readJsonObject(result.content);
      const blocked = blockedOf(json);
      if (blocked) return { blocked };
      const changes = json?.changes && typeof json.changes === 'object' ? (json.changes as Record<string, unknown>) : null;
      if (!changes) { warn('edit', 'no changes object'); return { blocked: 'failed' }; }
      const allowed = Object.fromEntries(Object.entries(changes).filter(([k]) => (AI_EDITABLE as readonly string[]).includes(k)));
      const candidate = sanitizeSheet(allowed, sheet);
      if (typeof candidate.age === 'number' && candidate.age < 19) return { blocked: 'minor' };
      const parsed = customCharacterSchema.safeParse(candidate);
      if (!parsed.success) { warn('edit', issuesOf(parsed.error)); return { blocked: 'failed' }; }
      const after = sheetBlockReason(parsed.data);
      if (after) return { blocked: after };
      const before = sheet as Record<string, unknown>;
      const next = parsed.data as Record<string, unknown>;
      const changed = [...new Set([...Object.keys(before), ...Object.keys(next)])].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(next[k]));
      return { data: parsed.data, changed, summary: str(json?.summary, 200) ?? '', lookChanged: changed.includes('lookPrompt') };
    },

    /** AI로 에피소드 플롯 짜기: 캐릭터는 그대로, 이야기 목록을 1화~N화로 바꾸고 에피소드 방식을 켠다 */
    async plot(sheet: CustomCharacter, request: string, episodes: number, locale: string | undefined, signal?: AbortSignal): Promise<CreatorPlotResponse> {
      const pre = inputBlockReason(request) ?? (await realPersonGate(request, signal));
      if (pre) return { blocked: pre };
      const { name, gender, age, occupation, personality, bio, relationship, speechStyle, backstory, scenarios, variables, cast, worldId } = sheet;
      const brief = { name, gender, age, occupation, personality, bio, relationship, speechStyle, backstory, scenarios: scenarios?.map((x) => ({ title: x.title, setting: x.setting })), variables: variables?.map((v) => ({ key: v.key, label: v.label, min: v.min, max: v.max })), cast: cast?.map((m) => ({ name: m.name, role: m.role })), worldId };
      const result = await llm.chat({ messages: plotWriterMessages(brief, request, episodes, locale), temperature: 0.7, maxOutputTokens: 3500 }, signal);
      const json = readJsonObject(result.content);
      const blocked = blockedOf(json);
      if (blocked) return { blocked };
      const plot = json ? sanitizePlot(json, sheet, episodes) : null;
      if (!plot) { warn('plot', json ? 'bad episodes' : 'not json'); return { blocked: 'failed' }; }
      const parsed = customCharacterSchema.safeParse({ ...sheet, scenarios: plot.scenarios, variables: plot.variables, episodic: true });
      if (!parsed.success) { warn('plot', issuesOf(parsed.error)); return { blocked: 'failed' }; }
      const story = plot.scenarios.map((x) => [x.title, x.setting, x.userRole, x.opening, x.ending].filter(Boolean).join(' ')).join('\n');
      if (MINOR_VIDEO.test(story)) return { blocked: 'minor' };
      const after = sheetBlockReason(parsed.data);
      return after ? { blocked: after } : { data: parsed.data, summary: str(json?.summary, 200) ?? '' };
    },

    /**
     * 참고 이미지 → 요약·외모 글 (사내 LLM 비전). 실제 사람 사진·미성년으로 보이면 막는다. 애매하거나 형식이 깨지면 막는다.
     * 통과한 글도 한 번 더 검사한다 (미성년 표현 정규식 + 실존 인물 이름).
     */
    async readImage(image: string, locale: string | undefined, signal?: AbortSignal): Promise<CreatorImageReadResponse> {
      const result = await llm.chat({ messages: imageReaderMessages(image, locale), temperature: 0, maxOutputTokens: 400 }, signal);
      const json = readJsonObject(result.content);
      const blocked = blockedOf(json);
      if (blocked) return { blocked };
      const kind = json?.kind === 'character' || json?.kind === 'scene' || json?.kind === 'object' ? json.kind : undefined;
      const summary = str(json?.summary, 300);
      if (!kind || !summary) { warn('image', 'bad shape'); return { blocked: 'failed' }; }
      const look = kind === 'character' ? str(json?.look, 500) ?? '' : '';
      const mood = str(json?.mood, 120) ?? '';
      const text = [summary, look, mood].filter(Boolean).join('\n');
      // 실사풍 인물은 실제 사람 사진과 구별할 수 없으므로 막는다 (딥페이크 방지)
      if (kind === 'character' && PHOTOREAL_LOOK.test(look)) return { blocked: 'real_person' };
      const after = (MINOR_VIDEO.test(text) ? 'minor' : undefined) ?? inputBlockReason(text) ?? (await realPersonGate(text, signal));
      return after ? { blocked: after } : { kind, summary, look, mood };
    },

    async interview(messages: { role: 'user' | 'assistant'; content: string }[], locale: string | undefined, signal?: AbortSignal): Promise<CreatorInterviewResponse> {
      const said = messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n');
      const pre = said ? inputBlockReason(said) : undefined;
      if (pre) return { blocked: pre };
      const result = await llm.chat({ messages: interviewerMessages(messages, locale), temperature: 0.7, maxOutputTokens: 500 }, signal);
      const json = readJsonObject(result.content);
      const blocked = blockedOf(json);
      if (blocked) return { blocked };
      const reply = str(json?.reply, 800) ?? str(result.content, 800);
      if (!reply) return { blocked: 'failed' };
      return { reply, ready: json?.ready === true };
    },
  };
  return writer;
}

export type CreatorWriter = ReturnType<typeof createCreatorWriter>;
