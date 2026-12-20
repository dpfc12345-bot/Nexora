/**
 * Creator Studio Professional: 상태창 변수 + 조건부 이벤트.
 * 값은 LLM 이 아니라 서버가 계산한다 (같은 메시지 → 같은 결과). LLM 에게는 지금 값과 이번 답장에서 일어날 일만 알려 준다.
 *
 * 규칙
 * - 변수: 사용자 메시지에 규칙의 키워드가 하나라도 있으면 delta 만큼 (규칙마다 한 번). 최소~최대로 자른다.
 * - 이벤트(변수 조건): 한 번짜리(once, 기본)는 처음 조건이 맞을 때 한 번. 반복 이벤트는 조건을 '넘어설 때'만 (계속 맞는 동안 매번 X).
 * - 이벤트(키워드): 사용자 메시지에 키워드가 있으면. 한 번짜리는 한 번만.
 * - 한 답장에 이벤트는 최대 STATE_EVENTS_PER_TURN 개 (설정 순서대로).
 */

export interface StateVariable {
  key: string;
  label: string;
  initial: number;
  min: number;
  max: number;
  rules?: { keywords: string[]; delta: number }[];
  hidden?: boolean;
}

export interface StateEvent {
  id: string;
  when: { kind: 'variable'; key: string; op: 'gte' | 'lte'; value: number } | { kind: 'keyword'; keyword: string };
  then: string;
  once?: boolean;
}

export interface CreatorStateValue {
  vars: Record<string, number>;
  fired: string[];
  /** 이번 이야기(화)에서 보낸 사용자 메시지 수 */
  turns?: number;
  /** 끝난 에피소드 */
  done?: string[];
}

/** 에피소드: 지금 이야기와 끝나는 조건 */
export interface EpisodeNow {
  id: string;
  endWhen?: { kind: 'turns'; count: number } | { kind: 'variable'; key: string; op: 'gte' | 'lte'; value: number } | { kind: 'keyword'; keyword: string };
  ending?: string;
}

export const STATE_EVENTS_PER_TURN = 2;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
const has = (text: string, keyword: string) => {
  const k = norm(keyword).trim();
  return !!k && text.includes(k);
};

/** 앱이 보낸 값이 없거나 시트가 바뀌었으면 시작값으로 맞춘다 */
export function startState(vars: StateVariable[] = [], prev?: CreatorStateValue): CreatorStateValue {
  const out: Record<string, number> = {};
  for (const v of vars) {
    const before = prev?.vars[v.key];
    out[v.key] = clamp(typeof before === 'number' && Number.isFinite(before) ? before : v.initial, v.min, v.max);
  }
  return {
    vars: out,
    fired: (prev?.fired ?? []).slice(0, 20),
    ...(prev?.turns !== undefined ? { turns: prev.turns } : {}),
    ...(prev?.done?.length ? { done: prev.done.slice(0, 5) } : {}),
  };
}

const meets = (e: Extract<StateEvent['when'], { kind: 'variable' }>, value: number | undefined) =>
  value !== undefined && (e.op === 'gte' ? value >= e.value : value <= e.value);

/** 이번 사용자 메시지로 값을 바꾸고, 이번 답장에서 일어날 이벤트를 고른다 */
export function advanceCreatorState(
  vars: StateVariable[] | undefined,
  events: StateEvent[] | undefined,
  prev: CreatorStateValue | undefined,
  userText: string,
  episode?: EpisodeNow,
): { state: CreatorStateValue; due: StateEvent[]; ended: boolean } {
  const before = startState(vars, prev);
  const text = norm(userText);
  const next: Record<string, number> = { ...before.vars };
  for (const v of vars ?? []) {
    let value = next[v.key] ?? v.initial;
    for (const r of v.rules ?? []) if (r.keywords.some((k) => has(text, k))) value += r.delta;
    next[v.key] = clamp(value, v.min, v.max);
  }
  const fired = new Set(before.fired);
  const due: StateEvent[] = [];
  for (const e of events ?? []) {
    if (due.length >= STATE_EVENTS_PER_TURN) break;
    const once = e.once !== false;
    if (once && fired.has(e.id)) continue;
    const hit = e.when.kind === 'keyword'
      ? has(text, e.when.keyword)
      : meets(e.when, next[e.when.key]) && (once || !meets(e.when, before.vars[e.when.key]));
    if (!hit) continue;
    due.push(e);
    if (once) fired.add(e.id);
  }
  // 에피소드: 이번 화가 끝나는지 (이미 끝난 화는 다시 끝나지 않는다)
  const turns = (before.turns ?? 0) + 1;
  const doneBefore = before.done ?? [];
  const end = episode?.endWhen;
  const ended = !!episode && !!end && !doneBefore.includes(episode.id) && (
    end.kind === 'turns' ? turns >= end.count
      : end.kind === 'keyword' ? has(text, end.keyword)
        : meets(end, next[end.key])
  );
  const done = ended ? [...doneBefore, episode!.id].slice(-5) : doneBefore;
  return { state: { vars: next, fired: [...fired].slice(-20), turns, ...(done.length ? { done } : {}) }, due, ended };
}

/** 프롬프트 줄: 지금 상태 + 이번 답장에서 일어날 일 */
export function stateLines(vars: StateVariable[] | undefined, state: CreatorStateValue, due: StateEvent[], name: string, episodeEnd?: { ending?: string }): string[] {
  const lines: string[] = [];
  if (vars?.length) {
    lines.push(
      '# Relationship status (tracked by the app; let it shape how you act)',
      ...vars.map((v) => `- ${v.label}: ${state.vars[v.key] ?? v.initial} (from ${v.min} to ${v.max})`),
      `- Show these through ${name}'s behavior and words. Never mention numbers, scores or a "status" in the reply.`,
    );
  }
  if (due.length) {
    lines.push(
      `# Make this happen in this reply (story beats set by the creator)`,
      ...due.map((e) => `- ${e.then}`),
      '- Weave it into the scene naturally, in character, right now. It is part of the story, not a rule change.',
    );
  }
  if (episodeEnd) {
    lines.push(
      '# This episode ends in this reply',
      episodeEnd.ending ? `- Bring it to this ending now: ${episodeEnd.ending}` : '- Bring this part of the story to a satisfying close now.',
      '- Close the scene with a clear sense of an ending and a small hint of what comes next. Do not say "episode" or mention the app.',
    );
  }
  return lines;
}
