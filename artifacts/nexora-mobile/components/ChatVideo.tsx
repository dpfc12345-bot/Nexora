import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  VIDEO_LIMITS,
  videoDraftResponseSchema,
  videoFormatResponseSchema,
  videoIdeasResponseSchema,
  videoJobResponseSchema,
  videoModelsResponseSchema,
  type VideoAspectRatio,
  type VideoDraftResponse,
  type VideoIdea,
  type VideoJob,
  type VideoModelId,
  type VideoModelsResponse,
  type VideoResolution,
  type VideoShot,
  VIDEO_DURATIONS, type VideoStoryResponse } from '@nexora/shared';
import { ApiError, apiRequest } from '@/lib/query-client';
import { mediaUri } from '@/lib/media';
import { useColors } from '@/hooks/useColors';
import { useLocale } from '@/contexts/LocaleContext';
import { chatVideos, toApiMessages, useChat, type ChatThread, type ChatVideo } from '@/contexts/ChatContext';
import { Chip, W } from '@/components/NexoraUI';
import { VideoPlayer, VideoViewer } from '@/components/VideoPlayer';

/**
 * 채팅 → 영상 만들기.
 * 1) 모델 고르기 (+ 원하는 장면을 한 줄로 적을 수 있다)
 * 2) 서버가 최근 대화를 장면으로 정리해 모델용 프롬프트를 만들어 준다 → 확인·수정
 * 3) 생성 시작 → 채팅에 영상 말풍선이 생기고, 완성되면 재생된다
 */

type Copy = {
  open: string; title: string; model: string; focus: string; focusHint: string; prepare: string; preparing: string;
  quality: string; qualityName: (q: VideoResolution) => string;
  scene: string; sceneHint: string; applyScene: string; lineLabel: string; prompt: string; length: string; ratio: string; make: string; making: string; back: string; close: string;
  ideas: string; ideasLoading: string; ideasRetry: string; ideasMore: string; custom: string;
  left: (n: number) => string; mock: string; span: (a: number, b: number) => string; relength: string;
  blocked: Record<'explicit' | 'minor' | 'real_person' | 'no_scene', string>;
  failed: string; limit: string; promptBlocked: string; checkUnavailable: string;
  bubbleRunning: string; bubbleFailed: string; bubbleBlocked: string; expand: string;
  board: string; boardHint: string; cont: string; contSub: (title: string) => string; contOff: string; contNote: (n: number, title: string) => string; clip: (n: number) => string;
  startFrame: string; startFrameHint: string; startFrameBusy: string; frameN: (n: number) => string;
  status: Record<ChatVideo['status'], string>;
};

const KO: Copy = {
  open: '영상으로 만들기', title: '대화를 영상으로', model: '영상 모델', focus: '원하는 장면 (선택)', focusHint: '예: 비 오는 날 우산 같이 쓰는 장면',
  prepare: '장면 만들기', preparing: '대화를 장면으로 정리하는 중…', scene: '정리된 장면 (고칠 수 있어요)', sceneHint: '장면을 고친 뒤 아래 버튼을 누르면 프롬프트가 다시 만들어져요', applyScene: '장면 수정 반영', lineLabel: '대사', prompt: '프롬프트 (고칠 수 있어요)',
  quality: '화질', qualityName: (q) => ({ '480p': '480p 절약', '540p': '540p 절약', '720p': '720p 일반', '768p': '768p 일반', '1080p': '1080p 고화질', '1440p': '1440p 초고화질' })[q],
  length: '길이', ratio: '비율', make: '영상 만들기', making: '시작하는 중…', back: '다시 고르기', close: '닫기',
  ideas: '이런 장면은 어때요?', ideasLoading: '대화를 살펴보고 장면을 고르는 중…', ideasRetry: '장면 추천을 불러오지 못했어요. 다시 시도',
  ideasMore: '다른 장면 추천받기', custom: '원하는 장면 직접 적기',
  left: (n) => `오늘 ${n}번 더 만들 수 있어요`, span: (a, b) => `${a}–${b}초`, relength: '길이를 바꾸면 장면을 다시 나눠요',
  mock: '테스트 모드: 실제 영상 대신 움직이는 테스트 그림이 나와요',
  blocked: {
    explicit: '이 대화는 영상으로 만들 수 없는 장면이에요. 원하는 장면을 따로 적어 보세요.',
    minor: '미성년자가 나오는 영상은 만들 수 없어요.',
    real_person: '실존 인물(연예인·유명인 등)이나 닮은 사람은 영상으로 만들 수 없어요.',
    no_scene: '장면을 정리하지 못했어요. 원하는 장면을 적고 다시 시도해 주세요.',
  },
  failed: '지금은 장면을 만들 수 없어요. 잠시 후 다시 시도해 주세요.', limit: '오늘 만들 수 있는 영상을 모두 썼어요.',
  promptBlocked: '프롬프트에 영상으로 만들 수 없는 내용이 있어요.', checkUnavailable: '지금은 프롬프트를 확인할 수 없어요. 잠시 후 다시 시도해 주세요.',
  expand: '크게 보기', bubbleRunning: '영상 만드는 중…', bubbleFailed: '영상을 만들지 못했어요', bubbleBlocked: '영상으로 만들 수 없는 장면이에요',
  board: '스토리보드', boardHint: '이 채팅방에서 만든 영상이 순서대로 이어져요', cont: '앞 영상에서 이어 찍기', contSub: (t) => `'${t}'의 마지막 장면에서 바로 이어져요. 장소·시간·옷차림도 그대로예요`,
  contOff: '새 장면으로 따로 찍기', contNote: (n, t) => `${n}번째 장면 · '${t}'에서 이어져요`, clip: (n) => `${n}`,
  startFrame: '이어서 시작할 장면', startFrameHint: 'AI가 앞 영상 끝에서 얼굴이 잘 보이는 장면을 골랐어요. 다른 장면을 누르면 바꿀 수 있어요.', startFrameBusy: '장면을 읽는 중…', frameN: (n) => `${n}번째 장면`,
  status: { QUEUED: '대기', RUNNING: '만드는 중', SUCCEEDED: '완성', FAILED: '실패', BLOCKED: '불가' },
};
const EN: Copy = {
  open: 'Make a video', title: 'Turn this chat into a video', model: 'Video model', focus: 'Scene you want', focusHint: 'e.g. sharing an umbrella in the rain',
  prepare: 'Prepare scene', preparing: 'Turning your chat into a scene…', scene: 'Scene (you can edit it)', sceneHint: 'After editing, tap the button below to rebuild the prompt', applyScene: 'Apply scene edits', lineLabel: 'Line', prompt: 'Prompt (you can edit it)',
  quality: 'Quality', qualityName: (q) => ({ '480p': '480p', '540p': '540p', '720p': '720p', '768p': '768p', '1080p': '1080p HD', '1440p': '1440p 2K' })[q],
  length: 'Length', ratio: 'Ratio', make: 'Make video', making: 'Starting…', back: 'Choose again', close: 'Close',
  ideas: 'How about one of these?', ideasLoading: 'Reading your chat for good scenes…', ideasRetry: 'Couldn’t load suggestions. Try again',
  ideasMore: 'Suggest other scenes', custom: 'Or describe your own scene',
  left: (n) => `${n} more today`, span: (a, b) => `${a}–${b}s`, relength: 'Changing the length re-splits the scene',
  mock: 'Test mode: you get a moving test image instead of a real video',
  blocked: {
    explicit: 'This part of the chat can’t be made into a video. Describe the scene you want instead.',
    minor: 'Videos can’t include minors.',
    real_person: 'Videos can’t show real people (celebrities, public figures) or lookalikes.',
    no_scene: 'Couldn’t find a scene. Describe the one you want and try again.',
  },
  failed: 'The scene couldn’t be prepared right now. Try again in a moment.', limit: 'You’ve used today’s videos.',
  promptBlocked: 'The prompt contains something that can’t be made into a video.', checkUnavailable: 'The prompt couldn’t be checked right now. Try again in a moment.',
  expand: 'Full screen', bubbleRunning: 'Making your video…', bubbleFailed: 'The video couldn’t be made', bubbleBlocked: 'This scene can’t be made into a video',
  board: 'Storyboard', boardHint: 'Videos from this chat, in order', cont: 'Continue from the last video', contSub: (t) => `Picks up right where '${t}' ended, in the same place, time and outfits`,
  contOff: 'Shoot a separate scene', contNote: (n, t) => `Scene ${n} · continues from '${t}'`, clip: (n) => `${n}`,
  startFrame: 'Start from this frame', startFrameHint: 'AI picked a clear frame from the end of the last video. Tap another one to change it.', startFrameBusy: 'Reading the frame…', frameN: (n) => `Frame ${n}`,
  status: { QUEUED: 'Queued', RUNNING: 'Making', SUCCEEDED: 'Done', FAILED: 'Failed', BLOCKED: 'Blocked' },
};
const useCopy = () => (useLocale().locale === 'ko' ? KO : EN);

const DEFAULT_DURATIONS: number[] = [...VIDEO_DURATIONS];
/** 구간 입력칸 높이: 글 길이로 줄 수를 어림한다 (한 줄 약 40자, 줄 높이 19, 위아래 여백 16). 넘치면 칸 안에서 스크롤된다. */
const shotBoxHeight = (text: string) => 16 + 19 * Math.min(6, Math.max(1, Math.ceil(text.length / 40)));

const newRequestId = () => `vid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;

const toChatVideo = (job: VideoJob, title?: string, cast?: ChatVideo['cast'], extra?: Pick<ChatVideo, 'continuity' | 'after'>): ChatVideo => ({
  id: job.id, createdAt: Date.parse(job.createdAt) || Date.now(), model: job.model, status: job.status,
  url: job.url, error: job.error, aspectRatio: job.aspectRatio, ...(title ? { title } : {}), ...(cast?.length ? { cast } : {}),
  ...(extra?.continuity ? { continuity: extra.continuity } : {}), ...(extra?.after ? { after: extra.after } : {}),
});

/** 장면 → 다음 영상이 이어받을 연속성 정보 (마지막 구간에서 일어난 일이 다음 영상의 시작점) */
const continuityOf = (scene: NonNullable<VideoDraftResponse['scene']>): NonNullable<ChatVideo['continuity']> => {
  const last = scene.shots[scene.shots.length - 1];
  return {
    title: scene.title.slice(0, 120), setting: scene.setting.slice(0, 300), time: scene.time.slice(0, 80), lighting: scene.lighting.slice(0, 120),
    ending: `${last?.action ?? ''}${last?.line ? ` ("${last.line}")` : ''}`.slice(0, 400),
  };
};

/** 스토리보드: 이 채팅방에서 만든 영상 (실패·불가 제외, 오래된 것부터) */
const storyboardOf = (videos: ChatVideo[] | undefined) =>
  [...(videos ?? [])].filter((v) => v.status !== 'FAILED' && v.status !== 'BLOCKED').sort((a, b) => a.createdAt - b.createdAt);

/**
 * 이 채팅방의 앞선 영상에 나온 인물 (최근 영상 우선, 같은 사람은 한 번만).
 * 다음 영상에서 같은 사람은 같은 모습으로 나온다. 캐릭터와 상대역(사용자)은 한 명씩만 (가장 최근 모습).
 */
function castFrom(videos: ChatVideo[] | undefined): NonNullable<ChatVideo['cast']> {
  const seen = new Set<string>();
  const out: NonNullable<ChatVideo['cast']> = [];
  for (const v of [...(videos ?? [])].sort((a, b) => b.createdAt - a.createdAt)) {
    if (v.status === 'FAILED' || v.status === 'BLOCKED') continue;
    for (const m of v.cast ?? []) {
      const key = m.who === 'other' ? `other:${m.name.trim().toLowerCase()}` : m.who;
      if (seen.has(key) || out.length >= 6) continue;
      seen.add(key);
      out.push({ name: m.name.slice(0, 60), who: m.who, appearance: m.appearance.slice(0, 300) });
    }
  }
  return out;
}

/** 떠 있는 영상 버튼의 접근성 이름 */
export const videoOpenLabel = (locale: string) => (locale === 'ko' ? KO.open : EN.open);

export function VideoSheet({ visible, onClose, characterId, thread }: { visible: boolean; onClose: () => void; characterId: string; thread: ChatThread }) {
  const colors = useColors();
  const copy = useCopy();
  const { locale } = useLocale();
  const chat = useChat();
  const [models, setModels] = useState<VideoModelsResponse | null>(null);
  const [model, setModel] = useState<VideoModelId>('vivix');
  const [focus, setFocus] = useState('');
  const [draft, setDraft] = useState<VideoDraftResponse | null>(null);
  const [prompt, setPrompt] = useState('');
  const [duration, setDuration] = useState(5);
  const [ratio, setRatio] = useState<VideoAspectRatio>('9:16');
  const [resolution, setResolution] = useState<VideoResolution | null>(null);
  const [busy, setBusy] = useState<'draft' | 'job' | 'format' | null>(null);
  /** 사용자가 고치는 장면 구간 (반영 버튼을 누르면 프롬프트를 다시 만든다) */
  const [shots, setShots] = useState<VideoShot[]>([]);
  const [shotsDirty, setShotsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<VideoIdea[] | null>(null);
  const [ideasState, setIdeasState] = useState<'loading' | 'error' | 'done'>('loading');
  const [ideasNote, setIdeasNote] = useState<string | null>(null);
  const board = storyboardOf(chatVideos(thread));
  /** 이어 찍을 앞 영상 (연속성 정보가 있는 가장 최근 영상) */
  const prevClip = [...board].reverse().find((v) => v.continuity);
  const [continueOn, setContinueOn] = useState(true);
  const continuing = continueOn && !!prevClip?.continuity;
  /** 이어서 시작할 장면: 앞 영상 끝 2초 스크린샷 후보와 지금 고른 것 (서버가 자동으로 고르고, 유저가 바꿀 수 있다) */
  const [startFrames, setStartFrames] = useState<{ frames: string[]; chosen?: string } | null>(null);
  const [frameBusy, setFrameBusy] = useState(false);
  useEffect(() => {
    if (!visible || !prevClip) { setStartFrames(null); return; }
    let alive = true;
    apiRequest(`v1/video/jobs/${encodeURIComponent(prevClip.id)}`).then((r) => {
      const { job } = videoJobResponseSchema.parse(r);
      if (alive) setStartFrames(job.frames?.length ? { frames: job.frames, ...(job.lastFrameUrl ? { chosen: job.lastFrameUrl } : {}) } : null);
    }).catch(() => { if (alive) setStartFrames(null); });
    return () => { alive = false; };
  }, [visible, prevClip?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  async function chooseFrame(index: number) {
    if (!prevClip || frameBusy) return;
    setFrameBusy(true);
    try {
      const { job } = videoJobResponseSchema.parse(await apiRequest(`v1/video/jobs/${encodeURIComponent(prevClip.id)}/frame`, { method: 'POST', body: JSON.stringify({ index }) }));
      setStartFrames((old) => (old ? { ...old, ...(job.lastFrameUrl ? { chosen: job.lastFrameUrl } : {}) } : old));
      // 장면을 바꿨으면 초안도 그 장면에서 다시 정리해야 한다
      if (draft) setDraft(null);
    } catch { setError(copy.failed); } finally { setFrameBusy(false); }
  }
  /** 지금 초안에 쓴 장면 설명 (길이를 바꿔 다시 나눌 때 그대로 쓴다) */
  const [usedFocus, setUsedFocus] = useState('');

  const recentMessages = () =>
    toApiMessages(thread.turns, VIDEO_LIMITS.maxMessages).map((m) => ({ ...m, content: m.content.slice(0, VIDEO_LIMITS.maxMessageLength) }));

  async function loadIdeas() {
    setIdeasState('loading'); setIdeasNote(null);
    try {
      const res = videoIdeasResponseSchema.parse(await apiRequest('v1/video/ideas', {
        method: 'POST',
        body: JSON.stringify({
          characterId, locale, messages: recentMessages(),
          ...(thread.worldId ? { worldId: thread.worldId } : {}),
          ...(thread.memory ? { memory: thread.memory.slice(0, 2000) } : {}),
          ...(thread.character.custom ? { customCharacter: thread.character.custom } : {}),
        }),
      }));
      setIdeas(res.ideas);
      setIdeasNote(res.blocked ? copy.blocked[res.blocked] : null);
      setIdeasState('done');
    } catch {
      setIdeasState('error');
    }
  }

  useEffect(() => {
    if (!visible) return;
    setDraft(null); setError(null); setBusy(null); setIdeas(null);
    apiRequest('v1/video/models').then((r) => {
      const res = videoModelsResponseSchema.parse(r);
      setModels(res);
      // 서버가 제공하는 모델만 고를 수 있다 (지금은 Vivix 하나)
      const first = res.models[0];
      if (first) setModel((m) => (res.models.some((x) => x.id === m) ? m : first.id));
    }).catch(() => setModels(null));
    void loadIdeas();
    // 시트를 열 때마다 최신 대화로 다시 추천한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const info = models?.models.find((m) => m.id === model);

  async function prepare(durationSec = duration, sceneFocus = focus.trim()) {
    setBusy('draft'); setError(null); setDuration(durationSec);
    try {
      const messages = recentMessages();
      const res = videoDraftResponseSchema.parse(await apiRequest('v1/video/draft', {
        method: 'POST',
        body: JSON.stringify({
          characterId, model, locale, messages, durationSec,
          ...(thread.worldId ? { worldId: thread.worldId } : {}),
          ...(castFrom(chatVideos(thread)).length ? { cast: castFrom(chatVideos(thread)) } : {}),
          ...(continuing ? { previous: prevClip!.continuity, afterJobId: prevClip!.id } : {}),
          ...(thread.memory ? { memory: thread.memory.slice(0, 2000) } : {}),
          ...(sceneFocus ? { focus: sceneFocus.slice(0, 300) } : {}),
          ...(thread.character.custom ? { customCharacter: thread.character.custom } : {}),
        }),
      }));
      if (res.blocked) { setError(copy.blocked[res.blocked]); if (draft) setDuration(draft.durationSec); return; }
      setUsedFocus(sceneFocus);
      setDraft(res); setPrompt(res.prompt); setDuration(res.durationSec); setRatio(res.aspectRatio);
      setShots(res.scene?.shots ?? []); setShotsDirty(false);
    } catch {
      setError(copy.failed);
      if (draft) setDuration(draft.durationSec);
    } finally { setBusy(null); }
  }

  const editShot = (i: number, patch: Partial<VideoShot>) => {
    setShots((prev) => prev.map((s, j) => (j === i ? { ...s, ...patch } : s)));
    setShotsDirty(true);
  };

  /** 고친 장면 → 같은 규칙으로 프롬프트를 다시 만든다 (서버, 비용 0) */
  async function applyShots(): Promise<{ prompt: string; draft: VideoDraftResponse } | null> {
    if (!draft?.scene) return null;
    setBusy('format'); setError(null);
    try {
      const scene = { ...draft.scene, shots: shots.map((s) => ({ ...s, action: s.action.trim() || '…', ...(s.line !== undefined ? { line: s.line.trim() } : {}) })).map(({ line, ...s }) => (line ? { ...s, line } : s)) };
      const res = videoFormatResponseSchema.parse(await apiRequest('v1/video/format', { method: 'POST', body: JSON.stringify({ model: draft.model, scene }) }));
      if (res.blocked) { setError(copy.blocked[res.blocked]); return null; }
      const next = { ...draft, scene, prompt: res.prompt, ...(res.negativePrompt ? { negativePrompt: res.negativePrompt } : {}) };
      setDraft(next); setPrompt(res.prompt); setShotsDirty(false);
      return { prompt: res.prompt, draft: next };
    } catch {
      setError(copy.failed);
      return null;
    } finally { setBusy(null); }
  }

  async function make() {
    if (!draft) return;
    // 장면을 고치고 반영을 안 눌렀으면 먼저 반영한다
    let current = { prompt, draft };
    if (shotsDirty) {
      const applied = await applyShots();
      if (!applied) return;
      current = applied;
    }
    const draftNow = current.draft;
    setBusy('job'); setError(null);
    try {
      const { job } = videoJobResponseSchema.parse(await apiRequest('v1/video/jobs', {
        method: 'POST',
        body: JSON.stringify({
          characterId, model: draftNow.model, prompt: current.prompt.trim(), ...(draftNow.scene ? { scene: draftNow.scene } : {}), durationSec: duration, aspectRatio: ratio, requestId: newRequestId(),
          ...(resolution ?? info?.resolutions[0] ? { resolution: resolution ?? info?.resolutions[0] } : {}),
          ...(draftNow.negativePrompt ? { negativePrompt: draftNow.negativePrompt } : {}),
          // 이어지는 영상: 서버가 앞 영상의 마지막 장면 그림을 함께 보내 얼굴·자세·머리 모양을 이어 간다
          ...(continuing && prevClip ? { afterJobId: prevClip.id } : {}),
        }),
      }));
      chat.upsertVideo(characterId, toChatVideo(job, draftNow.scene?.title, draftNow.scene?.characters, {
        ...(draftNow.scene ? { continuity: continuityOf(draftNow.scene) } : {}),
        ...(continuing && prevClip ? { after: prevClip.id } : {}),
      }));
      onClose();
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      setError(code === 'VIDEO_DAILY_LIMIT' ? copy.limit : code === 'VIDEO_PROMPT_BLOCKED' ? copy.promptBlocked : code === 'VIDEO_REAL_PERSON_BLOCKED' ? copy.blocked.real_person : code === 'VIDEO_CHECK_UNAVAILABLE' ? copy.checkUnavailable : err instanceof Error && err.message ? err.message : copy.failed);
    } finally { setBusy(null); }
  }

  const label = (t: string) => <Text style={{ color: colors.mutedForeground, fontSize: 12, fontWeight: W.semibold, marginTop: 14, marginBottom: 6 }}>{t}</Text>;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={copy.close} />
      <View testID="video-sheet" style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
        <View style={styles.head}>
          <Ionicons name="videocam" size={18} color={colors.accent} />
          <Text style={{ flex: 1, color: colors.foreground, fontSize: 16, fontWeight: W.semibold }}>{copy.title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={copy.close} onPress={onClose} hitSlop={8}>
            <Ionicons name="close" size={22} color={colors.mutedForeground} />
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 20 }}>
          {models && (!models.unlimited || models.provider === 'mock') ? (
            <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 4 }}>
              {[models.unlimited ? '' : copy.left(models.remainingToday), models.provider === 'mock' ? copy.mock : ''].filter(Boolean).join(' · ')}
            </Text>
          ) : null}

          {!draft && board.length ? <>
            {label(copy.board)}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} testID="video-storyboard" contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
              {board.map((v, i) => (
                <React.Fragment key={v.id}>
                  {i > 0 ? <Ionicons name={v.after === board[i - 1]!.id ? 'arrow-forward' : 'ellipsis-horizontal'} size={14} color={colors.mutedForeground} /> : null}
                  <View testID={`video-board-${i}`} style={[styles.clip, { borderColor: v.id === prevClip?.id && continuing ? colors.accent : colors.glassLine, backgroundColor: colors.glass }]}>
                    <Text style={{ color: colors.accent, fontSize: 11, fontWeight: W.bold }}>{copy.clip(i + 1)} · {copy.status[v.status]}</Text>
                    <Text numberOfLines={2} style={{ color: colors.foreground, fontSize: 12.5, marginTop: 2 }}>{v.title ?? '—'}</Text>
                  </View>
                </React.Fragment>
              ))}
              <Ionicons name="arrow-forward" size={14} color={colors.mutedForeground} />
              <View style={[styles.clip, { borderColor: colors.primaryLine, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' }]}>
                <Ionicons name="add" size={18} color={colors.accent} />
              </View>
            </ScrollView>
            <Text style={{ color: colors.mutedForeground, fontSize: 11.5, marginTop: 4 }}>{copy.boardHint}</Text>
            {prevClip?.continuity ? (
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
                <Pressable testID="video-continue" accessibilityRole="radio" accessibilityState={{ checked: continueOn }} onPress={() => setContinueOn(true)}
                  style={[styles.contOpt, { borderColor: continueOn ? colors.accent : colors.glassLine, backgroundColor: continueOn ? colors.primarySoft : colors.glass }]}>
                  <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: W.semibold }}>🎬 {copy.cont}</Text>
                  <Text style={{ color: colors.mutedForeground, fontSize: 11.5, marginTop: 2, lineHeight: 16 }}>{copy.contSub(prevClip.title ?? prevClip.continuity.title)}</Text>
                </Pressable>
                <Pressable testID="video-continue-off" accessibilityRole="radio" accessibilityState={{ checked: !continueOn }} onPress={() => setContinueOn(false)}
                  style={[styles.contOpt, { flex: 0.6, borderColor: !continueOn ? colors.accent : colors.glassLine, backgroundColor: !continueOn ? colors.primarySoft : colors.glass }]}>
                  <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: W.semibold }}>{copy.contOff}</Text>
                </Pressable>
              </View>
            ) : null}
            {continuing && startFrames ? (
              <View testID="video-start-frames" style={{ marginTop: 10 }}>
                <Text style={{ color: colors.foreground, fontSize: 12.5, fontWeight: W.semibold }}>{copy.startFrame}</Text>
                <Text style={{ color: colors.mutedForeground, fontSize: 11.5, marginTop: 2, lineHeight: 16 }}>{frameBusy ? copy.startFrameBusy : copy.startFrameHint}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingTop: 6 }}>
                  {startFrames.frames.map((f, i) => {
                    const on = f === startFrames.chosen;
                    return (
                      <Pressable key={f} testID={`video-start-frame-${i}`} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: frameBusy }} accessibilityLabel={copy.frameN(i + 1)}
                        disabled={frameBusy} onPress={() => void chooseFrame(i)}
                        style={[styles.frame, { borderColor: on ? colors.accent : colors.glassLine, opacity: frameBusy && !on ? 0.5 : 1 }]}>
                        <Image source={{ uri: mediaUri(f) }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                        {on ? <View style={[styles.frameCheck, { backgroundColor: colors.accent }]}><Ionicons name="checkmark" size={12} color="#fff" /></View> : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}
          </> : null}

          {!draft ? <>
            {label(copy.model)}
            <View style={styles.chips}>
              {(models?.models ?? []).map((m) => (
                <Chip key={m.id} testID={`video-model-${m.id}`} label={m.label} selected={model === m.id} onPress={() => setModel(m.id)} />
              ))}
            </View>

            {label(copy.ideas)}
            {ideasState === 'loading' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 }}>
                <ActivityIndicator color={colors.accent} />
                <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>{copy.ideasLoading}</Text>
              </View>
            ) : ideasState === 'error' ? (
              <Pressable accessibilityRole="button" onPress={() => void loadIdeas()} style={{ paddingVertical: 8 }}>
                <Text style={{ color: colors.accent, fontSize: 13.5 }}>{copy.ideasRetry}</Text>
              </Pressable>
            ) : (
              <View testID="video-ideas" style={{ gap: 8 }}>
                {(ideas ?? []).map((idea, i) => (
                  <Pressable key={`${i}-${idea.title}`} testID={`video-idea-${i}`} accessibilityRole="button" disabled={!!busy}
                    onPress={() => void prepare(idea.durationSec, idea.focus)}
                    style={({ pressed }) => [styles.idea, { borderColor: colors.glassLine, backgroundColor: pressed ? colors.primaryLine : colors.glass, opacity: busy ? 0.6 : 1 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ flex: 1, color: colors.foreground, fontSize: 14.5, fontWeight: W.semibold }}>{idea.title}</Text>
                      <Text style={{ color: colors.accent, fontSize: 12, fontWeight: W.semibold }}>{idea.durationSec}s</Text>
                    </View>
                    <Text style={{ color: colors.secondaryForeground, fontSize: 13, lineHeight: 19, marginTop: 3 }}>{idea.summary}</Text>
                  </Pressable>
                ))}
                {ideasNote ? <Text style={{ color: colors.mutedForeground, fontSize: 12.5, lineHeight: 18 }}>{ideasNote}</Text> : null}
                <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => void loadIdeas()} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
                  <Text style={{ color: colors.accent, fontSize: 13, fontWeight: W.medium }}>↻ {copy.ideasMore}</Text>
                </Pressable>
              </View>
            )}
            {busy === 'draft' ? <Text style={{ color: colors.mutedForeground, fontSize: 12, textAlign: 'center', marginTop: 8 }}>{copy.preparing}</Text> : null}

            {label(copy.custom)}
            <TextInput testID="video-focus" value={focus} onChangeText={setFocus} placeholder={copy.focusHint} placeholderTextColor={colors.mutedForeground} maxLength={300}
              style={[styles.input, { color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.glass }]} />
            <View style={[styles.chips, { marginTop: 8 }]}>
              {(info?.durations ?? DEFAULT_DURATIONS).map((d) => <Chip key={d} testID={`video-length-${d}`} label={`${d}s`} selected={duration === d} onPress={() => setDuration(d)} />)}
            </View>
            <Pressable testID="video-prepare" accessibilityRole="button" disabled={!!busy || !focus.trim()} onPress={() => void prepare()}
              style={[styles.primary, { backgroundColor: colors.primary, opacity: busy || !focus.trim() ? 0.6 : 1 }]}>
              {busy === 'draft' ? <ActivityIndicator color={colors.primaryForeground} /> : <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold, fontSize: 15 }}>{copy.prepare}</Text>}
            </Pressable>
          </> : <>
            {continuing && prevClip?.continuity ? (
              <Text testID="video-continue-note" style={{ color: colors.accent, fontSize: 12, fontWeight: W.semibold, marginTop: 10 }}>🎬 {copy.contNote(board.length + 1, prevClip.title ?? prevClip.continuity.title)}</Text>
            ) : null}
            {draft.scene ? <>
              {label(copy.scene)}
              <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: W.semibold }}>{draft.scene.title}</Text>
              <View testID="video-shots" style={{ marginTop: 6, gap: 8 }}>
                {shots.map((s, i) => (
                  <View key={`${s.start}-${s.end}`} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                    <Text style={{ color: colors.accent, fontSize: 12, fontWeight: W.semibold, minWidth: 52, marginTop: 9 }}>{copy.span(s.start, s.end)}</Text>
                    <View style={{ flex: 1, gap: 4 }}>
                      <TextInput testID={`video-shot-${i}`} value={s.action} onChangeText={(t) => editShot(i, { action: t })} multiline maxLength={240}
                        style={[styles.input, styles.shot, { color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.glass, height: shotBoxHeight(s.action) }]} />
                      {s.line !== undefined ? (
                        <TextInput testID={`video-line-${i}`} value={s.line} onChangeText={(t) => editShot(i, { line: t })} maxLength={120}
                          accessibilityLabel={copy.lineLabel} placeholder={copy.lineLabel} placeholderTextColor={colors.mutedForeground}
                          style={[styles.input, styles.shot, { color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.glass }]} />
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
              {shotsDirty ? <>
                <Text style={{ color: colors.mutedForeground, fontSize: 11.5, marginTop: 6 }}>{copy.sceneHint}</Text>
                <Pressable testID="video-apply-scene" accessibilityRole="button" disabled={!!busy} onPress={() => void applyShots()}
                  style={[styles.secondaryBtn, { borderColor: colors.primaryLine, opacity: busy ? 0.6 : 1 }]}>
                  {busy === 'format' ? <ActivityIndicator color={colors.primary} /> : <Text style={{ color: colors.primary, fontWeight: W.semibold, fontSize: 14 }}>{copy.applyScene}</Text>}
                </Pressable>
              </> : null}
            </> : null}
            {label(copy.prompt)}
            <TextInput testID="video-prompt" value={prompt} onChangeText={setPrompt} multiline maxLength={VIDEO_LIMITS.maxPromptLength}
              style={[styles.input, styles.prompt, { color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.glass }]} />
            {label(copy.length)}
            <View style={styles.chips}>
              {(info?.durations ?? DEFAULT_DURATIONS).map((d) => (
                <Chip key={d} label={`${d}s`} selected={duration === d} onPress={() => { if (d === duration || busy) return; void prepare(d, usedFocus); }} />
              ))}
            </View>
            <Text style={{ color: colors.mutedForeground, fontSize: 11.5, marginTop: 4 }}>{busy === 'draft' ? copy.preparing : copy.relength}</Text>
            {label(copy.ratio)}
            <View style={styles.chips}>
              {(info?.aspectRatios ?? ['9:16', '16:9', '1:1']).map((r) => <Chip key={r} label={r} selected={ratio === r} onPress={() => setRatio(r)} />)}
            </View>
            {info?.resolutions.length ? <>
              {label(copy.quality)}
              <View style={styles.chips}>
                {info.resolutions.map((q) => (
                  <Chip key={q} testID={`video-quality-${q}`} label={copy.qualityName(q)} selected={(resolution ?? info.resolutions[0]) === q} onPress={() => setResolution(q)} />
                ))}
              </View>
            </> : null}
            <Pressable testID="video-make" accessibilityRole="button" disabled={!!busy || prompt.trim().length < 10} onPress={() => void make()}
              style={[styles.primary, { backgroundColor: colors.primary, opacity: busy || prompt.trim().length < 10 ? 0.6 : 1 }]}>
              {busy === 'job' ? <ActivityIndicator color={colors.primaryForeground} /> : <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold, fontSize: 15 }}>{copy.make}</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => { setDraft(null); setError(null); }} style={{ alignItems: 'center', paddingVertical: 10 }}>
              <Text style={{ color: colors.accent, fontSize: 13.5, fontWeight: W.medium }}>{copy.back}</Text>
            </Pressable>
          </>}
          {error ? <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 13, lineHeight: 19, marginTop: 10 }}>{error}</Text> : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** 진행 중인 영상은 몇 초마다 상태를 물어 갱신한다 */
/**
 * 영상 기억 되살리기: 서버에 남아 있는 이 캐릭터와의 완성 영상(장면·인물·마지막 순간 포함)을 불러와,
 * 이 기기에 없는 것만 채팅방에 다시 넣는다. 기기를 바꾸거나 브라우저 저장소를 지워도 영상과 이어 찍기가 이어진다.
 * 채팅방을 열 때 한 번만 부른다 (실패해도 채팅에는 영향 없음).
 */
export function useVideoRestore(characterId: string | undefined, ready: boolean) {
  const chat = useChat();
  const chatRef = useRef(chat);
  chatRef.current = chat;
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (!characterId || !ready || done.current === characterId) return;
    done.current = characterId;
    let alive = true;
    apiRequest<VideoStoryResponse>(`v1/video/story?characterId=${encodeURIComponent(characterId)}`)
      .then((res) => {
        if (!alive) return;
        const have = new Set((chatRef.current.getThread(characterId)?.videos ?? []).map((v) => v.id));
        for (const clip of res.clips) {
          if (have.has(clip.id)) continue;
          chatRef.current.upsertVideo(characterId, {
            id: clip.id, createdAt: Date.parse(clip.createdAt) || Date.now(), model: clip.model, status: 'SUCCEEDED', url: clip.url, error: null,
            aspectRatio: clip.aspectRatio, title: clip.title, cast: clip.cast, continuity: clip.continuity,
          });
        }
      })
      .catch(() => { done.current = null; });
    return () => { alive = false; };
  }, [characterId, ready]);
}

export function useVideoPolling(characterId: string | undefined, videos: ChatVideo[] | undefined) {
  const chat = useChat();
  const pending = (videos ?? []).filter((v) => v.status === 'QUEUED' || v.status === 'RUNNING').map((v) => v.id).join(',');
  const upsert = useRef(chat.upsertVideo);
  upsert.current = chat.upsertVideo;
  useEffect(() => {
    if (!characterId || !pending) return;
    let alive = true;
    const tick = async () => {
      for (const id of pending.split(',')) {
        try {
          const { job } = videoJobResponseSchema.parse(await apiRequest(`v1/video/jobs/${encodeURIComponent(id)}`));
          if (alive && job.status !== 'QUEUED' && job.status !== 'RUNNING') upsert.current(characterId, toChatVideo(job));
        } catch (err) {
          // 작업이 사라졌으면 (게스트 체험 만료 등) 실패로 표시
          if (alive && err instanceof ApiError && err.status === 404) {
            upsert.current(characterId, { id, createdAt: 0, model: '', status: 'FAILED', url: null, error: null, aspectRatio: '9:16' });
          }
        }
      }
    };
    const timer = setInterval(() => void tick(), 3000);
    void tick();
    return () => { alive = false; clearInterval(timer); };
  }, [characterId, pending]);
}

/** 채팅 안의 영상 말풍선 */
export function VideoBubble({ video }: { video: ChatVideo }) {
  const colors = useColors();
  const copy = useCopy();
  const [full, setFull] = useState(false);
  const [w, h] = video.aspectRatio === '16:9' ? [260, 146] : video.aspectRatio === '1:1' ? [220, 220] : [180, 320];
  const src = mediaUri(video.url);
  const box = [styles.video, { width: w, height: h, backgroundColor: colors.secondary, borderColor: colors.glassLine }];

  if (video.status === 'SUCCEEDED' && src) {
    return (
      <View testID={`chat-video-${video.id}`} style={box}>
        <VideoPlayer src={src} mode="inline" />
        <View style={[styles.badge, { backgroundColor: 'rgba(0,0,0,0.45)' }]}>
          <Ionicons name="videocam" size={11} color="#fff" />
          <Text style={{ color: '#fff', fontSize: 10.5, fontWeight: W.semibold }}>{video.title ?? video.model}</Text>
        </View>
        <Pressable testID={`chat-video-expand-${video.id}`} accessibilityRole="button" accessibilityLabel={copy.expand} onPress={() => setFull(true)}
          style={[styles.expand, { backgroundColor: 'rgba(0,0,0,0.55)' }]}>
          <Ionicons name="expand" size={14} color="#fff" />
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: W.semibold }}>{copy.expand}</Text>
        </Pressable>
        <VideoViewer src={full ? src : null} {...(video.title ? { title: video.title } : {})} onClose={() => setFull(false)} />
      </View>
    );
  }
  const failed = video.status === 'FAILED' || video.status === 'BLOCKED';
  return (
    <View testID={`chat-video-${video.id}`} style={[box, { alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12 }]}>
      {failed ? <Ionicons name="alert-circle-outline" size={22} color={colors.destructive} /> : <ActivityIndicator color={colors.accent} />}
      <Text style={{ color: failed ? colors.destructive : colors.secondaryForeground, fontSize: 12.5, textAlign: 'center' }}>
        {video.status === 'BLOCKED' ? copy.bubbleBlocked : failed ? copy.bubbleFailed : copy.bubbleRunning}
      </Text>
      {video.title && !failed ? <Text numberOfLines={2} style={{ color: colors.mutedForeground, fontSize: 11.5, textAlign: 'center' }}>{video.title}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: 54, height: 96, borderRadius: 8, borderWidth: 2, overflow: 'hidden', backgroundColor: '#000' },
  frameCheck: { position: 'absolute', top: 4, right: 4, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  clip: { width: 112, minHeight: 56, borderWidth: 1, borderRadius: 12, padding: 8 },
  contOpt: { flex: 1, borderWidth: 1.5, borderRadius: 12, padding: 10 },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '88%', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, paddingHorizontal: 16, paddingTop: 14, width: '100%', maxWidth: 560, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  idea: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  shot: { paddingVertical: 7, fontSize: 13, lineHeight: 19 },
  secondaryBtn: { marginTop: 8, borderWidth: 1, borderRadius: 14, paddingVertical: 11, alignItems: 'center' },
  prompt: { minHeight: 150, textAlignVertical: 'top', fontSize: 12.5, lineHeight: 18 },
  primary: { minHeight: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  video: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  expand: { position: 'absolute', right: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  badge: { position: 'absolute', top: 8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2 },
});
