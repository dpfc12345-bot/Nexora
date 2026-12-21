import { ADULTS_ONLY_RULE } from '../safety/minor';
import { FICTIONAL_PEOPLE_RULE } from '../safety/real-person';
import type { ScenePerson } from './types';

/**
 * 장면 작성 규칙: 채팅 → 영상 한 편의 시간 구간(샷) 타임라인 (LLM 시스템 프롬프트).
 * LLM 은 JSON 장면을 돌려주고, 이 JSON 을 model-prompt.ts 의 문구와 합쳐 영상 모델 프롬프트를 만든다.
 */

export interface WriterCharacter {
  name: string;
  gender: string;
  age: number | string;
  occupation: string;
  home: string;
  bio: string;
  personality: string;
  world?: { name: string; genre: string; setting: string };
}

export interface SceneWriterParams {
  character: WriterCharacter;
  /** 외모 설명 (있으면) */
  look?: string;
  style: 'anime' | 'realistic';
  durationSec: number;
  /** 대사 언어 (채팅 언어). 예: 'Korean' */
  language: string;
  /** 사용자가 고른 장면 설명 */
  focus?: string;
  /** 이 채팅방 앞선 영상에 나온 인물 */
  cast?: ScenePerson[];
  /** 스토리보드 이어 찍기: 바로 앞 영상 (장소·시간·빛·마지막 장면) */
  previous?: { title: string; setting: string; time: string; lighting: string; ending: string; endState?: string };
  /** 지금 장면 상태 (서버가 대화 전체에서 뽑아 최신으로 유지한 것) */
  state?: SceneState;
}

export interface SceneState { place?: string; time?: string; characterOutfit?: string; userOutfit?: string }

/**
 * 지금 장면 상태: 대화가 길어져 옛 메시지가 밀려나도 최신 장소·시간·옷차림을 영상에 쓴다.
 * 막는 문제: 대화 초반에 빨간 옷이었다가 파란 옷으로 갈아입었는데, 영상에는 예전 빨간 옷(또는 앞 영상의 옷)이 나옴.
 * 옷차림은 앞 영상·대표 의상보다 이 상태가 우선한다. 아래 채팅에서 더 최근에 바뀌었으면 채팅이 우선한다.
 */
export function stateRules(characterName: string, state?: SceneState): string {
  const lines = [
    state?.place ? `- Place right now: ${state.place}` : '',
    state?.time ? `- Time right now: ${state.time}` : '',
    state?.characterOutfit ? `- ${characterName} is now wearing: ${state.characterOutfit}` : '',
    state?.userOutfit ? `- The user (the partner) is now wearing: ${state.userOutfit}` : '',
  ].filter(Boolean);
  if (!lines.length) return '';
  return `Current state of the story (kept up to date from the whole conversation, including parts not shown below):
${lines.join('\n')}
- Use this place, time and these clothes. Clothes listed here replace the outfit from earlier videos and from the usual look. Only if the chat below clearly changed something more recently, follow the chat.

`;
}

/**
 * 장면 상태를 뽑는 지시 (장기 기억을 뽑는 LLM 호출에 함께 넣는다 — 호출 수를 늘리지 않는다).
 * 바뀐 항목만 적게 한다. 영상 장면 정리에 쓰이므로 값은 영어로.
 */
export const STORY_STATE_EXTRACT_RULE =
  'Also track the current scene state for future videos. Add "state" ONLY for items that the new messages clearly set or changed: ' +
  '{"place":"where they are now","time":"time of day now","characterOutfit":"what the character is wearing now","userOutfit":"what the user is wearing now"}. ' +
  'Write state values in English, short and visual (e.g. "a light blue summer dress", "rooftop of the school at sunset"). Omit items that did not change; omit "state" entirely when nothing changed. Never guess.';

/**
 * 이어 찍기 규칙: 앞 영상의 마지막 순간에서 바로 시작하고, 장소·시간·빛·옷차림을 유지한다.
 * 대화가 분명히 다른 장소나 시간으로 넘어갔을 때만 바꾼다 (그때도 첫 구간은 앞 장면과 자연스럽게 이어지게).
 */
export function continuityRules(previous?: SceneWriterParams['previous']): string {
  if (!previous) return '';
  return `This video is the NEXT clip of a storyboard. It must continue directly from the previous clip:
- Previous clip: "${previous.title}" — ${previous.setting}; ${previous.time}; ${previous.lighting}
- The previous clip ended with: ${previous.ending}
${previous.endState ? `- The previous clip's final frame (the next clip starts from this picture) shows: ${previous.endState}
- Shot 1 begins in exactly that state: same poses, same left/right positions, same hairstyle (where the hair is tied) and clothes. Repeat those details in the setting, the people's appearance and shot 1.
` : ''}- Shot 1 starts exactly where that ending left off (same positions, same props in hand), then the story moves forward with what happens next in the chat. Do not replay the previous clip.
- In shot 1, write out where each person is and their body pose (e.g. "both still lying side by side on the bed"); keep that pose until a shot says someone sits up, stands or moves.
- Keep the same place, time of day, lighting and everyone's outfit and hairstyle, unless the chat clearly moved somewhere else; if it did, show the move in shot 1.

`;
}

/** 길이별 구간 수: 한 구간은 2~5초가 자연스럽다 */
export function shotCountFor(durationSec: number): { min: number; max: number } {
  if (durationSec <= 5) return { min: 2, max: 2 };
  if (durationSec <= 10) return { min: 3, max: 3 };
  return { min: 3, max: 5 };
}

/**
 * 대사 줄 수: 나중에 영상을 이어 붙여 드라마처럼 볼 수 있게 대부분의 샷에서 말한다.
 * 막는 문제: 15초 영상에 대사가 한마디뿐이라 이야기가 이어지지 않음.
 */
export function dialogueLinesFor(durationSec: number): { min: number; max: number } {
  if (durationSec <= 5) return { min: 1, max: 2 };
  if (durationSec <= 10) return { min: 2, max: 3 };
  return { min: 3, max: 5 };
}

/** 예시 타임라인 (LLM 에 보여 줄 구간 나누기) */
export function exampleCuts(durationSec: number): string {
  if (durationSec === 5) return '0-2, 2-5';
  if (durationSec === 10) return '0-3, 3-7, 7-10';
  if (durationSec === 15) return '0-3, 3-7, 7-11, 11-15';
  const n = durationSec <= 5 ? 2 : durationSec <= 10 ? 3 : 4;
  const cuts = Array.from({ length: n + 1 }, (_, i) => Math.round((i * durationSec) / n));
  return cuts.slice(0, -1).map((c, i) => `${c}-${cuts[i + 1]}`).join(', ');
}

/**
 * 같은 채팅방의 인물 유지.
 * - 상대역(who: user)은 사용자 본인이라 채팅방 안에서 절대 바뀌지 않는다 → 이름·외모(머리 길이·모양·색, 옷) 그대로.
 * - 그 밖의 인물(who: other)만, 채팅에서 다른 사람이 됐으면 새 인물로.
 */
export function castRules(characterName: string, cast: ScenePerson[] = []): string {
  if (!cast.length) return '';
  const rows = cast.map((m) => `- "${m.name}" (${m.who === 'character' ? characterName : m.who === 'user' ? 'the partner' : 'another person'}): ${m.appearance}`).join('\n');
  return `People who already appeared in earlier videos of this chat:
${rows}
- The same person must look exactly the same: if any of them is in this scene, copy their "name" and "appearance" word for word — same hair length, hairstyle, hair colour, build and outfit. Never change hair length (short ↔ long), hairstyle or hair colour between videos.
- ${characterName} is always the same person.
- The partner is the user, the same person in every video of this chat: always reuse the partner above, word for word.
- Only for another person (not ${characterName}, not the partner): if the chat shows they are now someone different, give the new person a new short name and a clearly different appearance.

`;
}

/** 상대역(사용자)의 외모: 캐릭터와 확실히 다르게 (영상 모델이 두 사람을 섞지 않게) */
export function partnerRule(c: WriterCharacter): string {
  const pronoun = c.gender === 'male' ? 'his' : 'her';
  return `The user appears in the scene as ${c.name}'s partner: an adult whose looks are not described in chat. Give the partner ONE concrete, clearly different look (gender as the chat suggests, otherwise a ${c.gender === 'male' ? 'woman' : 'man'}; exact hair length, hairstyle and colour, build, outfit) that does NOT share ${c.name}'s hairstyle, hair colour or outfit — the video model must never mix the two people up. Use what the chat says about the partner if it says anything. Never write "the user" or "the viewer" anywhere: call them "${pronoun} partner" or by a short visual description ("the man in the dark shirt").`;
}

const linesText = (dur: number) => {
  const n = dialogueLinesFor(dur);
  return n.min === n.max ? `${n.min}` : `${n.min}–${n.max}`;
};

/** 촬영 규칙 (인물 유지·투샷·좌우 고정·대사 언어) */
export function shotRules(characterName: string, durationSec: number, language: string): string[] {
  return [
    `The shots tell the moment as a tiny story: set-up → the key action → reaction / payoff. Follow the order things happened in the chat.`,
    ...(durationSec >= 10 ? [`A ${durationSec}-second video can cover a short run of consecutive moments from the chat (e.g. the approach, the confession, the reaction) — all in the same place.`] : []),
    `Shots cover 0 to ${durationSec} with no gaps: each shot starts where the previous ended, the last ends at ${durationSec}. Each shot is 2–5 seconds.`,
    'Each shot: ONE or two simple visible actions that fit its length; start with who does it; include facial expression or body language.',
    'Keep the physical state of the place exactly as in the chat. If a door, window or gate is between the two people (e.g. one shouts through a closed door), write "closed door" in the setting and in every shot, keep them on opposite sides, and never open it unless the chat says it opens (then only from that shot on).',
    'Give every small object its real-world size in words (e.g. "a small lipstick tube, about finger length", "a tiny silver key") so the video model does not draw it oversized.',
    'Each shot may have its own camera (shot size + movement). Vary them: e.g. wide → medium → close-up.',
    'Keep the same people from start to end: no one turns into someone else, no one appears twice. Every shot names who is in it.',
    'The last shot says where each person is and their body pose (lying, sitting, standing), so the next clip can continue from it.',
    `Every shot says where each person in it is (e.g. "the partner stands by the door"). Put someone on a bed, sofa or in a bath only if the chat says THAT person is there: if only ${characterName} lies down or rests, the partner stays standing or sitting beside it, fully dressed, never lying next to ${characterName}. If the partner does nothing in a shot, leave them out of that shot.`,
    'When both people are in frame (a hug, a kiss), use a medium two-shot from the side where both faces and both outfits stay visible and clearly different. Close-ups show only ONE person\'s face.',
    `Screen positions are fixed: ${characterName} is always on the LEFT of the frame and the partner on the RIGHT. Never move the camera to the other side of them (no reverse angles); an over-the-shoulder shot must keep the same left/right sides. Change shots with smooth camera moves (push in, pull back, slow arc) rather than hard cuts.`,
    `This is a scene of a drama, so people talk: ${linesText(durationSec)} shots have a spoken line (most shots, at least ${dialogueLinesFor(durationSec).min}). Let the two people talk back and forth when both are there — a line from ${characterName}, an answer from the partner — carrying the story forward, not just reacting. Each line must fit inside its own shot when spoken at a natural pace (about 3 words or 4 Korean syllables per second, so a 3-second shot holds a line of about 8–12 syllables); write the action of that shot as what the speaker does while talking. Every line MUST be written in ${language} (the language of this chat) — natural spoken ${language}, taken from or close to the chat; never translate it into English. Set "speaker" to "character" if ${characterName} says it, or "partner" if the partner says it.`,
    `Lines sound like real people talking, not written text: keep the same speech level and manner ${characterName} and the partner use in the chat (casual or polite, their pet words), short spoken phrases, natural fillers, trailing off or cutting in when it fits${language === 'Korean' ? ' (e.g. "아, 진짜…", "그러니까 내 말은…", "…뭐야, 왜 웃어요?")' : ''}; never stiff, explanatory or translated-sounding, and never narrate what is visible. Give every line a "delivery": 2–5 English words for how it is said, matching the moment (e.g. "teasing whisper", "voice shaking", "laughing under breath", "sleepy murmur", "sharp, annoyed").`,
  ];
}

/** 장면 작성 LLM 의 시스템 프롬프트 전체 */
export function sceneWriterSystemPrompt(p: SceneWriterParams): string {
  const c = p.character;
  const dur = p.durationSec;
  const count = shotCountFor(dur);
  const countText = count.min === count.max ? `${count.min}` : `${count.min}–${count.max}`;
  return `You turn a role-play chat into ONE ${dur}-second video for an AI video model, written as a timeline of shots.
Write everything in English. Describe only what a camera can see and hear — no inner thoughts, no backstory.

The character:
- Name: ${c.name} (${c.gender === 'male' ? 'man' : 'woman'}, ${c.age} years old — an adult)
- Occupation: ${c.occupation}; lives in ${c.home}
- About: ${c.bio}
- Personality: ${c.personality}
${p.look ? `- Looks: ${p.look} — keep exactly this hair colour, hair length and hairstyle in every shot and every video; never change them.\n` : ''}${c.world ? `- World: ${c.world.name} (${c.world.genre}) — ${c.world.setting}\n` : ''}- Visual style: ${p.style}
${partnerRule(c)}

${castRules(c.name, p.cast)}${continuityRules(p.previous)}${stateRules(c.name, p.state)}Pick the moment:
- ${p.focus ? `The user asked for this moment: "${p.focus}". Use it if the chat supports it.` : 'Use the most vivid, emotional recent moment of the chat.'}
- Text between asterisks (*…*) or parentheses is action/narration: that is what happens on screen.
- Everyone in the scene is an adult. ${ADULTS_ONLY_RULE}
- ${FICTIONAL_PEOPLE_RULE} If the requested moment needs a real person or a lookalike, return {"blocked":"real_person"}.
- Keep every face and body natural and tasteful: no tongues sticking out, licking, drool or saliva, gaping or distorted mouths, gore or body-horror close-ups, objects that bend, melt or turn into tubes or tentacles, strange liquid splattered on the body; a kiss is a gentle closed-mouth kiss. Only show such things if the user explicitly asked for them in the requested moment.
- If nothing visual happens in the chat at all, invent a fitting small moment from the chat's mood and the character's world (e.g. ${c.name} at their workplace smiling at the camera).

Build the timeline (${dur} seconds, ${countText} shots, e.g. ${exampleCuts(dur)}):
${shotRules(c.name, dur, p.language).map((r) => `- ${r}`).join('\n')}

Return ONLY a JSON object, no markdown:
{"title": "short title",
 "style": "${p.style}",
 "characters": [{"name": "${c.name}", "who": "character", "appearance": "face, hair, build, outfit, fitting the character and the scene"}, {"name": "Partner", "who": "user", "appearance": "..."}],   // who: "character" | "user" (the partner) | "other" (anyone else, generic)
 "setting": "concrete place with 2-3 visible details",
 "time": "time of day / season",
 "lighting": "light source, color temperature",
 "shots": [{"start": 0, "end": 3, "camera": "wide shot, slow dolly in", "action": "${c.name} ...", "line": "what is said in this shot (most shots have one)", "speaker": "character", "delivery": "teasing whisper"}, ...],
 "mood": "emotional tone",
 "camera": "overall camera feel, e.g. 'handheld, intimate, shallow focus'"}`;
}
