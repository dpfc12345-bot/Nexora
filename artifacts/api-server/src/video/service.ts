import type { StoryState, VideoContinuity, VideoAspectRatio, VideoResolution, VideoDraftResponse, VideoFormatResponse, VideoIdeasResponse, VideoModelId, VideoModelInfo, VideoScene } from '@nexora/shared';
import { readFile } from 'node:fs/promises';
import { endFrameSystemPrompt } from '@nexora/prompt-rules';
import type { LlmAdapter } from '../ai/types';
import type { CharacterPersona } from '../conversation/types';
import { extractScene, type CastMember } from './scene';
import { suggestIdeas, type IdeasInput } from './ideas';
import { composeVideoPrompt, promptBlockReason, videoSceneText } from './prompts';
import { checkRealPerson } from './realperson';
import type { VideoJobRef, VideoProvider } from './provider';
import { TERMINAL_STATUSES, frameList, isOwnedBy, type VideoJobRow, type VideoJobStore, type VideoOwner } from './store';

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
  /** 우리 저장소에 받은 영상의 끝 2초에서 스크린샷 후보들을 뽑는다 (맨 끝 장면이 마지막. 도구가 없거나 실패하면 빈 배열) */
  endFrames?: (jobId: string, videoUrl: string) => Promise<string[]>;
  /** 저장해 둔 스크린샷 주소(/v1/files/….jpg) → 로컬 파일. 없으면 null */
  framePath?: (url: string) => string | null;
  /** 스크린샷 파일 읽기 (기본: fs). 테스트에서 바꾼다 */
  readFrame?: (file: string) => Promise<Uint8Array>;
  /** 영상이 완성됐을 때 한 번 (기억에 남기는 데 쓴다) */
  onSucceeded?: (job: VideoJobRow) => void;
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
  previous?: VideoContinuity & { endState?: string };
  /** 지금 장면 상태 (서버가 들고 있는 최신 장소·시간·옷차림) */
  state?: StoryState;
  /** 장기 기억에서 찾은 관련 기억 */
  recalled?: string;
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
  /** 이어지는 영상: 앞 영상 작업 id */
  afterJobId?: string;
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

export function createVideoService({ llm, provider, store, dailyLimit, unlimited = false, saveResult, endFrames, framePath, readFrame = (f) => readFile(f), onSucceeded }: VideoServiceDeps) {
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
      // 영상 기억: 정리된 장면과 사용자가 본 글을 함께 남긴다 (다음 영상의 연속성·프롬프트 이력)
      ...(input.scene ? { scene: input.scene } : {}),
      sceneText: input.prompt,
      durationSec: input.durationSec,
      aspectRatio: input.aspectRatio,
      resolution,
      ...(negativePrompt ? { negativePrompt } : {}),
      ...(input.imageUrl && info.imageReference ? { imageUrl: input.imageUrl } : {}),
    });
    // 이어지는 영상: 내 앞 영상(같은 캐릭터)의 마지막 장면 그림
    const before = input.afterJobId && framePath ? await store.get(owner, input.afterJobId).catch(() => null) : null;
    const previousFramePath = before?.characterId === input.characterId && before.lastFrameUrl ? framePath!(before.lastFrameUrl) : null;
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
        ...(previousFramePath ? { previousFramePath } : {}),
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

  const finishing = new Map<string, Promise<VideoJobRow>>();
  /** 출발 장면 고르기가 진행 중인 작업 (다음 영상 장면 정리가 잠깐 기다린다) */
  const picking = new Map<string, Promise<unknown>>();

  /**
   * 사내 LLM 이 스크린샷을 직접 보고 (후보가 여럿이면 하나를 고르고) 끝 상태를 글로 적는다.
   * 고르지 못하면 지금 출발 장면(맨 끝)을 그대로 둔다. 비용 0 (사내 LLM).
   */
  async function describeFrames(job: VideoJobRow, frames: string[]): Promise<VideoJobRow | null> {
    if (!framePath) return null;
    const images = (await Promise.all(frames.map(async (u) => {
      const file = framePath(u);
      return file ? `data:image/jpeg;base64,${Buffer.from(await readFrame(file)).toString('base64')}` : null;
    }))).filter((x): x is string => !!x);
    if (images.length !== frames.length) return null;
    const scene = job.scene as { characters?: { who?: string; name?: string }[] } | null;
    const characterName = scene?.characters?.find((c) => c.who === 'character')?.name ?? 'the main character';
    const result = await llm.chat({
      messages: [
        { role: 'system', content: endFrameSystemPrompt({ count: frames.length, characterName }) },
        { role: 'user', content: frames.length > 1 ? `Frames 0 to ${frames.length - 1}, in time order.` : 'The last frame.', images },
      ],
      temperature: 0, maxOutputTokens: 400,
    });
    const json = /\{[\s\S]*\}/.exec(result.content)?.[0];
    let parsed: { pick?: unknown; endState?: unknown };
    try { parsed = json ? JSON.parse(json) : {}; } catch { return null; }
    const pick = typeof parsed.pick === 'number' && Number.isInteger(parsed.pick) && parsed.pick >= 0 && parsed.pick < frames.length ? parsed.pick : frames.length - 1;
    const endState = typeof parsed.endState === 'string' ? parsed.endState.replace(/\s+/g, ' ').trim().slice(0, 800) : '';
    if (!endState) return null;
    // 출발 장면 글도 프롬프트에 들어가므로 같은 금지 검사를 거친다
    if (promptBlockReason(endState)) return null;
    return store.update(job.id, { lastFrameUrl: frames[pick]!, endState });
  }

  /** 유저가 출발 장면을 직접 고른다 → 그 장면의 끝 상태를 다시 적는다 */
  async function chooseFrame(owner: VideoOwner, id: string, index: number): Promise<VideoJobRow | null> {
    const job = await store.get(owner, id);
    const frames = job ? frameList(job) : [];
    const url = frames[index];
    if (!job || !url) return null;
    await picking.get(id)?.catch(() => null);
    const moved = await store.update(id, { lastFrameUrl: url, endState: null });
    return (await describeFrames(moved, [url]).catch(() => null)) ?? moved;
  }

  /** 다음 영상 장면 정리에 쓸 앞 영상의 끝 상태 (고르는 중이면 잠깐 기다린다) */
  async function endStateOf(owner: VideoOwner, id: string, characterId: string): Promise<string | undefined> {
    await picking.get(id)?.catch(() => null);
    const job = await store.get(owner, id);
    return job && job.characterId === characterId && job.endState ? job.endState : undefined;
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
      if (s.state === 'succeeded') {
        // 여러 화면이 동시에 조회해도 완료 처리(마지막 장면 뽑기·기억 저장)는 한 번만
        const running = finishing.get(job.id);
        if (running) return running;
        const done = (async () => {
          const resultUrl = await keepResult(ref, s.url);
          const frames = endFrames && resultUrl.startsWith('/') ? await endFrames(job.id, resultUrl).catch(() => []) : [];
          // 우선 맨 끝 장면을 출발 장면으로 두고, 사내 LLM 이 더 좋은 장면을 고르면 바꾼다 (기다리지 않는다)
          const saved = await store.update(job.id, { status: 'SUCCEEDED', resultUrl, ...(frames.length ? { lastFrameUrl: frames.at(-1)!, frameUrls: frames } : {}) });
          try { onSucceeded?.(saved); } catch { /* 기억 저장 실패는 영상에 영향 없음 */ }
          if (frames.length) picking.set(job.id, describeFrames(saved, frames).catch(() => null).finally(() => picking.delete(job.id)));
          return saved;
        })().finally(() => finishing.delete(job.id));
        finishing.set(job.id, done);
        return done;
      }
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
    chooseFrame,
    endStateOf,
    /**
     * 예전 영상: 저장소로 받기 전(업체 주소만 남은) 완성 영상을 지금 받아 둔다. 업체 주소가 이미 막혔으면 그대로 둔다.
     * 숏츠 공개처럼 오래 남아야 하는 곳에 올리기 전에 쓴다. 돌려주는 값은 (바뀌었으면 새) 작업.
     */
    async keepStored(owner: VideoOwner, id: string): Promise<VideoJobRow | null> {
      const job = await store.get(owner, id);
      if (!job || job.status !== 'SUCCEEDED' || !job.resultUrl || job.resultUrl.startsWith('/')) return job;
      const ref = { id: job.id, providerJobId: job.providerJobId ?? '', createdAt: job.createdAt, aspectRatio: job.aspectRatio, provider: job.provider };
      const url = await keepResult(ref, job.resultUrl);
      return url === job.resultUrl ? job : store.update(job.id, { resultUrl: url });
    },
    /** 영상 기억: 이 캐릭터와 만든 완성 영상들 (장면 포함) */
    story: (owner: VideoOwner, characterId: string) => store.story(owner, characterId, 30),
  };
}

export type VideoService = ReturnType<typeof createVideoService>;
