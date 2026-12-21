import express, { type Express } from 'express';
import type { LlmAdapter } from '../ai';
import type { ApiEnv } from '../config/env.schema';
import { createConversationOrchestrator } from '../conversation/orchestrator';
import { avatarRouter } from '../avatar/routes';
import { UsageLedger } from '../avatar/usage-ledger';
import type { AuthDependencies } from '../auth/dependencies';
import { errorHandler, internalNetworkOnly, notFound, rateLimitPerMinute } from './middleware';
import { authRouter } from './routes/auth';
import { googleAuthRouter } from './routes/google-auth';
import type { GoogleAuthDependencies } from '../auth/google';
import { discoveryRouter, swipeRouter } from './routes/discovery';
import { preferencesRouter } from './routes/preferences';
import { audienceRouter } from './routes/audience';
import { qaChatRouter } from './routes/qa-chat';
import { guestRouter } from './routes/guest';
import type { GuestDependencies } from '../guest/dependencies';
import { peopleRouter } from './routes/people';
import type { PeopleStore } from '../people/store';
import { creditsRouter, mediaRouter, type MediaDependencies } from '../media/routes';
import { contentRouter, filesRouter } from './routes/content';
import { adminRouter, type AdminDependencies } from './routes/admin';
import { memoriesRouter } from './routes/memories';
import type { MemoryService } from '../memory/service';
import type { VideoService } from '../video/service';
import { videoRouter } from './routes/video';
import { creatorRouter } from './routes/creator';
import type { CreatorStore } from '../creator/store';
import type { AssetUseStore } from '../usage/store';
import type { AuthorStore } from '../authors/store';
import { authorsRouter } from './routes/authors';
import { shortsRouter } from './routes/shorts';
import { worldsRouter } from './routes/worlds';
import type { UserWorldStore } from '../worlds/store';
import type { ShortStore } from '../shorts/store';
import type { VideoJobStore } from '../video/store';
import { createCreatorWriter } from '../creator/writer';
import { createWorldWriter } from '../worlds/writer';

export interface AppDeps {
  env: Pick<ApiEnv, 'NODE_ENV' | 'QA_CHAT_ENABLED' | 'QA_CHAT_RATE_LIMIT_PER_MIN'> &
    Partial<
      Pick<
        ApiEnv,
        | 'AI_CONTENT_LEVEL'
        | 'AI_CHAT_TEMPERATURE'
        | 'AVATAR_MODE'
        | 'AVATAR_PROVIDER'
        | 'AVATAR_SESSION_MAX_SECONDS'
        | 'AVATAR_DAILY_MAX_SECONDS'
        | 'QA_ADMIN_TOKEN'
      >
    >;
  llm: LlmAdapter;
  auth?: AuthDependencies;
  /** 구글 로그인 (설정이 없으면 버튼이 '준비 중'으로 보인다) */
  google?: GoogleAuthDependencies;
  guestPreview?: GuestDependencies;
  people?: PeopleStore;
  /** 스튜디오 AI 외모 생성 + 크레딧 */
  media?: MediaDependencies;
  /** 어드민 페이지 API + 업로드 파일 */
  admin?: AdminDependencies;
  /** 장기 기억 RAG (auth 와 함께 있을 때만 쓰인다) */
  memory?: MemoryService;
  /** 채팅 → 영상 만들기 (회원·게스트) */
  video?: VideoService;
  /** Creator Studio: 내가 만든 캐릭터 서버 저장 (회원·게스트) */
  creator?: CreatorStore;
  /** 사용 기록 장부 */
  usage?: AssetUseStore;
  /** 작가 페이지·팔로우 */
  authors?: AuthorStore;
  /** 사용자가 만드는 세계관 */
  worlds?: UserWorldStore;
  /** 숏츠 (영상 공개 게재) */
  shorts?: { store: ShortStore; videoJobs: VideoJobStore; autoPublish?: boolean };
  /** Avatar 사용량 JSONL 로그 경로 (없으면 메모리만) */
  avatarUsageLogFile?: string;
}

export function createApp({ env, llm, auth, google, guestPreview, people, media, admin, memory, video, creator, usage, authors, shorts, worlds, avatarUsageLogFile }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  // X-Forwarded-* 헤더는 신뢰하지 않는다 (사내 전용, 프록시는 같은 PC의 Vite 뿐).
  app.set('trust proxy', false);

  app.use(internalNetworkOnly);
  // AI 작가 참고 이미지만 크게 받는다 (앱이 줄여서 보내는 이미지 1장). 나머지는 64kb.
  app.use('/v1/creator/image-read', express.json({ limit: '1600kb' }));
  app.use('/v1/worlds/cover/upload', express.json({ limit: '1600kb' }));
  app.use(express.json({ limit: '64kb' }));
  if (guestPreview) app.use('/v1/guest', guestRouter(guestPreview, memory));
  if (video && (auth || guestPreview)) {
    app.use('/v1/video', videoRouter({ video, ...(memory ? { memory } : {}), ...(auth ? { auth } : {}), ...(guestPreview ? { guest: guestPreview } : {}) }));
  }
  if (creator && (auth || guestPreview)) {
    app.use('/v1/creator', creatorRouter({
      store: creator,
      ...(usage ? { usage } : {}),
      writer: createCreatorWriter({ llm }),
      // 미리보기 대화: 채팅과 같은 대화 엔진 (페르소나·안전 규칙·Critic)
      chat: guestPreview?.chat ?? createConversationOrchestrator(llm, {
        contentLevel: env.AI_CONTENT_LEVEL,
        ...(env.AI_CHAT_TEMPERATURE !== undefined ? { temperature: env.AI_CHAT_TEMPERATURE } : {}),
      }),
      ...(auth ? { auth } : {}),
      ...(guestPreview ? { guest: guestPreview } : {}),
      ...(admin ? { uploadsDir: admin.uploadsDir } : {}),
    }));
  }
  if (authors && auth) app.use('/v1/authors', authorsRouter(auth, authors, shorts?.store));
  if (worlds && (auth || guestPreview)) {
    app.use('/v1/worlds', worldsRouter({ store: worlds, writer: createWorldWriter({ llm }), ...(admin ? { covers: { readImage: createCreatorWriter({ llm }).readImage, uploadsDir: admin.uploadsDir, ...(media ? { media } : {}) } } : {}), ...(authors ? { authors } : {}), ...(auth ? { auth } : {}), ...(guestPreview ? { guest: guestPreview } : {}) }));
  }
  if (shorts && (auth || guestPreview)) {
    app.use('/v1/shorts', shortsRouter({
      ...shorts, ...(creator ? { creator } : {}), ...(authors ? { authors } : {}),
      ...(video ? { keepStored: (userId: string, jobId: string) => video.keepStored({ kind: 'user', id: userId }, jobId) } : {}),
      ...(auth ? { auth } : {}), ...(guestPreview ? { guest: guestPreview } : {}),
    }));
  }
  // 앱 콘텐츠(세계관·홈 배너·공지·설정): 공개
  app.use('/v1/content', contentRouter());
  if (admin) app.use('/v1/files', filesRouter(admin.uploadsDir));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', env: env.NODE_ENV, llm: { adapter: llm.name, model: llm.model } });
  });

  if (auth) {
    if (google) app.use('/v1/auth/google', googleAuthRouter(auth, google));
    app.use('/v1/auth', authRouter(auth));
    app.use('/v1/discovery', discoveryRouter(auth));
    app.use('/v1/me/swipes', swipeRouter(auth));
    app.use('/v1/me/preferences', preferencesRouter(auth));
    app.use('/v1/me/audience', audienceRouter(auth));
    if (memory) app.use('/v1/me/memories', memoriesRouter(auth, memory.store));
    if (people) app.use('/v1/people', peopleRouter(auth, people));
    if (admin) app.use('/v1/admin', adminRouter(auth, admin));
    if (media) {
      app.use('/v1/me/credits', creditsRouter(auth, media));
      app.use('/v1/media', mediaRouter(auth, media));
    }
  }

  if (env.QA_CHAT_ENABLED) {
    // 모든 채팅은 Conversation Orchestrator(페르소나/행동/안전/Critic)를 거친다.
    app.use(
      '/v1/qa/chat',
      qaChatRouter(
        createConversationOrchestrator(llm, {
          contentLevel: env.AI_CONTENT_LEVEL,
          ...(env.AI_CHAT_TEMPERATURE !== undefined ? { temperature: env.AI_CHAT_TEMPERATURE } : {}),
        }),
        env.QA_CHAT_RATE_LIMIT_PER_MIN,
        auth && memory ? { auth, memory } : undefined,
      ),
    );

    // Avatar/Voice 세션·사용량 (Nora 1명, 기본 mock = 비용 0)
    const ledger = new UsageLedger({
      sessionMaxSeconds: env.AVATAR_SESSION_MAX_SECONDS ?? 300,
      dailyMaxSeconds: env.AVATAR_DAILY_MAX_SECONDS ?? 3600,
      logFile: avatarUsageLogFile,
    });
    app.use(
      '/v1/qa/avatar',
      rateLimitPerMinute(120),
      avatarRouter(ledger, {
        mode: env.AVATAR_MODE ?? 'mock',
        provider: env.AVATAR_PROVIDER ?? 'none',
        estUsdPerMinute: 0, // 업체 승인 후 해당 업체 단가로 설정
        adminToken: env.QA_ADMIN_TOKEN,
      }),
    );
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
