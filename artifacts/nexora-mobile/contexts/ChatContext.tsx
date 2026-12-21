import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  QA_CHAT_LIMITS,
  CHAT_MEMORY_LIMITS,
  chatMemoryResponseSchema,
  GUEST_TRIAL_LIMIT,
  type CreatorState,
  type CustomCharacter,
  guestChatResponseSchema,
  type GuestTrial,
  type AiCharacter,
  type CompanionMode,
  type QaChatMessage,
  type QaChatRequest,
  type QaChatResponse,
  type CreatorBranch,
} from '@nexora/shared';
import { ApiError, apiRequest, queryClient } from '@/lib/query-client';
import { useAuth } from '@/contexts/AuthContext';
import { useLocale, type AppLocale } from '@/contexts/LocaleContext';
import { hasSpeakerLabel } from '@/lib/narration';

/** choices: 게임형 캐릭터가 답장 끝에 붙인 선택지 (화면에 버튼으로, LLM 에는 보내지 않는다) */
export type ChatTurn = QaChatMessage & { id: string; createdAt: number; choices?: string[] };
export type ChatStatus = 'idle' | 'pending' | 'error' | 'cancelled';
export type ChatCharacterSnapshot = Pick<AiCharacter, 'id' | 'name' | 'portrait' | 'occupation' | 'age'> &
  Partial<Pick<AiCharacter, 'gender' | 'openingLine' | 'ko' | 'ja' | 'zh' | 'ar' | 'imageUrl'>> & {
    /** 스튜디오에서 직접 만든 캐릭터 설정 (서버가 이걸로 캐릭터를 연기한다) */
    custom?: CustomCharacter;
    /** 다른 사람이 만들어 공개한 캐릭터: 설정은 서버에 있고, 앱은 이야기 목록·첫 장면만 안다 */
    creator?: { stories?: { id: string; title: string; opening?: string; coverUrl?: string; branches?: CreatorBranch[] }[]; episodic?: boolean; openingLine?: string; status?: { key: string; label: string; initial: number; min: number; max: number }[] };
  };

/** 채팅 중에 만든 영상 (대화 메시지와 별도로 보관하고, 화면에서 시간 순으로 끼워 보여 준다. LLM 에는 보내지 않는다) */
export type ChatVideo = {
  /** 서버 영상 작업 ID */
  id: string;
  createdAt: number;
  model: string;
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'BLOCKED';
  url: string | null;
  error: string | null;
  aspectRatio: string;
  title?: string;
  /** 이 영상에 나온 인물 (다음 영상에서 같은 사람은 같은 모습으로) */
  cast?: { name: string; who: 'character' | 'user' | 'other'; appearance: string }[];
  /** 스토리보드 연속성: 이 영상의 장소·시간·빛과 마지막 장면 (다음 영상이 여기서 이어진다) */
  continuity?: { title: string; setting: string; time: string; lighting: string; ending: string };
  /** 이어 찍은 영상이면 앞 영상 ID */
  after?: string;
};

export type ChatThread = {
  character: ChatCharacterSnapshot;
  turns: ChatTurn[];
  status: ChatStatus;
  error: string | null;
  updatedAt: number;
  guestRequestId?: string;
  requestLocale?: AppLocale;
  /** 장기 기억: 대화창(최근 20개)에서 밀려난 오래된 대화의 요약 메모 */
  memory?: string;
  /** memory 가 turns[0 .. memoryUpto) 까지 담고 있다 */
  memoryUpto?: number;
  videos?: ChatVideo[];
  /** 내가 만든 캐릭터: 고른 이야기(시나리오) ID. 없으면 첫 이야기 */
  scenarioId?: string;
  /** Creator Studio 상태창 값 (서버가 답장마다 계산해 돌려준다) */
  creatorState?: CreatorState;
  /** 레고식 조립: 이 채팅방에서 고른 세계관 id (기본 세계관 또는 uw-…). 없으면 캐릭터의 원래 세계관 */
  worldId?: string;
  /** 마지막으로 리셋한 시각. 그 전에 만든 영상은 '영상' 탭에만 남고 채팅·이어 찍기에는 쓰지 않는다 */
  resetAt?: number;
};

/** 이 채팅(마지막 리셋 이후)에 속한 영상 */
export function chatVideos(thread: Pick<ChatThread, 'videos' | 'resetAt'>): ChatVideo[] {
  const from = thread.resetAt ?? 0;
  return (thread.videos ?? []).filter((v) => v.createdAt >= from);
}

type ChatContextValue = {
  threads: ChatThread[];
  getThread: (characterId: string) => ChatThread | undefined;
  ensureThread: (character: ChatCharacterSnapshot) => void;
  send: (characterId: string, text: string) => void;
  retry: (characterId: string) => void;
  cancel: (characterId: string) => void;
  /** 영상 추가·갱신 (같은 ID 면 덮어쓴다) */
  upsertVideo: (characterId: string, video: ChatVideo) => void;
  /** 대화를 시작하기 전(사용자 메시지 없음)에만: 이야기를 고르면 오프닝 대사도 그 이야기 것으로 바뀐다 */
  chooseScenario: (characterId: string, scenarioId: string, opts?: { nextEpisode?: boolean }) => void;
  /** 레고식 조립: 대화를 시작하기 전(사용자 메시지 없음)에만 세계관을 고를 수 있다. undefined = 원래 세계관 */
  chooseWorld: (characterId: string, worldId: string | undefined) => void;
  /**
   * 채팅 리셋: 대화·기억 요약·상태창·고른 이야기를 지우고 첫 인사부터 다시 시작한다.
   * 서버에 쌓인 이 캐릭터와의 장기 기억도 지운다. 만든 영상은 '영상' 탭에 남는다.
   * 서버 기억 삭제에 실패하면 false (대화는 이미 초기화됨).
   */
  resetThread: (characterId: string) => Promise<boolean>;
  isGuest: boolean;
  guestTrial: GuestTrial | null;
  guestTrialLoading: boolean;
  guestTrialError: string | null;
  trialExhausted: boolean;
  refreshGuestTrial: () => Promise<void>;
};

const ChatContext = createContext<ChatContextValue | null>(null);
const CHAT_MODE: CompanionMode = 'caring';
export const guestTrialQueryKey = ['/v1/guest/session'] as const;
let seq = 0;

// 대화 기록은 이 기기(웹은 브라우저 localStorage)에 계정별로 저장한다. 서버에는 저장하지 않는다.
const chatStorageKey = (owner: string) => `justu.chats.v1.${owner}`;
const MAX_SAVED_THREADS = 60;
const MAX_SAVED_TURNS = 200;
/** 기억 메모를 갱신할 때 대화창에 그대로 남겨 둘 최근 메시지 수 (요약과 겹치게 둔다) */
const MEMORY_KEEP_RECENT = 12;

/** 다음 요청에서 대화창 밖으로 밀려날 메시지가 생기면, 그 앞부분을 요약할 범위 */
export function memoryRange(turnCount: number, upto = 0): { start: number; end: number } | null {
  if (turnCount - upto < QA_CHAT_LIMITS.maxMessages - 1) return null;
  const end = turnCount - MEMORY_KEEP_RECENT;
  const start = Math.max(upto, end - CHAT_MEMORY_LIMITS.maxMessagesPerUpdate);
  return end > start ? { start, end } : null;
}

/**
 * 서버로 보낼 대화: 말풍선 여러 개로 나뉜 연속 메시지는 하나로 합친다
 * (user/assistant 가 번갈아 와야 하는 LLM 템플릿 대비). 최근 limit 개만.
 */
/** 앱 언어에 맞는 오프닝 대사 (그 언어 대사가 없으면 없음) */
function openingFor(c: ChatCharacterSnapshot, locale: string, scenarioId?: string): string | undefined {
  const sheet = c.custom ? { stories: c.custom.scenarios, openingLine: c.custom.openingLine } : c.creator;
  if (sheet) {
    // 서버(customPersona)와 같은 규칙: 고른 이야기 → 첫 이야기, 그 이야기의 첫 장면이 오프닝 대사보다 우선
    const scenario = sheet.stories?.find((s) => s.id === scenarioId) ?? sheet.stories?.[0];
    return scenario?.opening || sheet.openingLine;
  }
  return locale === 'ko' ? c.ko?.openingLine : locale === 'ja' ? c.ja?.openingLine : locale === 'zh' ? c.zh?.openingLine : locale === 'ar' ? c.ar?.openingLine : locale === 'en' ? c.openingLine : undefined;
}

export function toApiMessages(turns: Pick<ChatTurn, 'role' | 'content'>[], limit: number = QA_CHAT_LIMITS.maxMessages): QaChatMessage[] {
  const merged: QaChatMessage[] = [];
  for (const { role, content } of turns) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === role) prev.content = `${prev.content}\n${content}`.slice(0, QA_CHAT_LIMITS.maxContentLength);
    else merged.push({ role, content });
  }
  return merged.slice(-limit);
}

/**
 * 답장을 말풍선으로 나눈다 (실제 메신저처럼). 줄바꿈이 있으면 줄마다,
 * 없으면 세 문장 이상인 긴 답장만 반으로. 최대 3개.
 */
/** 답장 끝의 '▷ ' 줄들을 선택지로 떼어 낸다 (최대 3개, 본문이 비면 그대로 둔다) */
export function splitChoices(reply: string): { body: string; choices: string[] } {
  const lines = reply.trimEnd().split('\n');
  const choices: string[] = [];
  while (lines.length && /^\s*▷\s*/.test(lines[lines.length - 1]!)) choices.unshift(lines.pop()!.replace(/^\s*▷\s*/, '').trim());
  const body = lines.join('\n').trim();
  const picked = choices.filter(Boolean).slice(0, 3).map((c) => c.slice(0, 80));
  return body && picked.length ? { body, choices: picked } : { body: reply.trim(), choices: [] };
}

export function splitReply(reply: string): string[] {
  // 웹소설 형식(서술 + [이름] : "대사")은 한 장면이라 말풍선 하나로
  if (hasSpeakerLabel(reply)) return [reply.trim()];
  let parts = reply.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  if (parts.length === 1 && reply.length > 50) {
    const sentences = reply.split(/(?<=[.!?。！？…~])\s+/u).map((s) => s.trim()).filter(Boolean);
    if (sentences.length >= 3) {
      const mid = Math.ceil(sentences.length / 2);
      parts = [sentences.slice(0, mid).join(' '), sentences.slice(mid).join(' ')];
    }
  }
  if (parts.length > 3) parts = [...parts.slice(0, 2), parts.slice(2).join('\n')];
  return parts.length ? parts : [reply.trim()];
}

/** 다음 말풍선까지 '입력 중' 시간 (글자 수에 비례, 최대 2.2초) */
const typingDelay = (text: string) => Math.min(2200, 500 + text.length * 35);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** 답장이 아직 처리 중일 때 자동 재시도 (5초 간격, 최대 약 60초) */
const PENDING_RETRY_MS = 5000;
const PENDING_RETRIES = 12;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n: number) => String(n).padStart(2, '0');
/** 사용자 기기의 현재 시각 (AI의 시간 감각용) */
function localTimeLabel(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())} ${WEEKDAYS[d.getDay()]}`;
}

function serializeThreads(threads: Record<string, ChatThread>): string {
  const kept = Object.entries(threads)
    .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SAVED_THREADS)
    .map(([id, t]) => [id, {
      ...t,
      turns: t.turns.slice(-MAX_SAVED_TURNS),
      // 앞부분을 잘라 내면 기억 메모가 덮는 범위도 같이 당긴다
      ...(t.memoryUpto ? { memoryUpto: Math.max(0, t.memoryUpto - Math.max(0, t.turns.length - MAX_SAVED_TURNS)) } : {}),
      // 응답 대기 중에 닫히면 다시 열었을 때 '다시 시도'할 수 있게 둔다
      status: t.status === 'pending' ? 'cancelled' : t.status,
    }]);
  return JSON.stringify(Object.fromEntries(kept));
}

function parseThreads(raw: string | null): Record<string, ChatThread> {
  if (!raw) return {};
  try {
    const data = JSON.parse(raw) as Record<string, ChatThread>;
    if (!data || typeof data !== 'object') return {};
    return Object.fromEntries(Object.entries(data).filter(([id, t]) =>
      t && typeof t === 'object' && t.character?.id === id && Array.isArray(t.turns)
      && t.turns.every((x) => x && (x.role === 'user' || x.role === 'assistant') && typeof x.content === 'string')));
  } catch { return {}; }
}
const newId = () => `t${Date.now().toString(36)}${(seq++).toString(36)}`;

export function ChatProvider({ children }: { children: ReactNode }) {
  const { user, status: authStatus, handoffUserId } = useAuth();
  const { locale } = useLocale();
  const userId = user?.id ?? 'guest';
  const isGuest = !user;
  const trialQuery = useQuery<GuestTrial>({
    queryKey: guestTrialQueryKey,
    enabled: isGuest && authStatus !== 'loading',
    retry: false,
    refetchOnMount: 'always',
  });
  // 계정(게스트는 'guest')별 → 캐릭터별 대화. 이 기기에만 저장된다.
  const [store, setStore] = useState<{ owner: string; threads: Record<string, ChatThread> }>({ owner: 'guest', threads: {} });
  const controllers = useRef<Record<string, AbortController>>({});
  const memoryBusy = useRef<Record<string, boolean>>({});
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const storeRef = useRef(store);
  storeRef.current = store;

  useEffect(() => {
    // Explicit guest sign-in adopts only this session's chats. Logout and
    // account changes clear them; late responses cannot cross owners.
    Object.values(controllers.current).forEach((c) => c.abort());
    controllers.current = {};
    setStore((prev) => {
      if (prev.owner === userId) return prev;
      if (prev.owner === 'guest' && userId !== 'guest' && handoffUserId === userId) {
        return { owner: userId, threads: Object.fromEntries(Object.entries(prev.threads).map(([id, thread]) => [
          id, { ...thread, status: thread.status === 'pending' ? 'cancelled' as const : thread.status },
        ])) };
      }
      return { owner: userId, threads: {} };
    });
  }, [userId, handoffUserId]);

  // 저장된 대화 불러오기 (불러오기 전에는 저장하지 않아 기존 기록을 덮어쓰지 않는다)
  const hydratedOwner = useRef<string | null>(null);
  useEffect(() => {
    let alive = true;
    hydratedOwner.current = null;
    AsyncStorage.getItem(chatStorageKey(userId))
      .then((raw) => {
        if (!alive) return;
        const saved = parseThreads(raw);
        setStore((prev) => (prev.owner !== userId ? prev : { owner: userId, threads: { ...saved, ...prev.threads } }));
      })
      .catch(() => undefined)
      .finally(() => { if (alive) hydratedOwner.current = userId; });
    return () => { alive = false; };
  }, [userId]);

  useEffect(() => {
    if (hydratedOwner.current !== store.owner) return;
    const timer = setTimeout(() => {
      AsyncStorage.setItem(chatStorageKey(store.owner), serializeThreads(store.threads)).catch(() => undefined);
    }, 300);
    return () => clearTimeout(timer);
  }, [store]);

  const patch = useCallback((owner: string, characterId: string, fn: (t: ChatThread) => ChatThread) => {
    setStore((prev) => {
      if (prev.owner !== owner) return prev;
      const current = prev.threads[characterId];
      if (!current) return prev;
      return { owner, threads: { ...prev.threads, [characterId]: fn(current) } };
    });
  }, []);

  /** 대화가 길어지면 오래된 부분을 기억 메모로 요약한다 (실패해도 대화에는 영향 없음, 다음 답장 뒤에 다시 시도) */
  const updateMemory = useCallback(async (owner: string, characterId: string, turns: ChatTurn[], locale: AppLocale) => {
    const thread = storeRef.current.threads[characterId];
    if (!thread || memoryBusy.current[characterId]) return;
    const upto = thread.memoryUpto ?? 0;
    const range = memoryRange(turns.length, upto);
    if (!range) return;
    memoryBusy.current[characterId] = true;
    try {
      const custom = thread.character.custom;
      const payload = await apiRequest(owner === 'guest' ? 'v1/guest/chat/memory' : 'v1/qa/chat/memory', {
        method: 'POST',
        body: JSON.stringify({
          characterId,
          locale,
          ...(thread.memory ? { memory: thread.memory } : {}),
          messages: toApiMessages(turns.slice(range.start, range.end), CHAT_MEMORY_LIMITS.maxMessagesPerUpdate),
          localTime: localTimeLabel(new Date()),
          ...(custom ? { customCharacter: custom } : {}),
        }),
      });
      const { memory } = chatMemoryResponseSchema.parse(payload);
      // 요약 중에 리셋했으면 옛 대화 요약을 되살리지 않는다
      patch(owner, characterId, (t) => ((t.memoryUpto ?? 0) !== upto || t.resetAt !== thread.resetAt ? t : { ...t, memory: memory || t.memory, memoryUpto: range.end }));
    } catch {
      /* 다음 답장 뒤에 다시 시도 */
    } finally {
      delete memoryBusy.current[characterId];
    }
  }, [patch]);

  const request = useCallback(async (owner: string, characterId: string, turns: ChatTurn[], requestId?: string, requestLocale?: AppLocale) => {
    controllers.current[characterId]?.abort();
    const controller = new AbortController();
    controllers.current[characterId] = controller;
    const requestedLocale = requestLocale ?? localeRef.current;
    const ar = requestedLocale === 'ar';
    const ja = requestedLocale === 'ja';
    const zh = requestedLocale === 'zh';
    const custom = storeRef.current.threads[characterId]?.character.custom;
    const memory = storeRef.current.threads[characterId]?.memory;
    const creatorChat = !!custom || !!storeRef.current.threads[characterId]?.character.creator;
    const scenarioId = creatorChat ? storeRef.current.threads[characterId]?.scenarioId : undefined;
    const creatorState = creatorChat ? storeRef.current.threads[characterId]?.creatorState : undefined;
    const worldId = storeRef.current.threads[characterId]?.worldId;
    // 시간 감각: 직전 메시지 이후 지난 시간 + 사용자 현지 시각
    const now = new Date();
    const last = turns[turns.length - 1];
    const prev = turns[turns.length - 2];
    const gapMinutes = last && prev ? Math.max(0, Math.round((last.createdAt - prev.createdAt) / 60_000)) : undefined;
    const timing = { localTime: localTimeLabel(now), ...(gapMinutes !== undefined ? { gapMinutes } : {}) };
    const body: QaChatRequest = {
      messages: toApiMessages(turns),
      stream: false,
      locale: requestedLocale,
      mode: CHAT_MODE,
      arabicDialect: 'white',
      // 서버가 이 ID로 캐릭터의 성격·세계관을 찾아 그 캐릭터로 대화한다.
      characterId,
      companionGender: storeRef.current.threads[characterId]?.character.gender === 'MALE' ? 'male' : 'female',
      ...(custom ? { customCharacter: custom } : {}),
      ...(memory ? { memory } : {}),
      ...(scenarioId ? { scenarioId } : {}),
      ...(worldId ? { worldId } : {}),
      ...(creatorState ? { creatorState } : {}),
      timing,
    };
    try {
      let res: Pick<QaChatResponse, 'reply' | 'creatorState'>;
      if (owner === 'guest') {
        await queryClient.fetchQuery<GuestTrial>({ queryKey: guestTrialQueryKey, staleTime: 0 });
        if (controller.signal.aborted) return;
        const send = () => apiRequest('v1/guest/chat', {
          method: 'POST',
          body: JSON.stringify({ characterId, requestId, messages: body.messages, locale: body.locale, ...(custom ? { customCharacter: custom } : {}), ...(memory ? { memory } : {}), ...(scenarioId ? { scenarioId } : {}), ...(creatorState ? { creatorState } : {}), ...(worldId ? { worldId } : {}), timing }),
          signal: controller.signal,
        });
        // 같은 요청이 아직 처리 중(서버 재시작 등으로 남은 예약)이면 잠시 뒤 자동으로 다시 시도한다
        let payload: unknown;
        for (let attempt = 0; ; attempt++) {
          try {
            payload = await send();
            break;
          } catch (e) {
            if (!(e instanceof ApiError && e.code === 'TRIAL_REQUEST_PENDING') || attempt >= PENDING_RETRIES || controller.signal.aborted) throw e;
            await sleep(PENDING_RETRY_MS);
            if (controller.signal.aborted) return;
          }
        }
        const parsed = guestChatResponseSchema.parse(payload);
        await queryClient.cancelQueries({ queryKey: guestTrialQueryKey });
        queryClient.setQueryData(guestTrialQueryKey, parsed.trial);
        res = parsed;
      } else {
        res = await apiRequest<QaChatResponse>('v1/qa/chat', { method: 'POST', body: JSON.stringify(body), signal: controller.signal });
      }
      if (controller.signal.aborted) return;
      const reply = typeof res?.reply === 'string' ? res.reply.trim() : '';
      if (!reply) throw new Error(ar ? 'وصل رد فارغ من خدمة المعاينة.' : ja ? 'プレビューサービスから空の返信が届きました。' : zh ? '预览服务返回了空回复。' : 'The preview service returned an empty reply.');
      // 말풍선을 하나씩, 사이사이 '입력 중'을 보여 주며 띄운다 (마지막 말풍선에서 대기 상태 해제)
      // 상태창: 답장이 온 뒤에만 새 값으로 (실패하면 이전 값 그대로 → 다시 보내도 같은 결과)
      if (res.creatorState) { const next = res.creatorState; patch(owner, characterId, (t) => ({ ...t, creatorState: next })); }
      const { body: replyBody, choices } = splitChoices(reply);
      const bubbles = splitReply(replyBody);
      const added: ChatTurn[] = [];
      for (let i = 0; i < bubbles.length; i++) {
        if (i > 0 && !controller.signal.aborted) await sleep(typingDelay(bubbles[i]!));
        const turn: ChatTurn = { id: newId(), role: 'assistant', content: bubbles[i]!, createdAt: Date.now(), ...(i === bubbles.length - 1 && choices.length ? { choices } : {}) };
        added.push(turn);
        const done = i === bubbles.length - 1;
        patch(owner, characterId, (t) => ({
          ...t,
          turns: [...t.turns, turn],
          updatedAt: Date.now(),
          ...(done && t.status === 'pending' ? { status: 'idle' as const, error: null } : {}),
        }));
      }
      void updateMemory(owner, characterId, [...turns, ...added], requestedLocale);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (owner === 'guest' && err instanceof ApiError && err.code === 'TRIAL_LIMIT_REACHED') {
        queryClient.setQueryData<GuestTrial>(guestTrialQueryKey, (previous) => previous ? {
          ...previous, used: GUEST_TRIAL_LIMIT, remaining: 0,
        } : previous);
      }
      const raw = err instanceof Error ? err.message : '';
      const message = requestedLocale === 'ko'
        ? '답장을 받지 못했어요. 잠시 후 다시 보내기를 눌러 주세요.'
        : ar
        ? `لم يصل الرد. ${raw || 'تحقق من الاتصال وحاول مرة أخرى.'}`
        : ja
        ? `返信が届きませんでした。${raw || '接続を確認して、もう一度お試しください。'}`
        : zh
        ? `未收到回复。${raw || '请检查网络连接后重试。'}`
        : `Reply didn't arrive. ${raw || 'Check your connection and try again.'}`;
      patch(owner, characterId, (t) => ({ ...t, status: 'error', error: message }));
    } finally {
      if (controllers.current[characterId] === controller) delete controllers.current[characterId];
    }
  }, [patch, updateMemory]);

  const ensureThread = useCallback((character: ChatCharacterSnapshot) => {
    setStore((prev) => {
      if (prev.owner !== userId) return prev;
      const existing = prev.threads[character.id];
      const snapshot: ChatCharacterSnapshot = {
        id: character.id, name: character.name, portrait: character.portrait, occupation: character.occupation, age: character.age,
        gender: character.gender, openingLine: character.openingLine, ko: character.ko, ja: character.ja, zh: character.zh, ar: character.ar,
        // 어드민이 올린 대표 이미지: 채팅 목록·헤더에서도 같은 얼굴을 보여 준다
        ...(character.imageUrl ? { imageUrl: character.imageUrl } : {}),
        ...(character.custom ? { custom: character.custom } : {}),
        ...(character.creator ? { creator: character.creator } : {}),
      };
      // 오프닝 대사: 영어/한국어 화면에서 해당 언어로 (아랍어 대사는 아직 없음).
      const opening = openingFor(character, localeRef.current, existing?.scenarioId);
      if (existing) {
        // 대화를 시작한 뒤에 오프닝 대사가 생긴 캐릭터: 첫 메시지로 맨 위에 넣는다 (캐릭터가 먼저 말을 건다).
        if (opening && !openingFor(existing.character, localeRef.current, existing.scenarioId) && existing.turns[0]?.role !== 'assistant') {
          const first = existing.turns[0]?.createdAt ?? Date.now();
          return { owner: userId, threads: { ...prev.threads, [character.id]: { ...existing, character: snapshot, turns: [{ id: newId(), role: 'assistant', content: opening, createdAt: first - 1 }, ...existing.turns] } } };
        }
        if (existing.character.name === snapshot.name && existing.character.portrait === snapshot.portrait && existing.character.imageUrl === snapshot.imageUrl && existing.character.gender === snapshot.gender && JSON.stringify(existing.character.custom) === JSON.stringify(snapshot.custom)) return prev;
        return { owner: userId, threads: { ...prev.threads, [character.id]: { ...existing, character: snapshot } } };
      }
      // Zeta처럼 캐릭터가 먼저 말을 건다: 첫 메시지는 캐릭터의 오프닝 대사.
      const now = Date.now();
      const turns: ChatTurn[] = opening
        ? [{ id: newId(), role: 'assistant', content: opening, createdAt: now }]
        : [];
      return { owner: userId, threads: { ...prev.threads, [character.id]: { character: snapshot, turns, status: 'idle', error: null, updatedAt: now } } };
    });
  }, [userId]);

  const send = useCallback((characterId: string, text: string) => {
    const content = text.trim().slice(0, QA_CHAT_LIMITS.maxContentLength);
    const thread = storeRef.current.threads[characterId];
    if (!userId || storeRef.current.owner !== userId || !content || !thread || thread.status === 'pending' || controllers.current[characterId]) return;
    const turns = [...thread.turns, { id: newId(), role: 'user' as const, content, createdAt: Date.now() }];
    const requestId = `trial_${newId()}_${Math.random().toString(36).slice(2, 10)}`;
    const requestLocale = localeRef.current;
    patch(userId, characterId, (t) => ({ ...t, turns, guestRequestId: requestId, requestLocale, status: 'pending', error: null, updatedAt: Date.now() }));
    void request(userId, characterId, turns, requestId, requestLocale);
  }, [patch, request, userId]);

  const retry = useCallback((characterId: string) => {
    const thread = storeRef.current.threads[characterId];
    if (!userId || storeRef.current.owner !== userId || !thread || thread.status === 'pending' || controllers.current[characterId]) return;
    if (thread.turns[thread.turns.length - 1]?.role !== 'user') return;
    patch(userId, characterId, (t) => ({ ...t, status: 'pending', error: null }));
    void request(userId, characterId, thread.turns, thread.guestRequestId, thread.requestLocale);
  }, [patch, request, userId]);

  /**
   * 이야기 고르기. 첫 메시지 전에만 바꿀 수 있다.
   * nextEpisode: 에피소드 방식에서 이번 화가 끝난 뒤 다음 화로 — 상태창 값·끝난 화·기억은 이어 가고 화면과 이번 화 메시지 수만 새로 시작한다.
   */
  const chooseScenario = useCallback((characterId: string, scenarioId: string, opts?: { nextEpisode?: boolean }) => {
    if (!userId) return;
    patch(userId, characterId, (t) => {
      if (t.scenarioId === scenarioId) return t;
      const opening = openingFor(t.character, localeRef.current, scenarioId);
      const turns: ChatTurn[] = opening ? [{ id: newId(), role: 'assistant', content: opening, createdAt: Date.now() }] : [];
      if (opts?.nextEpisode) {
        if (t.status === 'pending') return t;
        const state = t.creatorState ? { ...t.creatorState, turns: 0 } : undefined;
        return { ...t, scenarioId, turns, memoryUpto: 0, ...(state ? { creatorState: state } : {}), updatedAt: Date.now() };
      }
      if (t.turns.some((x) => x.role === 'user')) return t;
      return { ...t, scenarioId, turns, memory: undefined, memoryUpto: undefined, creatorState: undefined, updatedAt: Date.now() };
    });
  }, [patch, userId]);

  const chooseWorld = useCallback((characterId: string, worldId: string | undefined) => {
    if (!userId) return;
    patch(userId, characterId, (t) => {
      if (t.worldId === worldId || t.turns.some((x) => x.role === 'user')) return t;
      const { worldId: _old, ...rest } = t;
      return worldId ? { ...rest, worldId } : rest;
    });
  }, [patch, userId]);

  const cancel = useCallback((characterId: string) => {
    controllers.current[characterId]?.abort();
    delete controllers.current[characterId];
    if (userId) patch(userId, characterId, (t) => (t.status === 'pending' ? { ...t, status: 'cancelled', error: null } : t));
  }, [patch, userId]);

  const resetThread = useCallback(async (characterId: string) => {
    const owner = userId;
    if (!owner || storeRef.current.owner !== owner || !storeRef.current.threads[characterId]) return false;
    controllers.current[characterId]?.abort();
    delete controllers.current[characterId];
    patch(owner, characterId, (t) => {
      const now = Date.now();
      const opening = openingFor(t.character, localeRef.current);
      return {
        character: t.character,
        turns: opening ? [{ id: newId(), role: 'assistant', content: opening, createdAt: now }] : [],
        status: 'idle', error: null, updatedAt: now, resetAt: now,
        ...(t.videos?.length ? { videos: t.videos } : {}),
      };
    });
    try {
      const q = `characterId=${encodeURIComponent(characterId)}`;
      await apiRequest(owner === 'guest' ? `v1/guest/chat/memory?${q}` : `v1/me/memories?${q}`, { method: 'DELETE' });
      return true;
    } catch {
      return false;
    }
  }, [patch, userId]);

  const upsertVideo = useCallback((characterId: string, video: ChatVideo) => {
    if (!userId) return;
    patch(userId, characterId, (t) => {
      const list = t.videos ?? [];
      const i = list.findIndex((v) => v.id === video.id);
      // 새 영상은 시간 순으로 끼운다 (서버에서 되살린 예전 영상이 최근 영상을 밀어내지 않게)
      const videos = i < 0 ? [...list, video].sort((x, y) => x.createdAt - y.createdAt).slice(-30) : list.map((v, j) => (j === i ? { ...v, ...video, createdAt: v.createdAt } : v));
      // 방금 만든 영상이면 채팅방이 목록 맨 위로. 되살린 예전 영상은 순서를 바꾸지 않는다
      return { ...t, videos, ...(i < 0 ? { updatedAt: Math.max(t.updatedAt, video.createdAt) } : {}) };
    });
  }, [patch, userId]);

  const value = useMemo<ChatContextValue>(() => {
    const visible = store.owner === userId ? store.threads : {};
    return {
      threads: Object.values(visible).filter((t) => t.turns.length > 0).sort((a, b) => b.updatedAt - a.updatedAt),
      getThread: (id) => visible[id],
      ensureThread, send, retry, cancel, upsertVideo, chooseScenario, chooseWorld, resetThread,
      isGuest,
      guestTrial: trialQuery.data ?? null,
      guestTrialLoading: trialQuery.isPending,
      guestTrialError: trialQuery.error instanceof Error ? trialQuery.error.message : null,
      trialExhausted: isGuest && trialQuery.data?.remaining === 0,
      refreshGuestTrial: async () => { await trialQuery.refetch(); },
    };
  }, [store, userId, ensureThread, send, retry, cancel, upsertVideo, chooseScenario, chooseWorld, resetThread, isGuest, trialQuery.data, trialQuery.isPending, trialQuery.error, trialQuery.refetch]);

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const value = useContext(ChatContext);
  if (!value) throw new Error('useChat must be used inside ChatProvider.');
  return value;
}
