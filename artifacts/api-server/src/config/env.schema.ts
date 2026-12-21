import { CONTENT_LEVELS } from '@nexora/prompt-rules';
import { booleanString, commaList } from '@nexora/env';
import { z } from 'zod';

/**
 * NEXORA 사내 LLM 설정 (서버 전용, 절대 클라이언트로 노출 금지).
 * 엔드포인트 경로 / 호환 방식 / 스트리밍 여부가 확정되면 이 값들만 바꾸면 된다.
 */
export const llmEnvShape = {
  /** 사용할 어댑터: openai-compatible | mock (사양 확정 전 흐름 테스트용) */
  LLM_ADAPTER: z.enum(['openai-compatible', 'mock']).default('openai-compatible'),
  LLM_BASE_URL: z.url(),
  /** 요청 헤더: Authorization: Bearer <LLM_API_KEY> */
  LLM_API_KEY: z.string().min(1),
  /** 채팅 엔드포인트 경로 (BASE_URL 뒤에 붙음) */
  LLM_CHAT_ENDPOINT: z.string().startsWith('/').default('/v1/chat/completions'),
  LLM_MODEL: z.string().min(1),
  /** LLM 서버가 SSE 스트리밍을 지원하면 true */
  LLM_STREAMING: booleanString().default(false),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  LLM_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(1024),
} as const;

/**
 * API 서버 환경변수 스키마.
 * 새 변수를 추가하면 반드시 apps/api/.env.example에도 추가할 것
 * (`pnpm check:env-example`이 CI에서 불일치를 잡아낸다).
 */
export const apiEnvShape = {
  // ── Runtime ─────────────────────────────
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /**
   * 바인딩 주소. 기본값 127.0.0.1 (같은 PC에서만 접근).
   * 사내 QA에서도 API는 Admin(Vite) 프록시 뒤에 있으므로 127.0.0.1을 유지한다.
   */
  HOST: z.union([z.ipv4(), z.literal('localhost')]).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  CORS_ORIGINS: commaList().pipe(z.array(z.url())).default([]),

  // ── Database ────────────────────────────
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, 'postgresql:// 형식의 연결 문자열이어야 합니다.'),
  // `getAuthConfig()` requires this when starting auth-enabled API routes.
  SESSION_SECRET: z.string().min(32, '최소 32자 이상이어야 합니다.').optional(),

  // ── Auth ────────────────────────────────
  JWT_ACCESS_SECRET: z.string().min(32, '최소 32자 이상이어야 합니다.'),
  JWT_REFRESH_SECRET: z.string().min(32, '최소 32자 이상이어야 합니다.'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('30d'),

  // ── NEXORA LLM ──────────────────────────
  ...llmEnvShape,

  // ── 사내 QA: LLM 채팅 테스트 엔드포인트 ──
  /** /v1/qa/chat 활성화 여부. production에서는 켤 수 없다. */
  QA_CHAT_ENABLED: booleanString().default(false),
  /** 테스트 기간: 게스트 체험 답장 횟수 제한을 끈다 (게스트 체험 자체가 production에서는 꺼져 있다) */
  GUEST_TRIAL_UNLIMITED: booleanString().default(false),
  /** 클라이언트 IP당 분당 최대 요청 수 */
  QA_CHAT_RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(20),

  // ── AI 콘텐츠 정책 ──
  /** 성인 콘텐츠 수위: standard | mature | explicit (explicit은 production 불가) */
  AI_CONTENT_LEVEL: z.enum(CONTENT_LEVELS).default('standard'),
  /** 캐릭터 대화 temperature (0~2). 비우면 사내 LLM 서버 기본값 */
  AI_CHAT_TEMPERATURE: z.coerce.number().min(0).max(2).optional(),

  // ── AI Avatar (사내 QA, Nora 1명) ──
  /** mock = 브라우저 음성/CSS 아바타 (비용 0) / live = 외부 유료 API (관리자만) */
  AVATAR_MODE: z.enum(['mock', 'live']).default('mock'),
  /** 외부 Avatar 업체. 승인 전에는 none (어떤 업체도 연동하지 않음) */
  AVATAR_PROVIDER: z.enum(['none']).default('none'),
  /** 세션(아바타/음성 ON ~ OFF)당 최대 음성·영상 재생 시간(초) */
  AVATAR_SESSION_MAX_SECONDS: z.coerce.number().int().min(10).max(3600).default(300),
  /** 하루 전체 최대 재생 시간(초). live 모드 비용 상한 */
  AVATAR_DAILY_MAX_SECONDS: z.coerce.number().int().min(60).default(3600),
  /** live 모드를 켤 수 있는 관리자 토큰 (비어 있으면 live 사용 불가) */
  QA_ADMIN_TOKEN: z.string().min(24, '최소 24자 이상이어야 합니다.').optional(),

  // ── 스튜디오 AI 외모 생성 (이미지·영상) + 크레딧 과금 ──
  /** 생성 업체 어댑터. none = 미연결(생성 불가, 과금 없음), mock = 개발용 테스트 이미지(비용 0), xai = Grok Imagine (이미지만, 유료) */
  MEDIA_PROVIDER: z.enum(['none', 'mock', 'xai']).default('none'),
  /** Grok Imagine (xAI) 이미지 생성 키 (console.x.ai). 값은 .env 에만 */
  XAI_API_KEY: z.string().min(1).optional(),
  /** grok-imagine-image-2.0 ($0.04/장) / grok-imagine-image ($0.02/장) */
  XAI_IMAGE_MODEL: z.string().min(1).default('grok-imagine-image-2.0'),
  XAI_BASE_URL: z.url().optional(),
  /** 생성 1회당 차감 크레딧 */
  MEDIA_IMAGE_CREDITS: z.coerce.number().int().min(0).default(10),
  MEDIA_VIDEO_CREDITS: z.coerce.number().int().min(0).default(50),

  // ── 채팅 → 영상 만들기 ──
  /** 영상 생성 업체 어댑터. none = 미연결(생성 불가), mock = 개발용 테스트 영상(비용 0) */
  /** 완성된 영상의 마지막 장면 그림을 뽑는 도구 (비우면 PATH 의 ffmpeg, 없으면 뽑지 않는다) */
  FFMPEG_PATH: z.string().optional(),
  VIDEO_PROVIDER: z.enum(['none', 'mock', 'vivix', 'minimax', 'pruna', 'vidu', 'pixverse', 'magi', 'kling', 'wan']).default('mock'),
  /** 회원·게스트 1명당 24시간 최대 생성 수 */
  VIDEO_DAILY_LIMIT: z.coerce.number().int().min(0).default(10),
  /** 테스트 기간: 하루 생성 수 제한을 끈다 (영상마다 업체 비용이 나가므로 기본은 꺼짐) */
  VIDEO_UNLIMITED: booleanString().default(false),
  /** 테스트 기간: true 면 숏츠 공개 신청이 심사 없이 바로 피드에 올라간다 (신고 누적 시 자동 내림은 그대로) */
  SHORTS_AUTO_PUBLISH: booleanString().default(false),
  /** Vivix 영상 생성 API 키 (어댑터 연결 전까지는 읽기만 한다. 값은 .env 에만) */
  VIVIX_API_KEY: z.string().min(1).optional(),
  /** Vivix 모델: vivix-w1.2(가장 저렴) / -fast / -ultrafast / -auto */
  VIVIX_MODEL: z.enum(['vivix-w1.2', 'vivix-w1.2-fast', 'vivix-w1.2-ultrafast', 'vivix-w1.2-auto']).default('vivix-w1.2'),
  /** Vivix 해상도 (높을수록 비쌈) */
  VIVIX_RESOLUTION: z.enum(['720p', '1080p', '1440p']).default('720p'),
  /** MiniMax 영상 생성 API 키 (platform.minimax.io 에서 발급). 값은 .env 에만. 키가 있으면 Vivix 와 함께 모델 목록에 나온다 */
  MINIMAX_API_KEY: z.string().min(1).optional(),
  /** MiniMax 모델 (H3 계열). Lite 가 가장 저렴 */
  MINIMAX_MODEL: z.enum(['MiniMax-H3', 'MiniMax-H3-Highspeed', 'MiniMax-H3-Lite', 'MiniMax-H3-Max', 'MiniMax-H3-Max-Turbo', 'MiniMax-H3-MG', 'MiniMax-H3-NC']).default('MiniMax-H3-Lite'),
  /** MiniMax 기본 화질: 480p / 768p / 1440p(=2K, MiniMax-H3·MG 만) */
  MINIMAX_RESOLUTION: z.enum(['480p', '768p', '1440p']).default('768p'),
  /** MiniMax 영상에 소리 넣기 (기본 끔) */
  MINIMAX_AUDIO: booleanString().default(false),
  /** 중국 본토 계정이면 https://api.minimax.cn (계정·키가 따로다). 비우면 https://api.minimax.io */
  MINIMAX_BASE_URL: z.url().optional(),

  // ── 영상 업체 추가분 (키가 있으면 모델 목록에 같이 나온다. 모두 소리 켜짐이 기본) ──
  /** Pruna P-Video (dashboard.pruna.ai) */
  PRUNA_API_KEY: z.string().min(1).optional(),
  PRUNA_MODEL: z.string().min(1).default('p-video-2'),
  PRUNA_RESOLUTION: z.enum(['720p', '1080p']).default('720p'),
  PRUNA_AUDIO: booleanString().default(true),
  PRUNA_BASE_URL: z.url().optional(),
  /** Vidu Q3 (platform.vidu.com) */
  VIDU_API_KEY: z.string().min(1).optional(),
  VIDU_MODEL: z.string().min(1).default('viduq3-turbo'),
  VIDU_RESOLUTION: z.enum(['540p', '720p', '1080p']).default('720p'),
  VIDU_AUDIO: booleanString().default(true),
  VIDU_BASE_URL: z.url().optional(),
  /** PixVerse (platform.pixverse.ai) */
  PIXVERSE_API_KEY: z.string().min(1).optional(),
  PIXVERSE_MODEL: z.string().min(1).default('v6'),
  PIXVERSE_RESOLUTION: z.enum(['540p', '720p', '1080p']).default('720p'),
  PIXVERSE_AUDIO: booleanString().default(true),
  PIXVERSE_BASE_URL: z.url().optional(),
  /** MAGI-2, Sand AI (platform.sand.ai). 1080p 만 */
  SAND_API_KEY: z.string().min(1).optional(),
  SAND_MODEL: z.string().min(1).default('magi-2'),
  SAND_RESOLUTION: z.enum(['1080p']).default('1080p'),
  SAND_AUDIO: booleanString().default(true),
  SAND_BASE_URL: z.url().optional(),
  /** Kling (kling.ai/dev/api-key). 모델 이름은 주소에 들어가는 이름 (kling-3.0, kling-3.0-turbo …) */
  KLING_API_KEY: z.string().min(1).optional(),
  KLING_MODEL: z.string().min(1).default('kling-3.0'),
  KLING_RESOLUTION: z.enum(['720p', '1080p']).default('720p'),
  KLING_AUDIO: booleanString().default(true),
  KLING_BASE_URL: z.url().optional(),
  /** Wan 3.0, SandBase (sandbase.ai) */
  SANDBASE_API_KEY: z.string().min(1).optional(),
  WAN_MODEL: z.string().min(1).default('alibaba/wan/3.0/text-to-video'),
  WAN_RESOLUTION: z.enum(['480p', '720p', '1080p']).default('720p'),
  WAN_AUDIO: booleanString().default(true),
  WAN_BASE_URL: z.url().optional(),

  // ── 구글 로그인 (Google Cloud Console → OAuth 클라이언트 ID, 웹 애플리케이션) ──
  /** 세 값이 모두 있어야 켜진다. 비어 있으면 앱의 구글 버튼은 '준비 중'으로 보인다. */
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  /** 콘솔에 등록한 승인된 리디렉션 URI와 정확히 같아야 한다 (https 또는 http://localhost) */
  GOOGLE_REDIRECT_URI: z.url().optional(),

  // ── 어드민 ──
  /** 항상 관리자로 취급할 이메일 (쉼표로 구분). 첫 관리자 지정용, 이후엔 어드민 화면에서 지정 */
  ADMIN_EMAILS: commaList().default([]),
} as const;

/**
 * LLM_BASE_URL 에 채팅 경로까지 넣는 실수를 잡는다.
 * 예) BASE=https://host/robust/v1/chat/completions + ENDPOINT=/v1/chat/completions
 *     → https://host/robust/v1/chat/completions/v1/chat/completions (404)
 */
function checkLlmUrl(
  env: { LLM_BASE_URL: string; LLM_CHAT_ENDPOINT: string },
  ctx: z.RefinementCtx,
): void {
  const base = env.LLM_BASE_URL.replace(/\/+$/, '');
  const endpoint = env.LLM_CHAT_ENDPOINT.replace(/\/+$/, '');
  if (endpoint && base.endsWith(endpoint)) {
    ctx.addIssue({
      code: 'custom',
      path: ['LLM_BASE_URL'],
      message: `LLM_BASE_URL에 LLM_CHAT_ENDPOINT("${endpoint}")가 이미 포함되어 있어 경로가 중복됩니다. LLM_BASE_URL을 "${base.slice(0, -endpoint.length)}"로 설정하세요.`,
    });
  }
}

export const llmEnvSchema = z.object(llmEnvShape).superRefine(checkLlmUrl);
export type LlmEnv = z.infer<typeof llmEnvSchema>;

/** 대화 스크립트(llm:ping, ai:*-test)용: LLM 설정 + 콘텐츠 수위 (DB/JWT 불필요) */
export const conversationEnvSchema = z
  .object({ ...llmEnvShape, AI_CONTENT_LEVEL: z.enum(CONTENT_LEVELS).default('standard') })
  .superRefine(checkLlmUrl);
export type ConversationEnv = z.infer<typeof conversationEnvSchema>;

export const apiEnvSchema = z.object(apiEnvShape).superRefine((env, ctx) => {
  checkLlmUrl(env, ctx);
  if (env.VIDEO_PROVIDER === 'vivix' && !env.VIVIX_API_KEY) {
    ctx.addIssue({ code: 'custom', path: ['VIVIX_API_KEY'], message: 'VIDEO_PROVIDER=vivix 이면 VIVIX_API_KEY 가 필요합니다.' });
  }
  if (env.VIDEO_PROVIDER === 'minimax' && !env.MINIMAX_API_KEY) {
    ctx.addIssue({ code: 'custom', path: ['MINIMAX_API_KEY'], message: 'VIDEO_PROVIDER=minimax 이면 MINIMAX_API_KEY 가 필요합니다.' });
  }
  const videoKey = { pruna: env.PRUNA_API_KEY, vidu: env.VIDU_API_KEY, pixverse: env.PIXVERSE_API_KEY, magi: env.SAND_API_KEY, kling: env.KLING_API_KEY, wan: env.SANDBASE_API_KEY } as const;
  if (env.VIDEO_PROVIDER in videoKey && !videoKey[env.VIDEO_PROVIDER as keyof typeof videoKey]) {
    ctx.addIssue({ code: 'custom', path: ['VIDEO_PROVIDER'], message: `VIDEO_PROVIDER=${env.VIDEO_PROVIDER} 인데 그 업체 API 키가 비어 있습니다.` });
  }
  if (env.MEDIA_PROVIDER === 'xai' && !env.XAI_API_KEY) {
    ctx.addIssue({ code: 'custom', path: ['XAI_API_KEY'], message: 'MEDIA_PROVIDER=xai 이면 XAI_API_KEY 가 필요합니다.' });
  }
  if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
    ctx.addIssue({
      code: 'custom',
      path: ['JWT_REFRESH_SECRET'],
      message: 'JWT_ACCESS_SECRET과 달라야 합니다.',
    });
  }
  if (env.NODE_ENV === 'production') {
    if (!env.LLM_BASE_URL.startsWith('https://')) {
      ctx.addIssue({
        code: 'custom',
        path: ['LLM_BASE_URL'],
        message: 'production에서는 https만 허용됩니다.',
      });
    }
    if (env.CORS_ORIGINS.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['CORS_ORIGINS'],
        message: 'production에서는 허용 Origin을 명시해야 합니다.',
      });
    }
    if (env.QA_CHAT_ENABLED) {
      ctx.addIssue({
        code: 'custom',
        path: ['QA_CHAT_ENABLED'],
        message: 'production에서는 QA 채팅 엔드포인트를 켤 수 없습니다.',
      });
    }
    if (env.LLM_ADAPTER === 'mock') {
      ctx.addIssue({
        code: 'custom',
        path: ['LLM_ADAPTER'],
        message: 'production에서는 mock 어댑터를 사용할 수 없습니다.',
      });
    }
    if (env.AI_CONTENT_LEVEL === 'explicit') {
      ctx.addIssue({
        code: 'custom',
        path: ['AI_CONTENT_LEVEL'],
        message: 'explicit 수위는 사내 테스트 전용이라 production에서는 사용할 수 없습니다.',
      });
    }
  }
});

export type ApiEnv = z.infer<typeof apiEnvSchema>;
