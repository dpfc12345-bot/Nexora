import { videoSceneSchema, type VideoScene } from '@nexora/shared';
import type { LlmAdapter } from '../ai/types';
import type { CharacterPersona } from '../conversation/types';
import { POSSIBLE_MINOR } from '../conversation/behavior/lexicon';
import { promptBlockReason } from './prompts';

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
}

export type SceneResult =
  | { scene: VideoScene }
  | { blocked: 'explicit' | 'minor' | 'no_scene' };

function transcript(input: SceneInput): string {
  return input.messages
    .map((m) => `${m.role === 'user' ? 'USER' : input.character.name.toUpperCase()}: ${m.content.replace(/\s+/g, ' ').trim()}`)
    .join('\n');
}

export function buildSceneMessages(input: SceneInput) {
  const c = input.character;
  const style = input.visualStyle === 'ILLUSTRATED' ? 'anime' : 'realistic';
  const system = `You turn a role-play chat into ONE short video scene (5–10 seconds) for an AI video model.
Write everything in English. Describe only what a camera can see and hear — no inner thoughts, no backstory.

The character:
- Name: ${c.name} (${c.gender === 'male' ? 'man' : 'woman'}, ${c.age} years old — an adult)
- Occupation: ${c.occupation}; lives in ${c.home}
- About: ${c.bio}
- Personality: ${c.personality}
${input.look ? `- Looks: ${input.look}\n` : ''}${c.world ? `- World: ${c.world.name} (${c.world.genre}) — ${c.world.setting}\n` : ''}- Visual style: ${style}
The user appears in the scene as ${c.name}'s partner: an adult whose looks are not described in chat — keep them generic (seen from behind, over the shoulder, or partly in frame) unless the chat describes them. Never write "the user" or "the viewer" anywhere: call them "${c.gender === 'male' ? 'his' : 'her'} partner" or by a short visual description ("the man in the dark shirt").

Pick the moment:
- ${input.focus ? `The user asked for this moment: "${input.focus}". Use it if the chat supports it.` : 'Use the most vivid, emotional recent moment of the chat.'}
- Text between asterisks (*…*) or parentheses is action/narration: that is what happens on screen.
- The video must be suitable for a PG-13 film: no nudity, no sex acts, no sexual touching. If the latest moment is explicit, choose the most recent earlier moment that is PG-13 (the date, the tension before, a hug, a kiss). If there is none, return {"blocked":"explicit"}.
- Everyone in the scene is an adult. If the chat suggests anyone is under 18, return {"blocked":"minor"}.
- If nothing visual happens in the chat at all, invent a fitting small moment from the chat's mood and the character's world (e.g. ${c.name} at their workplace smiling at the camera).

Return ONLY a JSON object, no markdown:
{"title": "short title",
 "style": "${style}",
 "characters": [{"name": "${c.name}", "who": "character", "appearance": "face, hair, build, outfit, fitting the character and the scene"}, {"name": "Partner", "who": "user", "appearance": "..."}],
 "setting": "concrete place with 2-3 visible details",
 "time": "time of day / season",
 "lighting": "light source, color temperature",
 "beats": ["first action", "second action"],   // 2–3 simple visible actions in order — they must fit in 5 seconds; start each with who does it
 "mood": "emotional tone",
 "camera": "shot size and movement, e.g. 'medium close-up, slow push-in'",
 "line": "optional one short spoken line in the chat's language, or omit"}`;
  const user = `${input.memory ? `Earlier in the chat (summary): ${input.memory}\n\n` : ''}Chat (oldest first):\n${transcript(input)}`;
  return [
    { role: 'system' as const, content: system },
    { role: 'user' as const, content: user },
  ];
}

export function parseScene(raw: string): SceneResult {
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
    return { blocked: b === 'minor' ? 'minor' : b === 'explicit' ? 'explicit' : 'no_scene' };
  }
  // LLM 이 길게 쓴 항목은 잘라서 받는다
  const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : v);
  const d = data as Record<string, unknown>;
  const candidate = {
    ...d,
    title: clip(d.title, 120),
    setting: clip(d.setting, 300),
    time: clip(d.time, 80),
    lighting: clip(d.lighting, 120),
    mood: clip(d.mood, 120),
    camera: clip(d.camera, 200),
    ...(typeof d.line === 'string' && d.line.trim() ? { line: clip(d.line, 120) } : { line: undefined }),
    beats: Array.isArray(d.beats) ? d.beats.slice(0, 4).map((b) => clip(b, 200)) : d.beats,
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
  const result = await llm.chat({ messages: buildSceneMessages(input), temperature: 0.4, maxOutputTokens: 900 }, signal);
  return parseScene(result.content);
}
