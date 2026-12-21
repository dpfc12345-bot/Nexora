import { fileURLToPath } from 'node:url';
import { createLlmAdapter } from './ai';
import { getAuthEnv } from './config/auth-env';
import { getEnv } from './config/env';
import { createApp } from './http/app';
import { createPeopleStore } from './people/store';
import { isLoopbackHost } from '@nexora/shared';
import { createDbClient } from '@nexora/db';
import { createAuthStore } from './auth/store';
import { createGoogleUserStore, googleConfigFromEnv } from './auth/google';
import { createGuestPreview } from './guest/dependencies';
import { createMediaProvider } from './media/provider';
import { createCreditStore } from './media/store';
import { createAdminDataStore } from './admin/store';
import { createContentStore, initContent, startAutoReload } from './content/store';
import { appSettings, setGuestTrialUnlimited } from './content/state';
import { createMemoryStore } from './memory/store';
import { createLocalEmbedder } from './memory/embedder';
import { createMemoryService } from './memory/service';
import { createVideoProvider } from './video/provider';
import { createVideoJobStore } from './video/store';
import { createVideoService } from './video/service';
import { extractEndFrames } from './video/last-frame';
import { videoMemoryText } from './video/memory-note';
import { saveVideoFile } from './video/result-file';
import { createCreatorStore } from './creator/store';
import { setAuthorSource, startPublishedCache } from './creator/published';
import { createAuthorStore } from './authors/store';
import { createShortStore } from './shorts/store';
import { createUserWorldStore } from './worlds/store';
import { startUserWorldCache } from './worlds/cache';
import { createAssetUseStore } from './usage/store';
import { startAssetLedger } from './usage/ledger';

const env = getEnv();
const authEnv = getAuthEnv();
const prisma = createDbClient(authEnv.DATABASE_URL);
const llm = createLlmAdapter(env);
const sessionOptions = { secret: authEnv.SESSION_SECRET, secure: env.NODE_ENV === 'production' };
// 사내 QA: 가입 없이 바로 시작. 비회원 둘러보기·체험 대화를 켜고, 체험 대화도 사내 LLM으로 답한다
// (24시간 횟수 제한은 guest store가 관리). production에서는 켜지지 않는다.
const guestPreviewEnabled = env.NODE_ENV !== 'production' && env.QA_CHAT_ENABLED;
setGuestTrialUnlimited(guestPreviewEnabled && env.GUEST_TRIAL_UNLIMITED);
if (guestPreviewEnabled && env.GUEST_TRIAL_UNLIMITED) console.log('[guest] GUEST_TRIAL_UNLIMITED: guest reply limit is off (testing)');
// 어드민에서 관리하는 콘텐츠: DB가 비어 있으면 코드의 기본값과 기본 영상으로 채운다.
const uploadsDir = fileURLToPath(new URL('../var/uploads', import.meta.url));
const content = createContentStore(prisma);
const mobileVideos = fileURLToPath(new URL('../../nexora-mobile/public/videos/', import.meta.url));
await initContent(prisma, content, {
  uploadsDir,
  videos: Object.fromEntries(['yuna', 'lucien', 'rian', 'mira'].map((id) => [id, `${mobileVideos}justu-${id}.mp4`])),
  operationsDefaults: { mediaImageCredits: env.MEDIA_IMAGE_CREDITS, mediaVideoCredits: env.MEDIA_VIDEO_CREDITS },
});
startAutoReload(content);
const adminData = createAdminDataStore(prisma);
const promoted = await adminData.promoteAdmins(env.ADMIN_EMAILS);
if (promoted) console.log(`[admin] ADMIN_EMAILS: ${promoted} account(s) promoted to admin`);

// 장기 기억 RAG: 임베딩 모델은 서버 안에서 돌린다 (첫 실행 때 모델 파일을 받아 둔다)
const embedder = createLocalEmbedder();
void embedder.warmUp();
const memory = createMemoryService({ store: createMemoryStore(prisma), embedder, llm });

// 채팅 → 영상: 장면 정리는 사내 LLM, 생성은 영상 업체 어댑터 (기본 mock = 비용 0)
const videoJobs = createVideoJobStore(prisma);
const video = createVideoService({
  llm,
  provider: createVideoProvider(env),
  store: videoJobs,
  dailyLimit: env.VIDEO_DAILY_LIMIT,
  unlimited: env.VIDEO_UNLIMITED,
  // 업체 결과 주소는 금방 막히므로 완성된 영상은 우리 저장소(/v1/files/…)로 받아 둔다
  saveResult: (jobId, res) => saveVideoFile(uploadsDir, jobId, res),
  // 시각 기억: 완성된 영상의 마지막 장면 그림 (ffmpeg 가 없으면 건너뛴다)
  // 끝 2초 스크린샷 후보 → 사내 LLM 이 다음 영상의 출발 장면을 고른다
  endFrames: (_jobId, videoUrl) => extractEndFrames(uploadsDir, videoUrl, env.FFMPEG_PATH || 'ffmpeg'),
  // 이어지는 영상: 앞 영상의 마지막 장면 그림을 다음 영상의 참조로
  framePath: (url) => { const m = /^\/v1\/files\/([A-Za-z0-9._-]+-(?:last|f\d)\.jpg)$/.exec(url); return m ? `${uploadsDir}/${m[1]}` : null; },
  // 영상 기억: 함께 찍은 장면을 장기 기억에 남긴다 (대화에서 캐릭터가 그 장면을 안다)
  onSucceeded: (job) => {
    const text = videoMemoryText(job);
    const owner = job.userId ? { kind: 'user' as const, id: job.userId } : job.guestTrialId ? { kind: 'guest' as const, id: job.guestTrialId } : null;
    if (!text || !owner) return;
    void memory.remember({ owner, characterId: job.characterId, text, kind: 'event', importance: 3, date: new Date().toISOString().slice(0, 10) })
      .catch((e) => console.warn('[memory] video note failed:', e instanceof Error ? e.message : 'error'));
  },
});
if (env.VIDEO_UNLIMITED) console.warn(`[video] daily limit OFF (VIDEO_UNLIMITED=true, provider ${env.VIDEO_PROVIDER})`);

// 크리에이터 캐릭터: 승인된 공개 캐릭터는 메모리에 들고 1분마다 다시 읽는다
const creator = createCreatorStore(prisma);
// 작가 페이지·팔로우 (공개 캐릭터 카드에 작가 표시를 붙인다)
const authors = createAuthorStore(prisma);
// 숏츠: 영상 공개 게재 (심사 후 피드에 올라간다)
const shorts = createShortStore(prisma);
// 사용자가 만드는 세계관 (대화·영상에서 바로 찾도록 메모리 캐시)
const worlds = createUserWorldStore(prisma);
startUserWorldCache(worlds);
setAuthorSource(authors);
startPublishedCache(creator);
// 사용 기록 장부: 누가 누구의 창작물을 썼는지 (금액 없음)
const usage = createAssetUseStore(prisma);
startAssetLedger(usage);

const app = createApp({
  memory,
  video,
  creator,
  usage,
  authors,
  shorts: { store: shorts, videoJobs, autoPublish: env.SHORTS_AUTO_PUBLISH },
  worlds,
  people: createPeopleStore(prisma),
  media: {
    credits: createCreditStore(prisma),
    provider: createMediaProvider(env, { uploadsDir }),
    // 단가는 어드민 > 설정에서 바꾼다 (요청마다 현재 값을 읽는다)
    costs: {
      get image() { return appSettings().operations.mediaImageCredits; },
      get video() { return appSettings().operations.mediaVideoCredits; },
    },
    allowDevGrant: env.NODE_ENV !== 'production',
  },
  ...(guestPreviewEnabled ? { guestPreview: createGuestPreview(prisma, sessionOptions, llm, env.AI_CHAT_TEMPERATURE) } : {}),
  env,
  llm,
  auth: {
    store: createAuthStore(prisma),
    session: sessionOptions,
  },
  google: { config: googleConfigFromEnv(env), users: createGoogleUserStore(prisma) },
  admin: { content, data: adminData, uploadsDir, adminEmails: env.ADMIN_EMAILS, llm, creator, authors, shorts, worlds },
  avatarUsageLogFile: fileURLToPath(new URL('../var/avatar-usage.jsonl', import.meta.url)),
});

const server = app.listen(env.PORT, env.HOST, () => {
  console.log(`[api] listening on http://${env.HOST}:${env.PORT} (${env.NODE_ENV})`);
  console.log(
    `[api] llm adapter=${llm.name} model=${llm.model} streaming=${llm.supportsStreaming}`,
  );
  console.log(
    `[api] qa chat endpoint ${env.QA_CHAT_ENABLED ? 'ENABLED → /v1/qa/chat' : 'disabled'} · AI content level: ${env.AI_CONTENT_LEVEL}`,
  );
  if (!isLoopbackHost(env.HOST)) {
    console.warn(
      `[api] ⚠ HOST=${env.HOST}: 같은 네트워크의 다른 기기에서 API에 직접 접근할 수 있습니다. ` +
        '사내 QA는 Admin(Vite) 프록시를 사용하므로 보통 127.0.0.1이면 충분합니다.',
    );
  }
});

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') console.error(`[api] 포트 ${env.PORT}이(가) 이미 사용 중입니다.`);
  else console.error('[api] server error', err);
  process.exit(1);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
