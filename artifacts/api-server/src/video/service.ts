import type { VideoContinuity, VideoAspectRatio, VideoResolution, VideoDraftResponse, VideoFormatResponse, VideoIdeasResponse, VideoModelId, VideoModelInfo, VideoScene } from '@nexora/shared';
import type { LlmAdapter } from '../ai/types';
import type { CharacterPersona } from '../conversation/types';
import { extractScene, type CastMember } from './scene';
import { suggestIdeas, type IdeasInput } from './ideas';
import { composeVideoPrompt, promptBlockReason, videoSceneText } from './prompts';
import { checkRealPerson } from './realperson';
import type { VideoJobRef, VideoProvider } from './provider';
import { TERMINAL_STATUSES, isOwnedBy, type VideoJobRow, type VideoJobStore, type VideoOwner } from './store';

export interface VideoServiceDeps {
  llm: LlmAdapter;
  provider: VideoProvider;
  store: VideoJobStore;
  /** 주인별 하루(24시간) 최대 생성 수 */
  dailyLimit: number;
  /** true 면 하루 제한 없음 (테스트 기간용) */
  unlimited?: boolean;
  /** 완성된 영상을 우리 저장소에 받아 두고 그 주소를 돌려준다 (없으면 업체 주소를 그대로 쓴다) */
  saveResult?: (jobId: string, res: Response) => Promise<string>;
}

export interface DraftInput {
  character: CharacterPersona;
  visualStyle?: string;
  look?: string;
  model: VideoModelId;
  messages: { role: 'user' | 'assistant'; content: string }[];
  memory?: string;
  focus?: string;
  durationSec?: number;
  cast?: CastMember[];
  /** 앱 언어 (대화로 언어를 알 수 없을 때만 쓴다) */
  locale?: string;
  /** 대표 이미지를 참조 이미지로 쓰는 캐릭터인지 */
  referenceImage?: boolean;
  /** 스토리보드 이어 찍기: 바로 앞 영상 */
  previous?: VideoContinuity;
}

export interface JobInput {
  requestId: string;
  characterId: string;
  model: VideoModelId;
  /** 사용자가 보고 고친 장면 설명 (규칙 문장 없음). 규칙은 생성 직전에 서버가 붙인다 */
  prompt: string;
  /** 정리된 장면 (인물 고정·대사·문 규칙을 고르는 데 쓴다) */
  scene?: VideoScene;
  durationSec: number;
  aspectRatio: VideoAspectRatio;
  resolution?: VideoResolution;
  /** 캐릭터 대표 이미지 (전체 주소). 우리 서버에 등록된 캐릭터 그림만 넘어온다 */
  imageUrl?: string;
  /** 대표 이미지 파일 (로컬). 업체가 우리 주소에 접근할 수 없을 때 어댑터가 직접 올린다 */
  imagePath?: string;
  /** 실존 인물 검사에서 허용할 우리 캐릭터 이름 (스튜디오 캐릭터는 비운다) */
  fictionalNames?: string[];
}

export type JobResult =
  | { kind: 'ok'; job: VideoJobRow }
  | { kind: 'blocked'; reason: 'explicit' | 'minor' | 'real_person' }
  | { kind: 'check_failed' }
  | { kind: 'limit' }
  | { kind: 'conflict' }
  | { kind: 'unsupported' };

const DAY_MS = 24 * 60 * 60 * 1000;
/** 업체가 이 시간 안에 끝내지 못하면 실패로 본다 */
const JOB_TIMEOUT_MS = 15 * 60 * 1000;

export function createVideoService({ llm, provider, store, dailyLimit, unlimited = false, saveResult }: VideoServiceDeps) {
  const modelInfo = (id: VideoModelId): VideoModelInfo | undefined => provider.models().find((m) => m.id === id);

  async function remainingToday(owner: VideoOwner): Promise<number> {
    return Math.max(0, dailyLimit - (await store.countSince(owner, new Date(Date.now() - DAY_MS))));
  }

  /**
   * 사용자가 고친 장면 → 모델용 프롬프트 (같은 규칙으로 다시 조립). 고친 글은 미성년·실존 인물 검사를 다시 한다.
   * 생성 직전 검사(createJob)는 그대로 한 번 더 한다.
   */
  function format(model: VideoModelId, scene: VideoScene): VideoFormatResponse {
    const edited = [scene.title, scene.setting, ...scene.characters.map((c) => `${c.name} ${c.appearance}`), ...scene.shots.map((s) => `${s.action} ${s.line ?? ''}`)].join('\n');
    const reason = promptBlockReason(edited);
    if (reason) return { prompt: '', blocked: reason };
    return { prompt: videoSceneText(model, scene) };
  }

  /** 대화 → 영상으로 만들 만한 장면 후보 */
  async function ideas(input: IdeasInput, signal?: AbortSignal): Promise<VideoIdeasResponse> {
    const result = await suggestIdeas(llm, input, signal);
    return 'blocked' in result ? { ideas: [], blocked: result.blocked } : { ideas: result.ideas };
  }

  /** 대화 → 장면 → 모델별 프롬프트 (아직 생성하지 않는다. 앱이 보여 주고 고칠 수 있게) */
  async function draft(input: DraftInput, signal?: AbortSignal): Promise<VideoDraftResponse> {
    const info = modelInfo(input.model);
    const durationSec = input.durationSec && info?.durations.includes(input.durationSec) ? input.durationSec : info?.durations[0] ?? 5;
    const aspectRatio: VideoAspectRatio = '9:16';
    const result = await extractScene(llm, { ...input, durationSec, referenceImage: !!input.referenceImage && !!info?.imageReference }, signal);
    if ('blocked' in result) return { model: input.model, scene: null, prompt: '', blocked: result.blocked, durationSec, aspectRatio };
    // 앱에는 장면 설명만 (품질 규칙은 서버 노하우라 생성 직전에 붙인다)
    return { model: input.model, scene: result.scene, prompt: videoSceneText(input.model, result.scene), durationSec, aspectRatio };
  }

  /** 생성 작업 만들기. 같은 requestId 로 다시 오면 새로 만들지 않고 그 작업을 돌려준다. */
  async function createJob(owner: VideoOwner, input: JobInput): Promise<JobResult> {
    const previous = await store.findByRequestId(input.requestId);
    if (previous) return isOwnedBy(previous, owner) ? { kind: 'ok', job: previous } : { kind: 'conflict' };
    const info = modelInfo(input.model);
    if (!info || !info.durations.includes(input.durationSec) || !info.aspectRatios.includes(input.aspectRatio)) return { kind: 'unsupported' };
    const resolution = input.resolution ?? info.resolutions[0]!;
    if (!info.resolutions.includes(resolution)) return { kind: 'unsupported' };
    // 사용자가 본 장면 설명 + 서버 규칙 = 업체에 보낼 최종 프롬프트
    const { prompt, negativePrompt } = composeVideoPrompt(input.model, input.prompt, input.scene);
    // 사용자가 프롬프트를 고칠 수 있으므로 다시 검사한다 (장면 인물 이름까지 들어간 최종 글로)
    const reason = promptBlockReason(prompt);
    if (reason) return { kind: 'blocked', reason };
    if (!unlimited && (await remainingToday(owner)) <= 0) return { kind: 'limit' };
    // 딥페이크 방지: 최종 프롬프트에 실존 인물이 있는지 사내 LLM 이 한 번 더 본다. 판단이 안 되면 만들지 않는다.
    try {
      if ((await checkRealPerson(llm, prompt, input.fictionalNames ?? [])) === 'real_person') return { kind: 'blocked', reason: 'real_person' };
    } catch (err) {
      console.error(`[video] real-person check failed: ${err instanceof Error ? err.message : 'unknown'}`);
      return { kind: 'check_failed' };
    }

    let job = await store.create(owner, {
      requestId: input.requestId,
      characterId: input.characterId,
      model: input.model,
      provider: provider.nameFor?.(input.model) ?? provider.name,
      providerModel: info.providerModel,
      prompt,
      durationSec: input.durationSec,
      aspectRatio: input.aspectRatio,
      resolution,
      ...(negativePrompt ? { negativePrompt } : {}),
      ...(input.imageUrl && info.imageReference ? { imageUrl: input.imageUrl } : {}),
    });
    try {
      const { providerJobId } = await provider.submit({
        id: job.id,
        model: input.model,
        providerModel: info.providerModel,
        prompt,
        durationSec: input.durationSec,
        aspectRatio: input.aspectRatio,
        resolution,
        ...(negativePrompt ? { negativePrompt } : {}),
        ...(job.imageUrl ? { imageUrl: job.imageUrl } : {}),
        ...(job.imageUrl && input.imagePath ? { imagePath: input.imagePath } : {}),
      });
      job = await store.update(job.id, { status: 'RUNNING', providerJobId });
    } catch (err) {
      console.error(`[video] ${job.provider} submit failed: ${err instanceof Error ? err.message : 'unknown'}`);
      job = await store.update(job.id, { status: 'FAILED', error: 'The video could not be started.' });
    }
    return { kind: 'ok', job };
  }

  /**
   * 업체 결과 주소는 금방 막히므로 우리 저장소로 받아 둔다. 받기에 실패하면 업체 주소를 그대로 쓴다
   * (우리 서버 주소(/…)인 mock 결과는 받지 않는다).
   */
  /** 같은 작업을 여러 화면이 동시에 조회해도 결과 영상은 한 번만 받는다 */
  const downloading = new Map<string, Promise<string>>();
  function keepResult(ref: VideoJobRef, url: string): Promise<string> {
    if (!saveResult || url.startsWith('/')) return Promise.resolve(url);
    const running = downloading.get(ref.id);
    if (running) return running;
    const p = downloadResult(ref, url, saveResult).finally(() => downloading.delete(ref.id));
    downloading.set(ref.id, p);
    return p;
  }
  async function downloadResult(ref: VideoJobRef, url: string, save: NonNullable<typeof saveResult>): Promise<string> {
    try {
      const res = provider.download ? await provider.download(url, ref) : await fetch(url, { signal: AbortSignal.timeout(120_000) });
      return await save(ref.id, res);
    } catch (err) {
      console.error(`[video] ${ref.provider ?? provider.name} result download failed: ${err instanceof Error ? err.message : 'unknown'}`);
      return url;
    }
  }

  /** 작업 조회. 아직 진행 중이면 업체에 상태를 물어 갱신한다. */
  async function getJob(owner: VideoOwner, id: string, signal?: AbortSignal): Promise<VideoJobRow | null> {
    const job = await store.get(owner, id);
    if (!job || TERMINAL_STATUSES.includes(job.status as never) || !job.providerJobId) return job;
    if (Date.now() - job.createdAt.getTime() > JOB_TIMEOUT_MS) {
      return store.update(job.id, { status: 'FAILED', error: 'The video took too long.' });
    }
    try {
      const ref = { id: job.id, providerJobId: job.providerJobId, createdAt: job.createdAt, aspectRatio: job.aspectRatio, provider: job.provider };
      const s = await provider.status(ref, signal);
      if (s.state === 'succeeded') return store.update(job.id, { status: 'SUCCEEDED', resultUrl: await keepResult(ref, s.url) });
      if (s.state === 'failed') return store.update(job.id, { status: 'FAILED', error: s.error.slice(0, 300) });
    } catch (err) {
      console.error(`[video] ${job.provider} status failed: ${err instanceof Error ? err.message : 'unknown'}`);
    }
    return job;
  }

  return {
    providerName: provider.name,
    unlimited,
    models: () => provider.models(),
    remainingToday,
    format,
    ideas,
    draft,
    createJob,
    getJob,
  };
}

export type VideoService = ReturnType<typeof createVideoService>;
