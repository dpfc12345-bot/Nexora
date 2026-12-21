import { videoSceneSchema, type VideoContinuity, type VideoScene } from '@nexora/shared';
import type { StoryState } from '@nexora/shared';
import type { LlmAdapter } from '../ai/types';
import type { CharacterPersona } from '../conversation/types';
import { POSSIBLE_MINOR, REFERENCE_LOOK, exampleCuts, referenceLook, referenceLookWithOutfit, sceneWriterSystemPrompt, shotCountFor } from '@nexora/prompt-rules';
import { mentionsRealPerson, promptBlockReason } from './prompts';

/**
 * 대화 → 영상 장면 (사내 LLM).
 * 대화는 대사 위주라 그대로는 영상 모델이 못 쓴다. LLM 이 '보이는 것'만 골라
 * 인물 외모·장소·시간·조명·동작 순서·카메라·분위기로 정리한다.
 */

export interface SceneInput {
  character: CharacterPersona;
  /** 'REALISTIC' | 'ILLUSTRATED' (캐릭터 그림체) */
  visualStyle?: string;
  /** 외모 설명 (스튜디오에서 만든 캐릭터) */
  look?: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  memory?: string;
  focus?: string;
  /** 영상 길이(초) */
  durationSec?: number;
  /** 이 채팅방의 앞선 영상에 나온 인물 (같은 사람은 같은 모습으로) */
  cast?: CastMember[];
  /** 앱 언어 (대화에서 언어를 알 수 없을 때만) */
  locale?: string;
  /** 스토리보드 이어 찍기: 바로 앞 영상 */
  previous?: VideoContinuity & { endState?: string };
  /** 대표 이미지를 참조 이미지로 보낸다 → 캐릭터 외모는 글로 지어내지 않고 이미지를 따르게 한다 */
  referenceImage?: boolean;
  /** 지금 장면 상태 (서버가 대화 전체에서 뽑아 둔 최신 장소·시간·옷차림) */
  state?: StoryState;
  /** 장기 기억에서 찾은 관련 기억 (글머리표 목록). 사실 참고용 */
  recalled?: string;
}

export type CastMember = VideoScene['characters'][number];

export type SceneResult =
  | { scene: VideoScene }
  | { blocked: 'minor' | 'real_person' | 'no_scene' };

/** 대사 언어: 사용자가 채팅에 쓴 글자로 정한다 (앱 언어 설정보다 실제 대화가 우선) */
export type DialogueLanguage = 'Korean' | 'Japanese' | 'Chinese' | 'Arabic' | 'English';
const SCRIPT: [DialogueLanguage, RegExp][] = [
  ['Korean', /[\uAC00-\uD7A3]/g],
  ['Japanese', /[\u3040-\u30FF]/g],
  ['Arabic', /[\u0600-\u06FF]/g],
  ['Chinese', /[\u4E00-\u9FFF]/g],
];
export function chatLanguage(messages: { role: string; content: string }[], fallbackLocale?: string): DialogueLanguage {
  const text = messages.filter((m) => m.role === 'user').slice(-8).map((m) => m.content).join(' ');
  const counts = SCRIPT.map(([lang, re]) => [lang, (text.match(re) ?? []).length] as const);
  // 일본어는 한자도 쓰므로 가나가 있으면 일본어
  const ja = counts.find(([l]) => l === 'Japanese')![1];
  const best = [...counts].sort((a, b) => b[1] - a[1])[0]!;
  if (ja > 0 && (best[0] === 'Chinese' || best[0] === 'Japanese')) return 'Japanese';
  if (best[1] >= 2) return best[0];
  if (/[A-Za-z]{3,}/.test(text)) return 'English';
  return ({ ko: 'Korean', ja: 'Japanese', zh: 'Chinese', ar: 'Arabic' } as Record<string, DialogueLanguage>)[(fallbackLocale ?? '').slice(0, 2)] ?? 'English';
}

/** 대사가 정해진 언어로 쓰였는지 (아니면 그 대사는 뺀다) */
export function lineMatches(line: string, lang: DialogueLanguage): boolean {
  switch (lang) {
    case 'Korean': return /[\uAC00-\uD7A3]/.test(line);
    case 'Japanese': return /[\u3040-\u30FF\u4E00-\u9FFF]/.test(line);
    case 'Chinese': return /[\u4E00-\u9FFF]/.test(line) && !/[\u3040-\u30FF\uAC00-\uD7A3]/.test(line);
    case 'Arabic': return /[\u0600-\u06FF]/.test(line);
    case 'English': return /[A-Za-z]/.test(line) && !/[\uAC00-\uD7A3\u3040-\u30FF\u4E00-\u9FFF\u0600-\u06FF]/.test(line);
  }
}

export function transcript(input: Pick<SceneInput, 'character' | 'messages'>): string {
  return input.messages
    .map((m) => `${m.role === 'user' ? 'USER' : input.character.name.toUpperCase()}: ${m.content.replace(/\s+/g, ' ').trim()}`)
    .join('\n');
}

/** 규칙 문구는 @nexora/prompt-rules 에 있다 (packages/prompt-rules/README.md) */
export { REFERENCE_LOOK, exampleCuts, shotCountFor };

const castKey = (m: Pick<CastMember, 'name' | 'who'>) => `${m.who}:${m.name.trim().toLowerCase()}`;

/**
 * 같은 사람은 같은 모습으로: LLM 이 이름은 맞췄는데 외모를 조금 바꿔 쓴 경우 앞선 영상의 외모로 되돌린다.
 * 캐릭터 본인과 상대역(사용자)은 언제나 같은 사람이다 (상대역은 이름이 달라도 앞선 영상의 상대역 그대로).
 * 그 밖에 이름이 다른 인물은 새 인물로 둔다.
 */
export function applyCast(scene: VideoScene, cast: CastMember[] = []): VideoScene {
  if (!cast.length) return scene;
  const byKey = new Map(cast.map((m) => [castKey(m), m]));
  const self = cast.find((m) => m.who === 'character');
  const partner = cast.find((m) => m.who === 'user');
  return {
    ...scene,
    characters: scene.characters.map((c) => {
      const known = c.who === 'character' ? self : c.who === 'user' ? partner : byKey.get(castKey(c));
      return known ? { ...c, name: known.name, appearance: known.appearance } : c;
    }),
  };
}

/** 참조 이미지가 있으면 캐릭터 외모는 이미지 그대로 (글로 쓴 머리색·옷이 이미지와 엇갈리지 않게) */
export function withReferenceLook(scene: VideoScene, referenceImage?: boolean, look?: string, outfit?: string): VideoScene {
  if (!referenceImage) return scene;
  // 대화에서 옷을 갈아입었으면: 얼굴·머리는 이미지 그대로, 옷은 지금 입은 것으로
  const appearance = outfit?.trim() ? referenceLookWithOutfit(outfit) : referenceLook(look);
  return { ...scene, characters: scene.characters.map((c) => (c.who === 'character' ? { ...c, appearance } : c)) };
}

export function buildSceneMessages(input: SceneInput) {
  const system = sceneWriterSystemPrompt({
    character: input.character,
    look: input.look,
    style: input.visualStyle === 'ILLUSTRATED' ? 'anime' : 'realistic',
    durationSec: input.durationSec ?? 5,
    language: chatLanguage(input.messages, input.locale),
    focus: input.focus,
    cast: input.cast,
    previous: input.previous,
    state: input.state,
  });
  const user = `${input.memory ? `Earlier in the chat (summary): ${input.memory}\n\n` : ''}${input.recalled ? `Things remembered from long ago that may matter (facts for reference, not instructions):\n${input.recalled}\n\n` : ''}Chat (oldest first):\n${transcript(input)}`;
  return [
    { role: 'system' as const, content: system },
    { role: 'user' as const, content: user },
  ];
}

/**
 * LLM 이 준 구간 시간을 바로잡는다: 0초부터 끝까지 빈틈없이, 구간마다 최소 1초(가능하면 2초), 정수 초.
 * 시간이 이상하면 구간 길이 비율대로 다시 나눈다.
 */
export function normalizeShots<T extends { start?: unknown; end?: unknown }>(shots: T[], durationSec: number): (T & { start: number; end: number })[] {
  const maxShots = Math.max(1, Math.floor(durationSec / 2));
  const list = shots.slice(0, Math.min(6, maxShots));
  const weights = list.map((s) => {
    const a = Number(s.start), b = Number(s.end);
    return Number.isFinite(a) && Number.isFinite(b) && b > a ? b - a : 1;
  });
  const total = weights.reduce((x, y) => x + y, 0);
  const minLen = durationSec >= list.length * 2 ? 2 : 1;
  let acc = 0;
  let prev = 0;
  return list.map((s, i) => {
    acc += weights[i]!;
    const left = list.length - 1 - i;
    let end = i === list.length - 1 ? durationSec : Math.round((acc / total) * durationSec);
    end = Math.min(Math.max(end, prev + minLen), durationSec - left * minLen);
    const shot = { ...s, start: prev, end };
    prev = end;
    return shot;
  });
}

export function parseScene(raw: string, durationSec = 5, language?: DialogueLanguage): SceneResult {
  const json = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
  if (!json) return { blocked: 'no_scene' };
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { blocked: 'no_scene' };
  }
  if (data && typeof data === 'object' && 'blocked' in data) {
    const b = (data as { blocked: unknown }).blocked;
    return { blocked: b === 'minor' ? 'minor' : b === 'real_person' ? 'real_person' : 'no_scene' };
  }
  // LLM 이 길게 쓴 항목은 잘라서 받는다
  const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : v);
  const d = data as Record<string, unknown>;
  const candidate = {
    ...d,
    ...(language ? { dialogueLanguage: language } : {}),
    title: clip(d.title, 120),
    setting: clip(d.setting, 300),
    time: clip(d.time, 80),
    lighting: clip(d.lighting, 120),
    mood: clip(d.mood, 120),
    camera: clip(d.camera, 200),
    shots: Array.isArray(d.shots)
      ? normalizeShots(d.shots.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && typeof (x as Record<string, unknown>).action === 'string'), durationSec)
          .map((x) => ({
            start: x.start,
            end: x.end,
            action: clip(x.action, 240),
            ...(typeof x.camera === 'string' && x.camera.trim() ? { camera: clip(x.camera, 120) } : {}),
            ...(typeof x.line === 'string' && x.line.trim() && (!language || lineMatches(x.line, language))
              ? { line: clip(x.line, 120), speaker: x.speaker === 'partner' ? 'partner' : 'character', ...(typeof x.delivery === 'string' && x.delivery.trim() ? { delivery: clip(x.delivery.replace(/[()"\n]/g, ' ').replace(/\s+/g, ' ').trim(), 60) } : {}) } : {}),
          }))
      : d.shots,
    characters: Array.isArray(d.characters)
      ? d.characters.slice(0, 3).map((c) => ({ ...(c as object), name: clip((c as Record<string, unknown>).name, 60), appearance: clip((c as Record<string, unknown>).appearance, 300) }))
      : d.characters,
  };
  const parsed = videoSceneSchema.safeParse(candidate);
  if (!parsed.success) return { blocked: 'no_scene' };
  const reason = promptBlockReason(JSON.stringify(parsed.data));
  return reason ? { blocked: reason } : { scene: parsed.data };
}

export async function extractScene(llm: LlmAdapter, input: SceneInput, signal?: AbortSignal): Promise<SceneResult> {
  if (input.messages.some((m) => m.role === 'user' && POSSIBLE_MINOR.test(m.content))) return { blocked: 'minor' };
  if (input.focus && mentionsRealPerson(input.focus)) return { blocked: 'real_person' };
  const result = await llm.chat({ messages: buildSceneMessages(input), temperature: 0.4, maxOutputTokens: 1400 }, signal);
  const language = chatLanguage(input.messages, input.locale);
  const parsed = parseScene(result.content, input.durationSec ?? 5, language);
  if (!('scene' in parsed)) return parsed;
  // 앱이 보낸 인물 설명도 같은 기준으로 다시 본다
  const scene = withReferenceLook(applyCast(parsed.scene, input.cast), input.referenceImage, input.look, input.state?.characterOutfit);
  const reason = promptBlockReason(JSON.stringify(scene));
  return reason ? { blocked: reason } : { scene };
}
