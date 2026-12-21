import { z } from 'zod';
import { customCharacterSchema } from './qa-chat';

/**
 * 채팅 → 영상 만들기.
 * 1) draft: 최근 대화를 사내 LLM 이 '장면'으로 정리하고, 고른 영상 모델에 맞는 프롬프트로 바꿔 보여 준다.
 * 2) jobs: (사용자가 고친) 프롬프트로 영상 생성 작업을 만든다. 생성은 비동기라 상태를 조회한다.
 * 실제 영상 업체는 서버의 VideoProvider 어댑터로 붙인다. 기본은 비용이 들지 않는 mock.
 */

/** 영상 모델 계열. 실제 버전(예: 업체 API 의 모델 ID)은 서버 설정에서 정한다. */
export const VIDEO_MODEL_IDS = ['seedance', 'wan', 'vivix', 'minimax', 'pruna', 'vidu', 'pixverse', 'magi', 'kling'] as const;
export type VideoModelId = (typeof VIDEO_MODEL_IDS)[number];

export const VIDEO_ASPECT_RATIOS = ['9:16', '16:9', '1:1', '4:3', '3:4'] as const;
export type VideoAspectRatio = (typeof VIDEO_ASPECT_RATIOS)[number];

/** 5~15초 (Vivix W1.2 가 지원하는 범위). 모델마다 실제로 되는 길이는 models 응답의 durations */
export const VIDEO_DURATIONS = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const;

/** 480p·768p 는 MiniMax 화질 (1440p 는 MiniMax 의 '2K'). 540p 는 Vidu·PixVerse */
export const VIDEO_RESOLUTIONS = ['720p', '1080p', '1440p', '480p', '768p', '540p'] as const;
export type VideoResolution = (typeof VIDEO_RESOLUTIONS)[number];
const durationSchema = z.number().int().refine((n) => (VIDEO_DURATIONS as readonly number[]).includes(n));

export const VIDEO_LIMITS = {
  /** 장면 정리에 쓰는 최근 메시지 수 */
  maxMessages: 24,
  maxMessageLength: 2000,
  /** 영상 프롬프트 최대 길이 (Vivix 문서에는 상한이 없다. 15초 장면 + 고정 규칙 문장이 3000자를 넘어서 늘림) */
  maxPromptLength: 5000,
} as const;

export const videoModelInfoSchema = z.object({
  id: z.enum(VIDEO_MODEL_IDS),
  label: z.string(),
  /** 실제로 호출되는 업체 모델 이름 (mock 이면 'mock') */
  providerModel: z.string(),
  durations: z.array(z.number().int()),
  aspectRatios: z.array(z.enum(VIDEO_ASPECT_RATIOS)),
  /** 캐릭터 대표 이미지를 첫 장면(참조 이미지)으로 쓸 수 있는지 */
  imageReference: z.boolean(),
  /** 고를 수 있는 화질 (첫 번째가 기본) */
  resolutions: z.array(z.enum(VIDEO_RESOLUTIONS)).min(1),
  /** 화질별 1초당 대략 비용 (USD, 참고용) */
  usdPerSecond: z.partialRecord(z.enum(VIDEO_RESOLUTIONS), z.number()).optional(),
});
export type VideoModelInfo = z.infer<typeof videoModelInfoSchema>;

export const videoModelsResponseSchema = z.object({
  provider: z.string(),
  models: z.array(videoModelInfoSchema),
  /** 오늘 더 만들 수 있는 횟수 */
  remainingToday: z.number().int().nonnegative(),
  /** 하루 제한 없음 (테스트 기간). true 면 남은 횟수를 보여 주지 않는다 */
  unlimited: z.boolean().optional(),
});
export type VideoModelsResponse = z.infer<typeof videoModelsResponseSchema>;

const chatMessage = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().max(VIDEO_LIMITS.maxMessageLength),
});

/** 앞 영상에서 이어 찍을 때 넘기는 연속성 정보 (영어, 장면 정리 결과에서 그대로 가져온다) */
export const videoContinuitySchema = z.object({
  title: z.string().max(120),
  setting: z.string().max(300),
  time: z.string().max(80),
  lighting: z.string().max(120),
  /** 앞 영상 마지막 구간에서 일어난 일 (다음 영상 첫 구간이 여기서 시작) */
  ending: z.string().max(400),
}).strict();
export type VideoContinuity = z.infer<typeof videoContinuitySchema>;

export const videoDraftRequestSchema = z.object({
  characterId: z.string().min(1).max(64),
  /** 레고식 조립: 이 채팅방에서 고른 세계관 (기본 세계관 id 또는 사용자가 만든 uw-…). 비우면 캐릭터의 원래 세계관 */
  worldId: z.string().max(40).optional(),
  model: z.enum(VIDEO_MODEL_IDS),
  locale: z.string().max(8).optional(),
  messages: z.array(chatMessage).min(1).max(VIDEO_LIMITS.maxMessages),
  /** 앱의 대화 요약 메모 (오래된 대화) */
  memory: z.string().max(2000).optional(),
  customCharacter: customCharacterSchema.optional(),
  /** 사용자가 원하는 장면 (비우면 최근 대화의 가장 인상적인 순간) */
  focus: z.string().max(300).optional(),
  /** 이 채팅방에서 앞서 만든 영상에 나온 인물들 (같은 사람은 같은 모습으로 다시 나오게) */
  cast: z.array(z.object({
    name: z.string().max(60),
    who: z.enum(['character', 'user', 'other']),
    appearance: z.string().max(300),
  })).max(6).optional(),
  /** 영상 길이(초). 길이에 맞춰 구간(샷)을 나눈다. 비우면 모델의 가장 짧은 길이 */
  durationSec: durationSchema.optional(),
  /** 스토리보드 이어 찍기: 바로 앞 영상의 장소·시간·빛과 마지막 장면. 새 영상은 그 순간에서 바로 이어진다 */
  previous: videoContinuitySchema.optional(),
  /** 이어지는 영상: 앞 영상 작업 id (서버가 고른 출발 스크린샷의 끝 상태 글을 장면 정리에 넣는다) */
  afterJobId: z.string().min(1).max(64).optional(),
}).strict();
export type VideoDraftRequest = z.input<typeof videoDraftRequestSchema>;

/** 장면 후보 고르기: 대화를 보고 영상으로 만들 만한 장면 몇 개를 제안한다 */
export const videoIdeasRequestSchema = z.object({
  characterId: z.string().min(1).max(64),
  /** 레고식 조립: 이 채팅방에서 고른 세계관 (기본 세계관 id 또는 사용자가 만든 uw-…). 비우면 캐릭터의 원래 세계관 */
  worldId: z.string().max(40).optional(),
  locale: z.string().max(8).optional(),
  messages: z.array(chatMessage).min(1).max(VIDEO_LIMITS.maxMessages),
  memory: z.string().max(2000).optional(),
  customCharacter: customCharacterSchema.optional(),
}).strict();
export type VideoIdeasRequest = z.input<typeof videoIdeasRequestSchema>;

export const videoIdeaSchema = z.object({
  /** 화면에 보여 줄 제목·요약 (대화 언어) */
  title: z.string().max(80),
  summary: z.string().max(240),
  /** 추천 길이 */
  durationSec: durationSchema,
  /** 장면 정리에 넘길 설명 (영어) — 고르면 draft 의 focus 로 쓴다 */
  focus: z.string().max(300),
});
export type VideoIdea = z.infer<typeof videoIdeaSchema>;

export const videoIdeasResponseSchema = z.object({
  ideas: z.array(videoIdeaSchema).max(5),
  blocked: z.enum(['explicit', 'minor', 'real_person', 'no_scene']).optional(),
});
export type VideoIdeasResponse = z.infer<typeof videoIdeasResponseSchema>;

/** 한 구간: start~end 초 동안 보이는 동작, 카메라, 대사 */
export const videoShotSchema = z.object({
  start: z.number().int().min(0).max(60),
  end: z.number().int().min(1).max(60),
  action: z.string().max(240),
  camera: z.string().max(120).optional(),
  line: z.string().max(120).optional(),
  /** 대사를 말하는 사람: character(캐릭터) / partner(상대역). 비우면 캐릭터 */
  speaker: z.enum(['character', 'partner']).optional(),
  /** 대사를 어떻게 말하는지 (영어 2~5단어, 예: teasing whisper, voice shaking) */
  delivery: z.string().max(60).optional(),
});
export type VideoShot = z.infer<typeof videoShotSchema>;

/** LLM 이 정리한 장면 (모델별 프롬프트로 바꾸기 전의 공통 형태) */
export const videoSceneSchema = z.object({
  title: z.string().max(120),
  style: z.enum(['realistic', 'anime']),
  characters: z.array(z.object({
    name: z.string().max(60),
    /** character = 대화 캐릭터, user = 사용자(상대역), other = 그 밖의 인물 */
    who: z.enum(['character', 'user', 'other']),
    appearance: z.string().max(300),
  })).min(1).max(3),
  setting: z.string().max(300),
  time: z.string().max(80),
  lighting: z.string().max(120),
  /** 시간 구간별 장면 (0초부터 영상 끝까지 빈틈없이 이어진다) */
  shots: z.array(videoShotSchema).min(1).max(6),
  mood: z.string().max(120),
  /** 전체 카메라 느낌 (구간마다 따로 정할 수도 있다) */
  camera: z.string().max(200),
  /** 대사 언어 (영어 이름, 예: 'Korean'). 채팅 언어를 따른다 */
  dialogueLanguage: z.string().max(30).optional(),
});
export type VideoScene = z.infer<typeof videoSceneSchema>;

export const videoDraftResponseSchema = z.object({
  model: z.enum(VIDEO_MODEL_IDS),
  scene: videoSceneSchema.nullable(),
  prompt: z.string(),
  negativePrompt: z.string().optional(),
  /** 영상으로 만들 수 없는 대화 (노골적인 장면 등) */
  blocked: z.enum(['explicit', 'minor', 'real_person', 'no_scene']).optional(),
  durationSec: z.number().int(),
  aspectRatio: z.enum(VIDEO_ASPECT_RATIOS),
});
export type VideoDraftResponse = z.infer<typeof videoDraftResponseSchema>;

/** 사용자가 고친 장면 → 모델용 프롬프트로 다시 만들기 */
export const videoFormatRequestSchema = z.object({
  model: z.enum(VIDEO_MODEL_IDS),
  scene: videoSceneSchema,
});
export type VideoFormatRequest = z.input<typeof videoFormatRequestSchema>;

export const videoFormatResponseSchema = z.object({
  prompt: z.string(),
  negativePrompt: z.string().optional(),
  /** 고친 장면에 영상으로 만들 수 없는 내용이 있으면 프롬프트 없이 이유만 */
  blocked: z.enum(['minor', 'real_person']).optional(),
});
export type VideoFormatResponse = z.infer<typeof videoFormatResponseSchema>;

export const videoJobRequestSchema = z.object({
  characterId: z.string().min(1).max(64),
  model: z.enum(VIDEO_MODEL_IDS),
  /** 사용자가 본(고친) 장면 설명. 품질 규칙은 서버가 생성 직전에 붙인다 */
  prompt: z.string().trim().min(10).max(VIDEO_LIMITS.maxPromptLength),
  /** 정리된 장면 (서버가 인물 고정·대사·문 규칙을 고르는 데 쓴다) */
  scene: videoSceneSchema.optional(),
  /** 예전 앱 호환용. 서버는 쓰지 않는다 (부정 프롬프트도 서버가 만든다) */
  negativePrompt: z.string().max(600).optional(),
  durationSec: durationSchema,
  aspectRatio: z.enum(VIDEO_ASPECT_RATIOS),
  /** 화질 (비우면 모델의 기본 화질) */
  resolution: z.enum(VIDEO_RESOLUTIONS).optional(),
  /** 재시도해도 두 번 만들지 않도록 앱이 만든 고유 키 */
  requestId: z.string().min(12).max(96).regex(/^[A-Za-z0-9_-]+$/),
  /** 이어지는 영상: 앞 영상 작업 id (서버가 그 영상의 마지막 장면 그림을 참조로 함께 보낸다) */
  afterJobId: z.string().min(1).max(64).optional(),
}).strict();
export type VideoJobRequest = z.input<typeof videoJobRequestSchema>;

/** 지금 장면 상태 (서버가 대화에서 뽑아 들고 있다. 영상 장면 정리에 쓴다) */
export const storyStateSchema = z.object({
  place: z.string().trim().max(200).optional(),
  time: z.string().trim().max(80).optional(),
  characterOutfit: z.string().trim().max(200).optional(),
  userOutfit: z.string().trim().max(200).optional(),
});
export type StoryState = z.infer<typeof storyStateSchema>;

/** 서버에 남은 영상 기억 한 편 (기기에 기록이 없을 때 되살리는 데 쓴다) */
export interface VideoStoryClip {
  id: string;
  createdAt: string;
  model: VideoModelId;
  url: string;
  aspectRatio: VideoAspectRatio;
  title: string;
  cast: { name: string; who: 'character' | 'user' | 'other'; appearance: string }[];
  continuity: { title: string; setting: string; time: string; lighting: string; ending: string };
  lastFrameUrl?: string;
  /** 끝 2초 스크린샷 후보 (lastFrameUrl 이 그중 고른 것) */
  frames?: string[];
}
export interface VideoStoryResponse { clips: VideoStoryClip[] }

export const VIDEO_JOB_STATUSES = ['QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'BLOCKED'] as const;
export type VideoJobStatus = (typeof VIDEO_JOB_STATUSES)[number];

export const videoJobSchema = z.object({
  id: z.string(),
  characterId: z.string(),
  model: z.enum(VIDEO_MODEL_IDS),
  provider: z.string(),
  status: z.enum(VIDEO_JOB_STATUSES),
  /** 더 이상 보내지 않는다 (최종 프롬프트는 서버에만) */
  prompt: z.string().optional(),
  durationSec: z.number().int(),
  aspectRatio: z.enum(VIDEO_ASPECT_RATIOS),
  resolution: z.enum(VIDEO_RESOLUTIONS).nullable().optional(),
  /** 결과 영상 (mp4 등). mock 은 움직이는 테스트 그림(svg) */
  url: z.string().nullable(),
  error: z.string().nullable(),
  createdAt: z.string(),
  /** 이어지는 영상의 출발 스크린샷 (자동으로 고른 것 또는 유저가 고른 것) */
  lastFrameUrl: z.string().optional(),
  /** 끝 2초 스크린샷 후보 */
  frames: z.array(z.string()).optional(),
});
export type VideoJob = z.infer<typeof videoJobSchema>;

export const videoJobResponseSchema = z.object({ job: videoJobSchema });
export const videoFramePickSchema = z.object({ index: z.number().int().min(0).max(7) }).strict();
