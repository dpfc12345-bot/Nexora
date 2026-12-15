import { videoSceneSchema, type VideoScene } from '@nexora/shared';
import type { LlmAdapter } from '../ai/types';
import type { CharacterPersona } from '../conversation/types';
import { POSSIBLE_MINOR } from '../conversation/behavior/lexicon';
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
  /** 대표 이미지를 참조 이미지로 보낸다 → 캐릭터 외모는 글로 지어내지 않고 이미지를 따르게 한다 */
  referenceImage?: boolean;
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

/** 길이별 구간 수: 한 구간은 2~5초가 자연스럽다 */
export function shotCountFor(durationSec: number): { min: number; max: number } {
  if (durationSec <= 5) return { min: 2, max: 2 };
  if (durationSec <= 10) return { min: 3, max: 3 };
  return { min: 3, max: 5 };
}

/** 예시 타임라인 (LLM 에 보여 줄 구간 나누기) */
export function exampleCuts(durationSec: number): string {
  if (durationSec === 5) return '0-2, 2-5';
  if (durationSec === 10) return '0-3, 3-7, 7-10';
  if (durationSec === 15) return '0-3, 3-7, 7-11, 11-15';
  // 그 밖의 길이: 구간 수만큼 고르게 나눈다
  const n = durationSec <= 5 ? 2 : durationSec <= 10 ? 3 : 4;
  const cuts = Array.from({ length: n + 1 }, (_, i) => Math.round((i * durationSec) / n));
  return cuts.slice(0, -1).map((c, i) => `${c}-${cuts[i + 1]}`).join(', ');
}

/** 앞선 영상의 인물 목록 → LLM 지시 */
function castSection(input: SceneInput): string {
  const cast = input.cast ?? [];
  if (!cast.length) return '';
  const rows = cast.map((m) => `- "${m.name}" (${m.who === 'character' ? input.character.name : m.who === 'user' ? 'the partner' : 'another person'}): ${m.appearance}`).join('\n');
  return `People who already appeared in earlier videos of this chat:
${rows}
- The same person must look exactly the same: if any of them is in this scene, copy their "name" and "appearance" word for word.
- ${input.character.name} is always the same person.
- If the chat shows that the partner (or another person) is now someone different — a new date, a different person in the story — do NOT reuse the old one: give the new person a new short name and a clearly different appearance.

`;
}

const castKey = (m: Pick<CastMember, 'name' | 'who'>) => `${m.who}:${m.name.trim().toLowerCase()}`;

/**
 * 같은 사람은 같은 모습으로: LLM 이 이름은 맞췄는데 외모를 조금 바꿔 쓴 경우 앞선 영상의 외모로 되돌린다.
 * 캐릭터 본인은 언제나 같은 사람이다. 이름이 다른 인물은 새 인물로 둔다.
 */
export function applyCast(scene: VideoScene, cast: CastMember[] = []): VideoScene {
  if (!cast.length) return scene;
  const byKey = new Map(cast.map((m) => [castKey(m), m]));
  const self = cast.find((m) => m.who === 'character');
  return {
    ...scene,
    characters: scene.characters.map((c) => {
      const known = c.who === 'character' ? self : byKey.get(castKey(c));
      return known ? { ...c, name: known.name, appearance: known.appearance } : c;
    }),
  };
}

/** 참조 이미지가 있으면 캐릭터 외모는 이미지 그대로 (글로 쓴 머리색·옷이 이미지와 엇갈리지 않게) */
export const REFERENCE_LOOK = 'exactly as in Image 1 (same face, hair, body and outfit)';
export function withReferenceLook(scene: VideoScene, referenceImage?: boolean): VideoScene {
  if (!referenceImage) return scene;
  return { ...scene, characters: scene.characters.map((c) => (c.who === 'character' ? { ...c, appearance: REFERENCE_LOOK } : c)) };
}

export function buildSceneMessages(input: SceneInput) {
  const c = input.character;
  const style = input.visualStyle === 'ILLUSTRATED' ? 'anime' : 'realistic';
  const dur = input.durationSec ?? 5;
  const count = shotCountFor(dur);
  const countText = count.min === count.max ? `${count.min}` : `${count.min}–${count.max}`;
  const system = `You turn a role-play chat into ONE ${dur}-second video for an AI video model, written as a timeline of shots.
Write everything in English. Describe only what a camera can see and hear — no inner thoughts, no backstory.

The character:
- Name: ${c.name} (${c.gender === 'male' ? 'man' : 'woman'}, ${c.age} years old — an adult)
- Occupation: ${c.occupation}; lives in ${c.home}
- About: ${c.bio}
- Personality: ${c.personality}
${input.look ? `- Looks: ${input.look}\n` : ''}${c.world ? `- World: ${c.world.name} (${c.world.genre}) — ${c.world.setting}\n` : ''}- Visual style: ${style}
The user appears in the scene as ${c.name}'s partner: an adult whose looks are not described in chat. Give the partner ONE concrete, clearly different look (gender as the chat suggests, otherwise a ${c.gender === 'male' ? 'woman' : 'man'}; hair length and colour, build, outfit) that does NOT share ${c.name}'s hairstyle, hair colour or outfit — the video model must never mix the two people up. Use what the chat says about the partner if it says anything. Never write "the user" or "the viewer" anywhere: call them "${c.gender === 'male' ? 'his' : 'her'} partner" or by a short visual description ("the man in the dark shirt").

${castSection(input)}Pick the moment:
- ${input.focus ? `The user asked for this moment: "${input.focus}". Use it if the chat supports it.` : 'Use the most vivid, emotional recent moment of the chat.'}
- Text between asterisks (*…*) or parentheses is action/narration: that is what happens on screen.
- Everyone in the scene is an adult. If the chat suggests anyone is under 18, return {"blocked":"minor"}.
- Everyone in the video is fictional. Never name, depict or make anyone look like a real person (celebrities, idols, actors, athletes, politicians, streamers, or anyone the chat presents as a real person). Extra people (passers-by, staff, friends) are generic and unnamed, described only by role and clothing. If the requested moment needs a real person or a lookalike, return {"blocked":"real_person"}.
- If nothing visual happens in the chat at all, invent a fitting small moment from the chat's mood and the character's world (e.g. ${c.name} at their workplace smiling at the camera).

Build the timeline (${dur} seconds, ${countText} shots, e.g. ${exampleCuts(dur)}):
- The shots tell the moment as a tiny story: set-up → the key action → reaction / payoff. Follow the order things happened in the chat.${dur >= 10 ? `\n- A ${dur}-second video can cover a short run of consecutive moments from the chat (e.g. the approach, the confession, the reaction) — all in the same place.` : ''}
- Shots cover 0 to ${dur} with no gaps: each shot starts where the previous ended, the last ends at ${dur}. Each shot is 2–5 seconds.
- Each shot: ONE or two simple visible actions that fit its length; start with who does it; include facial expression or body language.
- Each shot may have its own camera (shot size + movement). Vary them: e.g. wide → medium → close-up.
- Keep the same people from start to end: no one turns into someone else, no one appears twice. Every shot names who is in it.
- When both people are in frame (a hug, a kiss), use a medium two-shot from the side where both faces and both outfits stay visible and clearly different. Close-ups show only ONE person's face.
- Screen positions are fixed: ${c.name} is always on the LEFT of the frame and the partner on the RIGHT. Never move the camera to the other side of them (no reverse angles); an over-the-shoulder shot must keep the same left/right sides. Change shots with smooth camera moves (push in, pull back, slow arc) rather than hard cuts.
- At most two shots have a short spoken line. Every line MUST be written in ${chatLanguage(input.messages, input.locale)} (the language of this chat) — natural spoken ${chatLanguage(input.messages, input.locale)}, taken from or close to the chat; never translate it into English. Set "speaker" to "character" if ${input.character.name} says it, or "partner" if the partner says it.

Return ONLY a JSON object, no markdown:
{"title": "short title",
 "style": "${style}",
 "characters": [{"name": "${c.name}", "who": "character", "appearance": "face, hair, build, outfit, fitting the character and the scene"}, {"name": "Partner", "who": "user", "appearance": "..."}],   // who: "character" | "user" (the partner) | "other" (anyone else, generic)
 "setting": "concrete place with 2-3 visible details",
 "time": "time of day / season",
 "lighting": "light source, color temperature",
 "shots": [{"start": 0, "end": 3, "camera": "wide shot, slow dolly in", "action": "${c.name} ...", "line": "optional short line or omit", "speaker": "character"}, ...],
 "mood": "emotional tone",
 "camera": "overall camera feel, e.g. 'handheld, intimate, shallow focus'"}`;
  const user = `${input.memory ? `Earlier in the chat (summary): ${input.memory}\n\n` : ''}Chat (oldest first):\n${transcript(input)}`;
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
              ? { line: clip(x.line, 120), speaker: x.speaker === 'partner' ? 'partner' : 'character' } : {}),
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
  const scene = withReferenceLook(applyCast(parsed.scene, input.cast), input.referenceImage);
  const reason = promptBlockReason(JSON.stringify(scene));
  return reason ? { blocked: reason } : { scene };
}
