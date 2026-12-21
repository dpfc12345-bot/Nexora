import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { QA_CHAT_LIMITS, localizeCharacter, nextStoryId, unlockedStoryIds, type CreatorBranch, worldCopy } from '@nexora/shared';
import { useCharacterQuery, usePublicCreatorQuery } from '@/lib/api-hooks';
import { chatVideos, useChat } from '@/contexts/ChatContext';
import { AUTHOR_COPY } from '@/components/author-copy';
import { WORLD_COPY } from '@/components/world-copy';
import { useMyWorldsQuery, usePublicWorldsQuery } from '@/lib/api-hooks';
import { isMyCharacterId, mySnapshot, publicSnapshot, useMyCharacters } from '@/contexts/MyCharactersContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { LinearGradient } from 'expo-linear-gradient';
import { Avatar, Chip, Portrait, StatePanel, W } from '@/components/NexoraUI';
import { mediaUri } from '@/lib/media';
import { useContent } from '@/contexts/ContentContext';
import { useAuth } from '@/contexts/AuthContext';
import { MessageText } from '@/components/MessageText';
import { TypingText } from '@/components/TypingText';
import { VideoBubble, VideoSheet, useVideoPolling, useVideoRestore, videoOpenLabel } from '@/components/ChatVideo';
import { VideoFab } from '@/components/VideoPlayer';
import type { ChatTurn, ChatVideo } from '@/contexts/ChatContext';
import { STUDIO_COPY } from '@/components/studio-copy';
import { STUDIO_COPY_X } from '@/components/studio-copy-x';
import { CreatorActions } from '@/components/creator-actions';
import { Image } from 'expo-image';

export default function ChatScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const chat = useChat();
  const thread = id ? chat.getThread(id) : undefined;
  // 스튜디오에서 직접 만든 캐릭터('my-…')는 서버 카탈로그가 아니라 이 기기에서 찾는다.
  const mine = useMyCharacters();
  const myChar = isMyCharacterId(id) ? mine.get(id) : undefined;
  const profile = useCharacterQuery(isMyCharacterId(id) ? undefined : id);
  // 'my-…' 인데 내 것이 아니면: 다른 사람이 만들어 공개한 캐릭터 (설정은 서버에)
  const publicQuery = usePublicCreatorQuery(isMyCharacterId(id) && mine.ready && !myChar ? id : undefined);
  const publicCard = publicQuery.data?.character;
  const router = useRouter();
  const { features, guestTrialLimit, guestTrialUnlimited } = useContent();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 8) : insets.bottom;
  const [draft, setDraft] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  // 채팅 리셋: 한 번 더 확인받는다 (되돌릴 수 없음)
  const [resetAsk, setResetAsk] = useState(false);
  const [resetNote, setResetNote] = useState<'done' | 'memoryFailed' | null>(null);
  // 화면을 연 뒤에 도착한 답장만 타이핑 효과로 (이전 기록은 바로 표시)
  const openedAt = useRef(Date.now());
  const ko = locale === 'ko';
  const authorCopy = pick(locale, AUTHOR_COPY);
  // 레고식 조립: 채팅을 시작할 때 고를 수 있는 세계관 (기본 세계관 + 내 세계관 + 공개된 크리에이터 세계관)
  const wcopy = pick(locale, WORLD_COPY);
  const { worlds: catalogWorlds } = useContent();
  const { user: authUser } = useAuth();
  const myWorldsQuery = useMyWorldsQuery(!!authUser);
  const publicWorldsQuery = usePublicWorldsQuery();
  const playWorlds = useMemo(() => {
    const mineList = (myWorldsQuery.data?.worlds ?? []).filter((w) => w.status !== 'REJECTED').map((w) => ({ id: w.id, name: w.data.name }));
    const seen = new Set(mineList.map((w) => w.id));
    return [
      ...mineList,
      ...(publicWorldsQuery.data?.worlds ?? []).filter((w) => !seen.has(w.id)).slice(0, 12).map((w) => ({ id: w.id, name: w.name })),
      ...catalogWorlds.map((w) => ({ id: w.id, name: worldCopy(w, locale).name })),
    ];
  }, [myWorldsQuery.data, publicWorldsQuery.data, catalogWorlds, locale]);
  const playWorldName = playWorlds.find((w) => w.id === thread?.worldId)?.name;
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  const copy = pick(locale, { ar: {
    back: 'رجوع', profile: 'الملف الشخصي', placeholder: 'اكتب رسالة…', send: 'إرسال', stop: 'إيقاف الرد', retry: 'إعادة الإرسال',
    thinking: 'يكتب الرد…', cancelled: 'أوقفت هذا الرد. أعد الإرسال أو اكتب رسالة جديدة.',
    status: 'ذكاء اصطناعي · شخصية خيالية', info: 'ملاحظات المحادثة',
    limits: ['الردود يكتبها الذكاء الاصطناعي. شخصيات كل شخصية ما زالت قيد الإعداد.', 'تُرسل الرسائل الأخيرة فقط كسياق للرد.', 'نص المحادثة الكامل يُحفظ على هذا الجهاز فقط، لا على الخادم.', 'يحتفظ الخادم بملاحظات قصيرة تتذكرها الشخصية (مثل اسمك وما حدث والمكان والملابس الحالية) وبالفيديوهات التي صنعتها. «إعادة ضبط المحادثة» تحذف هذه الملاحظات.'],
    error: 'تعذّر فتح المحادثة', unavailable: 'هذه الشخصية غير متاحة الآن.', signin: 'سجّل الدخول لبدء محادثة.', tryAgain: 'إعادة المحاولة', home: 'العودة للاكتشاف',
    ask: 'اقتراحات للبدء', about: (i: string) => `ما الذي يجذبك إلى ${i}؟`, tell: 'عرّفني بنفسك أكثر',
    trial: (r: number, l: number) => `معاينة مجانية بدون حساب · ${r} من ${l} ردود متبقية لكل الشخصيات`,
    trialLoading: 'جارٍ التحقق من رصيد المعاينة…', trialError: 'تعذّر التحقق من رصيد المعاينة.', trialRetry: 'إعادة التحقق',
    capTitle: 'انتهت ردود المعاينة المجانية', capBody: 'أنشئ حسابًا لمتابعة هذه المحادثة. تبقى رسائلك الحالية مفتوحة في هذه الجلسة من التطبيق، لكنها لا تُحفظ في حسابك.',
    register: 'إنشاء حساب للمتابعة', login: 'لدي حساب بالفعل',
    guestLimits: [`معاينة الضيف: حتى ${chat.guestTrial?.limit ?? guestTrialLimit} ردود إجمالًا عبر كل الشخصيات خلال 24 ساعة.`, 'سجل محادثة الضيف في الذاكرة فقط وقد يُمسح عند إعادة التحميل. يحتفظ الخادم مؤقتًا بنص الرد فقط لإعادة المحاولة بأمان، ولا يحفظ رسائلك.', 'إنشاء حساب يُبقي هذه المحادثة مفتوحة في هذه الجلسة؛ ليست ذاكرة محفوظة في الحساب.'],
    people: 'هذه شخصية خيالية. تعرّف على أشخاص حقيقيين باهتمامات مشتركة (اختياري)',
    limit: `حتى ${QA_CHAT_LIMITS.maxContentLength} حرف`,
    reset: 'إعادة ضبط المحادثة', resetAsk: 'سيتم حذف هذه المحادثة وما تتذكره الشخصية عنك، وتبدأ من التحية الأولى. تبقى الفيديوهات في تبويب الفيديو.', resetGo: 'إعادة الضبط', resetCancel: 'إلغاء', resetDone: 'بدأت المحادثة من جديد.', resetMemoryFailed: 'تمت إعادة ضبط المحادثة، لكن تعذّر حذف الذاكرة على الخادم. حاول مرة أخرى لاحقًا.',
  }, ko: {
    back: '뒤로', profile: '프로필', placeholder: '메시지 입력…', send: '메시지 보내기', stop: '답장 중지', retry: '다시 보내기',
    thinking: '답장을 쓰는 중…', cancelled: '이 답장을 중지했어요. 다시 보내거나 새 메시지를 써 보세요.',
    status: 'AI · 가상 캐릭터', info: '채팅 안내',
    limits: ['답장은 AI가 작성해요. 캐릭터별 성격은 아직 준비 중이에요.', '최근 메시지만 대화 맥락으로 보내요.', '대화 글 전체는 이 기기에만 저장돼요. 서버에는 저장하지 않아요.', '서버에는 캐릭터가 기억할 짧은 메모(이름, 있었던 일, 지금 장소와 옷차림)와 만든 영상만 남아요. 아래 ‘채팅 리셋’을 누르면 이 메모가 지워져요.'],
    error: '채팅을 열 수 없어요', unavailable: '지금은 이 캐릭터와 대화할 수 없어요.', signin: '대화를 시작하려면 로그인하세요.', tryAgain: '다시 시도', home: '발견으로 돌아가기',
    ask: '이렇게 시작해 보세요', about: (i: string) => `${i}의 어떤 점이 좋아요?`, tell: '자기소개 좀 더 해 줄래요?',
    trial: (r: number, l: number) => `계정 없이 무료 체험 중 · 전체 캐릭터 합산 ${l}개 중 ${r}개 답장 남음`,
    trialLoading: '남은 체험 횟수를 확인하는 중…', trialError: '남은 체험 횟수를 확인하지 못했어요.', trialRetry: '다시 확인',
    capTitle: '무료 체험 답장을 모두 사용했어요', capBody: '계정을 만들면 이 대화를 계속할 수 있어요. 지금까지의 메시지는 이번 앱 세션 동안 그대로 보이지만, 계정에 저장되지는 않아요.',
    register: '계정 만들고 계속하기', login: '이미 계정이 있어요',
    guestLimits: [`게스트 체험: 24시간 동안 전체 캐릭터 합산 최대 ${chat.guestTrial?.limit ?? guestTrialLimit}개 답장까지 받을 수 있어요.`, '채팅 기록은 이 기기(브라우저)에 저장돼요. 다른 기기나 브라우저에서는 보이지 않아요. 서버는 안전한 재시도를 위해 답장 내용만 잠시 보관해요.', '계정을 만들면 이번 세션 동안 이 채팅이 그대로 열려 있어요. 계정에 저장되는 기억은 아니에요.'],
    people: '가상 캐릭터예요. 관심사가 같은 실제 사람도 만나 보세요 (선택)',
    limit: `최대 ${QA_CHAT_LIMITS.maxContentLength}자`,
    reset: '채팅 리셋', resetAsk: '이 캐릭터와의 대화와 캐릭터가 기억하는 내용이 모두 지워지고, 첫 인사부터 다시 시작해요. 만든 영상은 영상 탭에 남아요.', resetGo: '리셋하기', resetCancel: '취소', resetDone: '대화를 처음부터 다시 시작했어요.', resetMemoryFailed: '대화는 초기화했지만 서버에 있는 기억은 지우지 못했어요. 잠시 뒤 다시 리셋해 주세요.',
  }, ja: {
    back: '戻る', profile: 'プロフィール', placeholder: 'メッセージを入力…', send: 'メッセージを送信', stop: '返信を停止', retry: '再送信',
    thinking: '返信を書いています…', cancelled: 'この返信を停止しました。再送信するか、新しいメッセージを送ってください。',
    status: 'AI · 架空のキャラクター', info: 'チャットについて',
    limits: ['返信はAIが書いています。キャラクターごとの性格はまだ準備中です。', '直近のメッセージだけを会話の文脈として送信します。', '会話の全文はこの端末にだけ保存され、サーバーには保存されません。', 'サーバーには、キャラクターが覚えておく短いメモ（名前、出来事、今の場所や服装）と作成した動画だけが残ります。下の「チャットをリセット」でこのメモを消せます。'],
    error: 'チャットを開けませんでした', unavailable: '今はこのキャラクターと話せません。', signin: '会話を始めるにはログインしてください。', tryAgain: '再試行', home: '「見つける」に戻る',
    ask: 'こんなふうに始めてみよう', about: (i: string) => `${i}のどんなところが好き？`, tell: 'もう少し自己紹介してくれる？',
    trial: (r: number, l: number) => `アカウントなしで無料体験中 · 全キャラクター合計で返信残り ${l}回中${r}回`,
    trialLoading: '体験の残り回数を確認中…', trialError: '体験の残り回数を確認できませんでした。', trialRetry: 'もう一度確認',
    capTitle: '無料体験の返信を使い切りました', capBody: 'アカウントを作成すると、この会話を続けられます。これまでのメッセージはこのアプリのセッション中は表示されますが、アカウントには保存されません。',
    register: 'アカウントを作成して続ける', login: 'アカウントをお持ちの方',
    guestLimits: [`ゲスト体験: 24時間以内に全キャラクター合計で最大${chat.guestTrial?.limit ?? guestTrialLimit}回まで返信を受け取れます。`, 'チャット履歴はこの端末（ブラウザ）に保存されます。他の端末やブラウザでは表示されません。サーバーは安全に再試行できるよう、返信の内容だけを一時的に保管します。', 'アカウントを作成すると、このセッション中はこのチャットがそのまま開いたままになります。アカウントに保存される記憶ではありません。'],
    people: 'これは架空のキャラクターです。趣味が合うリアルな人とも出会ってみよう（任意）',
    limit: `最大${QA_CHAT_LIMITS.maxContentLength}文字`,
    reset: 'チャットをリセット', resetAsk: 'このキャラクターとの会話と、キャラクターが覚えている内容がすべて消え、最初のあいさつからやり直します。作った動画は動画タブに残ります。', resetGo: 'リセットする', resetCancel: 'キャンセル', resetDone: '会話を最初からやり直しました。', resetMemoryFailed: '会話はリセットしましたが、サーバーの記憶は消せませんでした。少し後でもう一度リセットしてください。',
  }, zh: {
    back: '返回', profile: '资料', placeholder: '输入消息…', send: '发送消息', stop: '停止回复', retry: '重新发送',
    thinking: '正在回复…', cancelled: '你已停止这条回复。可以重新发送，或者发一条新消息。',
    status: 'AI · 虚构角色', info: '聊天说明',
    limits: ['回复由 AI 生成。各角色的专属性格还在准备中。', '只会发送最近的消息作为对话上下文。', '完整的聊天内容只保存在此设备上，不会保存到服务器。', '服务器只保留角色需要记住的简短备忘（名字、发生过的事、当前地点和穿着）以及你生成的视频。点击下方的“重置聊天”可删除这些备忘。'],
    error: '无法打开聊天', unavailable: '暂时无法与这个角色聊天。', signin: '登录后即可开始聊天。', tryAgain: '重试', home: '返回发现',
    ask: '试试这样开场', about: (i: string) => `你喜欢${i}的哪一点？`, tell: '能再多介绍一下你自己吗？',
    trial: (r: number, l: number) => `免账号免费体验中 · 所有角色合计剩余 ${r}/${l} 条回复`,
    trialLoading: '正在查询剩余体验次数…', trialError: '无法查询剩余体验次数。', trialRetry: '重新查询',
    capTitle: '免费体验回复已用完', capBody: '创建账号即可继续这段对话。目前的消息在本次应用会话中仍会显示，但不会保存到账号。',
    register: '创建账号并继续', login: '我已有账号',
    guestLimits: [`游客体验：24 小时内所有角色合计最多可收到 ${chat.guestTrial?.limit ?? guestTrialLimit} 条回复。`, '聊天记录保存在此设备（浏览器）上，其他设备或浏览器无法查看。为了安全重试，服务器只会临时保留回复内容。', '创建账号后，本次会话中此聊天会继续保持打开。这不是保存在账号中的记忆。'],
    people: '这是虚构角色。也可以认识兴趣相投的真人（可选）',
    limit: `最多 ${QA_CHAT_LIMITS.maxContentLength} 字`,
    reset: '重置聊天', resetAsk: '将删除与该角色的对话以及角色记住的内容，并从第一句问候重新开始。已生成的视频会保留在视频页。', resetGo: '重置', resetCancel: '取消', resetDone: '对话已重新开始。', resetMemoryFailed: '对话已重置，但服务器上的记忆未能删除。请稍后再重置一次。',
  }, en: {
    back: 'Back', profile: 'Profile', placeholder: 'Message…', send: 'Send message', stop: 'Stop reply', retry: 'Resend',
    thinking: 'Writing a reply…', cancelled: 'You stopped this reply. Resend it or write something new.',
    status: 'AI · Fictional character', info: 'Chat notes',
    limits: ['Replies are written by AI. Character-specific personalities are still being set up.', 'Only your recent messages are sent as context.', 'The full chat text is saved on this device only, not on the server.', 'The server keeps short notes the character remembers (your name, what happened, the current place and clothes) and the videos you made. “Reset chat” below deletes those notes.'],
    error: 'Chat could not open', unavailable: 'This character is not available right now.', signin: 'Sign in to start a conversation.', tryAgain: 'Try again', home: 'Back to Discover',
    ask: 'Ways to start', about: (i: string) => `What draws you to ${i.toLocaleLowerCase()}?`, tell: 'Tell me a bit more about yourself',
    trial: (r: number, l: number) => `Free preview, no account · ${r} of ${l} replies left across all characters`,
    trialLoading: 'Checking your preview allowance…', trialError: 'Couldn’t check your preview allowance.', trialRetry: 'Check again',
    capTitle: 'Your free preview replies are used up', capBody: 'Create an account to keep this conversation going. Your current messages stay open in this app session, but they are not saved to your account.',
    register: 'Create account to continue', login: 'I already have an account',
    guestLimits: [`Guest preview: up to ${chat.guestTrial?.limit ?? guestTrialLimit} replies in total across all characters within 24 hours.`, 'Guest chat history lives in memory only and may reset on reload. The server briefly keeps reply text so a retry is safe; it does not store your messages.', 'Creating an account keeps this chat open in this session; it is not account-saved memory.'],
    people: 'This is a fictional character. Meet real people with shared interests (optional)',
    limit: `Up to ${QA_CHAT_LIMITS.maxContentLength} characters`,
    reset: 'Reset chat', resetAsk: 'This clears your conversation with this character and what they remember about you, and starts again from their first greeting. Videos you made stay in the Videos tab.', resetGo: 'Reset', resetCancel: 'Cancel', resetDone: 'The chat starts fresh.', resetMemoryFailed: 'The chat was reset, but memories on the server couldn’t be cleared. Try resetting again in a moment.',
  } });

  const character = profile.data;
  const { ensureThread } = chat;
  useEffect(() => { if (character) ensureThread(character); }, [character, ensureThread]);
  // 내가 만든 캐릭터: 수정하면 스레드의 설정도 최신으로 맞춘다.
  useEffect(() => { if (myChar) ensureThread(mySnapshot(myChar)); }, [myChar, ensureThread]);
  useEffect(() => { if (publicCard) ensureThread(publicSnapshot(publicCard)); }, [publicCard, ensureThread]);
  const pending = thread?.status === 'pending';
  // 대화 메시지와 채팅 중에 만든 영상을 시간 순으로 섞어 보여 준다
  const reversed = useMemo(() => {
    if (!thread) return [] as ListItem[];
    const items: ListItem[] = [
      ...thread.turns.map((turn) => ({ key: turn.id, at: turn.createdAt, turn })),
      ...chatVideos(thread).map((video) => ({ key: `video-${video.id}`, at: video.createdAt, video })),
    ];
    return items.sort((a, b) => a.at - b.at).reverse();
  }, [thread]);
  useVideoPolling(id, thread?.videos);
  // 서버에 남은 영상 기억을 되살린다 (이 기기에 없는 영상만)
  useVideoRestore(id, !!thread);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const shell = (node: React.ReactNode) => (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      <View style={[styles.header, { borderColor: colors.border }, row]}>
        <Pressable testID="chat-back" accessibilityRole="button" accessibilityLabel={copy.back} onPress={goBack} style={styles.iconBtn}>
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.foreground} />
        </Pressable>
      </View>
      <View style={{ flex: 1, justifyContent: 'center' }}>{node}</View>
    </View>
  );
  if (!id) return shell(<StatePanel title={copy.error} body={copy.unavailable} action={copy.home} onAction={() => router.replace('/')} />);

  const snapshot = character ?? thread?.character ?? (myChar ? mySnapshot(myChar) : publicCard ? publicSnapshot(publicCard) : undefined);
  if (!snapshot) {
    if (isMyCharacterId(id) ? !mine.ready || publicQuery.isPending : profile.isPending) return shell(<ActivityIndicator color={colors.primary} />);
    return shell(<StatePanel title={copy.error} body={(profile.error as Error)?.message || copy.unavailable} action={copy.tryAgain} onAction={() => void profile.refetch()} testID="chat-retry-load" />);
  }

  // Display copy only; `snapshot`/`character` stay raw for IDs and the chat thread.
  const shown = character ? localizeCharacter(character, locale) : null;
  const name = ko ? (snapshot.ko?.name ?? snapshot.name) : locale === 'ja' ? (snapshot.ja?.name ?? snapshot.name) : locale === 'zh' ? (snapshot.zh?.name ?? snapshot.name) : locale === 'ar' ? (snapshot.ar?.name ?? snapshot.name) : snapshot.name;
  const occupation = ko ? (snapshot.ko?.occupation ?? snapshot.occupation) : locale === 'ja' ? (snapshot.ja?.occupation ?? snapshot.occupation) : locale === 'zh' ? (snapshot.zh?.occupation ?? snapshot.occupation) : locale === 'ar' ? (snapshot.ar?.occupation ?? snapshot.occupation) : snapshot.occupation;
  const turns = thread?.turns ?? [];
  // Professional 상태창: 숨기지 않은 변수만 (값은 서버가 답장마다 계산)
  const statusBars = (myChar?.variables?.filter((v) => !v.hidden) ?? thread?.character.creator?.status ?? publicCard?.status ?? []).slice(0, 4);
  const stories: { id: string; title: string; coverUrl?: string; branches?: CreatorBranch[] }[] = myChar?.scenarios ?? thread?.character.creator?.stories ?? publicCard?.stories ?? [];
  // 에피소드 방식: 앞 화가 끝나야(서버가 done 에 넣음) 다음 화가 열린다
  const episodic = !!(myChar ? myChar.episodic : thread?.character.creator?.episodic ?? publicCard?.episodic);
  const doneEpisodes = thread?.creatorState?.done ?? [];
  const currentStory = thread?.scenarioId ?? stories[0]?.id;
  // 분기(노드형): 끝난 화의 갈래 조건(상태창 값)에 따라 다음 화가 정해진다
  const stateVars = thread?.creatorState?.vars ?? {};
  const openStories = unlockedStoryIds(stories, doneEpisodes, stateVars);
  const storyUnlocked = (i: number) => !episodic || openStories.has(stories[i]!.id);
  const nextId = episodic && currentStory && doneEpisodes.includes(currentStory) ? nextStoryId(stories, currentStory, stateVars) : undefined;
  const nextStory = nextId ? stories.find((s) => s.id === nextId) : undefined;
  const ex = STUDIO_COPY_X[locale];
  const guest = chat.isGuest;
  const trial = chat.guestTrial;
  const exhausted = guest && chat.trialExhausted && !guestTrialUnlimited;
  const trialReady = !guest || (!!trial && (guestTrialUnlimited || trial.remaining > 0) && !chat.guestTrialLoading);
  const canSend = !!thread && !pending && trialReady && draft.trim().length > 0;
  const authHref = (mode: 'register' | 'login') => `/auth?mode=${mode}&next=chat&characterId=${encodeURIComponent(snapshot!.id)}` as const;
  const lastIsUser = turns[turns.length - 1]?.role === 'user';
  const prompts = shown ? [...shown.interests.slice(0, 2).map(copy.about), copy.tell] : [copy.tell];
  function submit(text = draft) {
    if (!id || !thread || pending || !trialReady || !text.trim()) return;
    chat.send(id, text);
    setDraft('');
  }

  // Inverted list: footer renders at the visual top, header just above the composer.
  const intro = (
    <View style={styles.intro}>
      <View style={[styles.introCard, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
        <View style={styles.introArt}>
          <Portrait portrait={snapshot.portrait} name={name} uri={mediaUri(myChar?.imageUrl ?? snapshot.imageUrl)} />
          <LinearGradient pointerEvents="none" colors={[colors.scrimClear, colors.card]} locations={[0.35, 1]} style={StyleSheet.absoluteFill} />
          <View style={styles.introName}>
            <Text style={{ color: colors.onImage, fontWeight: W.bold, fontSize: 22, letterSpacing: -0.4, textAlign: ta }}>{name} <Text style={{ color: colors.onImageMuted, fontWeight: W.regular, fontSize: 17 }}>{snapshot.age}</Text></Text>
            <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 13, fontWeight: W.medium, textAlign: ta }}>{occupation}</Text>
          </View>
        </View>
        <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}>
      {shown ? <>
        <Text numberOfLines={3} style={{ color: colors.secondaryForeground, fontSize: 14, lineHeight: 20, marginTop: 4, textAlign: ta }}>{shown.bio}</Text>
        <View style={[row, styles.tags]}>{shown.interests.slice(0, 4).map((i) => <Chip key={i} label={i} />)}</View>
      </> : null}
        </View>
      </View>
      {id && stories.length >= 2 && !turns.some((t) => t.role === 'user') ? (
        <View testID="chat-story-picker" style={{ marginTop: 14, gap: 8 }}>
          <Text style={{ color: colors.mutedForeground, fontSize: 12, fontWeight: W.semibold, textAlign: ta }}>{STUDIO_COPY[locale].pickStory}</Text>
          <View style={[row, { flexWrap: 'wrap', gap: 8 }]}>
            {stories.map((s, i) => {
              const open = storyUnlocked(i);
              const on = currentStory === s.id;
              const done = doneEpisodes.includes(s.id);
              return (
                <Pressable key={s.id} testID={`chat-story-${s.id}`} accessibilityRole="button" accessibilityState={{ selected: on, disabled: !open }} disabled={!open}
                  onPress={() => chat.chooseScenario(id, s.id)}
                  style={[styles.storyCard, { borderColor: on ? colors.primary : colors.glassLine, backgroundColor: colors.card, opacity: open ? 1 : 0.55 }]}>
                  {s.coverUrl ? <Image source={{ uri: mediaUri(s.coverUrl) }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <LinearGradient colors={[colors.primarySoft, colors.card]} style={StyleSheet.absoluteFill} />}
                  <LinearGradient pointerEvents="none" colors={[colors.scrimClear, 'rgba(0,0,0,0.75)']} style={StyleSheet.absoluteFill} />
                  <View style={{ position: 'absolute', left: 8, right: 8, bottom: 7 }}>
                    {episodic ? <Text style={{ color: colors.accent, fontSize: 10.5, fontWeight: W.bold }}>{ex.ep.episode(i + 1)}{done ? ` · ${ex.ep.done}` : ''}</Text> : null}
                    <Text numberOfLines={2} style={{ color: colors.onImage, fontSize: 12.5, fontWeight: W.bold }}>{s.title}</Text>
                  </View>
                  {!open ? <View style={styles.storyLock}><Ionicons name="lock-closed" size={15} color={colors.onImage} /></View> : null}
                </Pressable>
              );
            })}
          </View>
          {episodic && stories.some((_, i) => !storyUnlocked(i)) ? <Text style={{ color: colors.mutedForeground, fontSize: 11.5, textAlign: ta }}>🔒 {ex.ep.locked}</Text> : null}
        </View>
      ) : null}
      {thread && !turns.some((t) => t.role === 'user') ? (
        <View testID="chat-world-picker" style={{ marginTop: 14, gap: 6 }}>
          <Text style={{ color: colors.foreground, fontSize: 13.5, fontWeight: W.bold, textAlign: ta }}>{wcopy.playWorld}</Text>
          <Text style={{ color: colors.mutedForeground, fontSize: 11.5, lineHeight: 16, textAlign: ta }}>{wcopy.playWorldSub}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[row, { gap: 8, paddingVertical: 2 }]}>
            <Chip testID="chat-world-original" label={wcopy.original} selected={!thread.worldId} onPress={() => chat.chooseWorld(id, undefined)} />
            {playWorlds.map((w) => <Chip key={w.id} testID={`chat-world-${w.id}`} label={w.name} selected={thread.worldId === w.id} onPress={() => chat.chooseWorld(id, w.id)} />)}
            <Chip testID="chat-world-more" label={`${wcopy.more} ›`} onPress={() => router.push({ pathname: '/world-market' })} />
          </ScrollView>
        </View>
      ) : null}
      {turns.length === 0 && (
        <View style={{ marginTop: 14, gap: 7 }}>
          <Text style={{ color: colors.mutedForeground, fontSize: 12, fontWeight: W.semibold, textAlign: ta }}>{copy.ask}</Text>
          {prompts.map((p, i) => (
            <Pressable key={p} testID={`chat-prompt-${i}`} accessibilityRole="button" accessibilityLabel={p} disabled={!thread || !trialReady} onPress={() => submit(p)} style={({ pressed }) => [styles.prompt, { borderColor: pressed ? colors.primaryLine : colors.glassLine, backgroundColor: pressed ? colors.primarySoft : colors.glass, transform: [{ scale: pressed ? 0.98 : 1 }] }, row]}>
              <Text style={{ flex: 1, color: colors.foreground, fontSize: 15, textAlign: ta }}>{p}</Text>
              <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={15} color={colors.primary} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      <View style={[styles.headerWrap, { backgroundColor: colors.background, borderColor: colors.border }]}>
        <View style={[styles.header, row]}>
          <Pressable testID="chat-back" accessibilityRole="button" accessibilityLabel={copy.back} onPress={goBack} style={styles.iconBtn}>
            <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.foreground} />
          </Pressable>
          <Pressable testID="chat-open-profile" accessibilityRole="button" accessibilityLabel={`${copy.profile}, ${name}`} onPress={() => (myChar ? router.push(`/studio-edit?id=${encodeURIComponent(snapshot.id)}`) : isMyCharacterId(snapshot.id) ? setInfoOpen((v) => !v) : router.push(`/profile/${snapshot.id}`))} style={[styles.headerId, row]}>
            <Avatar portrait={snapshot.portrait} name={name} size={36} ring={pending} uri={mediaUri(myChar?.imageUrl ?? snapshot.imageUrl)} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 16, textAlign: ta }}>{name}</Text>
              <Text testID="chat-status-line" numberOfLines={1} style={{ color: colors.mutedForeground, fontSize: 11, textAlign: ta }}>{copy.status}</Text>
            </View>
          </Pressable>
          {publicCard?.author && !myChar ? (
            <Pressable testID="chat-author" accessibilityRole="link" accessibilityLabel={authorCopy.by(publicCard.author.name)} onPress={() => router.push(`/author/${publicCard.author!.id}`)} style={[styles.authorChip, { borderColor: colors.glassLine, backgroundColor: colors.glass }]}>
              <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 11.5, fontWeight: W.semibold, maxWidth: 110 }}>{authorCopy.by(publicCard.author.name)}</Text>
            </Pressable>
          ) : null}
          {features.people ? (
            <Pressable testID="chat-open-real-people" accessibilityRole="button" accessibilityLabel={copy.people} onPress={() => router.push(`/people?characterId=${encodeURIComponent(snapshot.id)}`)} style={styles.iconBtn}>
              <Ionicons name="people-outline" size={22} color={colors.accent} />
            </Pressable>
          ) : null}
          {publicCard && !myChar ? <CreatorActions id={publicCard.id} name={publicCard.name} allowRemix={publicCard.allowRemix} {...(publicCard.remixOfName ? { remixOfName: publicCard.remixOfName } : {})} /> : null}
          <Pressable testID="chat-info" accessibilityRole="button" accessibilityLabel={copy.info} accessibilityState={{ expanded: infoOpen }} onPress={() => setInfoOpen((v) => !v)} style={styles.iconBtn}>
            <Ionicons name={infoOpen ? 'information-circle' : 'information-circle-outline'} size={23} color={colors.primary} />
          </Pressable>
        </View>
        {statusBars.length > 0 ? (
          <View testID="chat-status-panel" style={[row, styles.statusPanel]}>
            {statusBars.map((v) => {
              const value = thread?.creatorState?.vars[v.key] ?? v.initial;
              const ratio = v.max > v.min ? Math.min(1, Math.max(0, (value - v.min) / (v.max - v.min))) : 0;
              return (
                <View key={v.key} testID={`chat-status-${v.key}`} accessibilityLabel={`${v.label} ${value}`} style={{ flex: 1, minWidth: 80, maxWidth: 180 }}>
                  <View style={[row, { justifyContent: 'space-between' }]}>
                    <Text numberOfLines={1} style={{ color: colors.secondaryForeground, fontSize: 11, fontWeight: W.semibold }}>{v.label}</Text>
                    <Text style={{ color: colors.accent, fontSize: 11, fontWeight: W.bold }}>{value}</Text>
                  </View>
                  <View style={[styles.statusTrack, { backgroundColor: colors.glass }]}>
                    <View style={{ width: `${Math.round(ratio * 100)}%`, height: '100%', borderRadius: 3, backgroundColor: colors.primary }} />
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
        {infoOpen && (
          <View testID="chat-info-panel" style={[styles.infoPanel, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
            {(guest ? [...copy.limits.slice(0, 2), ...(guestTrialUnlimited ? [] : copy.guestLimits.slice(0, 1)), ...copy.limits.slice(2)] : copy.limits).map((l) => (
              <View key={l} style={[row, { gap: 8 }]}>
                <View style={[styles.dot, { backgroundColor: colors.primary }]} />
                <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 13, lineHeight: 19, textAlign: ta }}>{l}</Text>
              </View>
            ))}
            {features.people ? <Pressable testID="chat-real-people" accessibilityRole="link" accessibilityLabel={copy.people} onPress={() => router.push(`/people?characterId=${encodeURIComponent(snapshot.id)}`)} style={[row, { gap: 8, alignItems: 'center', marginTop: 4, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
              <Ionicons name="people-outline" size={15} color={colors.accent} />
              <Text style={{ flex: 1, color: colors.accent, fontSize: 13, fontWeight: W.medium, textAlign: ta }}>{copy.people}</Text>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={15} color={colors.mutedForeground} />
            </Pressable> : null}
            {thread?.worldId && playWorldName ? (
              <View testID="chat-world-current" style={{ marginTop: 4, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
                <Text style={{ color: colors.accent, fontSize: 13, fontWeight: W.semibold, textAlign: ta }}>{wcopy.inWorld(playWorldName)}</Text>
                <Text style={{ color: colors.mutedForeground, fontSize: 11.5, marginTop: 2, textAlign: ta }}>{wcopy.changeByReset}</Text>
              </View>
            ) : null}
            {thread ? (
              <View style={{ marginTop: 4, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, gap: 8 }}>
                {!resetAsk ? (
                  <Pressable testID="chat-reset" accessibilityRole="button" accessibilityLabel={copy.reset} onPress={() => { setResetAsk(true); setResetNote(null); }} style={[row, { gap: 8, alignItems: 'center' }]}>
                    <Ionicons name="refresh-circle-outline" size={16} color={colors.destructive} />
                    <Text style={{ flex: 1, color: colors.destructive, fontSize: 13, fontWeight: W.medium, textAlign: ta }}>{copy.reset}</Text>
                  </Pressable>
                ) : (
                  <View testID="chat-reset-confirm" style={{ gap: 8 }}>
                    <Text style={{ color: colors.secondaryForeground, fontSize: 13, lineHeight: 19, textAlign: ta }}>{copy.resetAsk}</Text>
                    <View style={[row, { gap: 8, justifyContent: 'flex-end' }]}>
                      <Pressable testID="chat-reset-cancel" accessibilityRole="button" onPress={() => setResetAsk(false)} style={[styles.resetBtn, { borderColor: colors.border }]}>
                        <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: W.medium }}>{copy.resetCancel}</Text>
                      </Pressable>
                      <Pressable testID="chat-reset-go" accessibilityRole="button" onPress={() => {
                        setResetAsk(false);
                        setDraft('');
                        void chat.resetThread(id).then((ok) => setResetNote(ok ? 'done' : 'memoryFailed'));
                      }} style={[styles.resetBtn, { borderColor: colors.destructive, backgroundColor: colors.destructive }]}>
                        <Text style={{ color: colors.destructiveForeground, fontSize: 13, fontWeight: W.semibold }}>{copy.resetGo}</Text>
                      </Pressable>
                    </View>
                  </View>
                )}
                {resetNote ? <Text testID="chat-reset-note" accessibilityLiveRegion="polite" style={{ color: resetNote === 'done' ? colors.mutedForeground : colors.destructive, fontSize: 12, textAlign: ta }}>{resetNote === 'done' ? copy.resetDone : copy.resetMemoryFailed}</Text> : null}
              </View>
            ) : null}
          </View>
        )}
        {guest && (!guestTrialUnlimited || !!chat.guestTrialError) && (
          <View testID="guest-trial-status" accessibilityLiveRegion="polite" style={[styles.trial, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }, row]}>
            <Ionicons name={chat.guestTrialError ? 'alert-circle-outline' : 'sparkles-outline'} size={14} color={chat.guestTrialError ? colors.destructive : colors.accent} />
            <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 12, lineHeight: 17, textAlign: ta }}>
              {chat.guestTrialError && !trial ? copy.trialError : trial ? copy.trial(trial.remaining, trial.limit) : copy.trialLoading}
            </Text>
            {chat.guestTrialError ? (
              <Pressable testID="guest-trial-refresh" accessibilityRole="button" accessibilityLabel={copy.trialRetry} disabled={chat.guestTrialLoading} onPress={() => void chat.refreshGuestTrial().catch(() => undefined)} hitSlop={6}>
                <Text style={{ color: colors.primary, fontWeight: W.semibold, fontSize: 12 }}>{copy.trialRetry}</Text>
              </Pressable>
            ) : null}
          </View>
        )}
      </View>

      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }} keyboardVerticalOffset={0}>
        <FlatList
          inverted
          data={reversed}
          keyExtractor={(item) => item.key}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.thread}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          ListHeaderComponent={<View>
            {id && !pending && turns[turns.length - 1]?.role === 'assistant' && turns[turns.length - 1]?.choices?.length ? (
              <View testID="chat-choices" style={{ gap: 6, marginTop: 6, paddingEnd: 64 }}>
                {turns[turns.length - 1]!.choices!.map((ch, i) => (
                  <Pressable key={`${i}-${ch}`} testID={`chat-choice-${i}`} accessibilityRole="button" disabled={!trialReady} onPress={() => submit(ch)}
                    style={({ pressed }) => [row, styles.choice, { borderColor: colors.primaryLine, backgroundColor: pressed ? colors.primarySoft : colors.card }]}>
                    <Text style={{ color: colors.accent, fontWeight: W.bold, fontSize: 13 }}>▷</Text>
                    <Text style={{ flex: 1, color: colors.foreground, fontSize: 14, textAlign: ta }}>{ch}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {id && nextStory && !pending ? (
              <View testID="chat-next-episode" style={[styles.nextEp, { backgroundColor: colors.card, borderColor: colors.primaryLine }]}>
                <Text style={{ color: colors.foreground, fontSize: 13.5, fontWeight: W.semibold, textAlign: ta }}>{ex.ep.endedNote}</Text>
                <Pressable testID="chat-next-episode-go" accessibilityRole="button" onPress={() => chat.chooseScenario(id, nextStory.id, { nextEpisode: true })}
                  style={[row, styles.nextEpBtn, { backgroundColor: colors.primary }]}>
                  <Text style={{ color: colors.primaryForeground, fontWeight: W.bold, fontSize: 14 }}>{ex.ep.next} · {ex.ep.episode(stories.findIndex((s) => s.id === nextStory.id) + 1)} {nextStory.title}</Text>
                  <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={16} color={colors.primaryForeground} />
                </Pressable>
              </View>
            ) : null}
            {pending && (
              <View accessibilityLiveRegion="polite" style={[styles.thinking, row]}>
                <ActivityIndicator size="small" color={colors.accent} />
                <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>{copy.thinking}</Text>
              </View>
            )}
            {(thread?.status === 'error' || thread?.status === 'cancelled') && lastIsUser && !exhausted && (
              <View accessibilityRole="alert" style={[styles.errorBox, { borderColor: thread.status === 'error' ? colors.destructive : colors.glassLine, backgroundColor: colors.card }, row]}>
                <Text style={{ flex: 1, color: thread.status === 'error' ? colors.destructive : colors.mutedForeground, fontSize: 13, lineHeight: 19, textAlign: ta }}>{thread.status === 'error' ? thread.error : copy.cancelled}</Text>
                <Pressable testID="chat-retry" accessibilityRole="button" accessibilityLabel={copy.retry} disabled={!trialReady} onPress={() => { if (trialReady) chat.retry(id); }} style={[styles.retryBtn, { borderColor: colors.border }, row]}>
                  <Ionicons name="refresh" size={14} color={colors.primary} />
                  <Text style={{ color: colors.primary, fontWeight: W.semibold, fontSize: 13 }}>{copy.retry}</Text>
                </Pressable>
              </View>
            )}
          </View>}
          ListFooterComponent={intro}
          renderItem={({ item }) => {
            if (item.video) {
              return (
                <View style={[styles.bubbleRow, { justifyContent: isRTL ? 'flex-end' : 'flex-start' }]}>
                  <VideoBubble video={item.video} />
                </View>
              );
            }
            const turn = item.turn!;
            const mine = turn.role === 'user';
            const alignEnd = mine !== isRTL;
            return (
              <View testID={`chat-turn-${turn.id}`} style={[styles.bubbleRow, { justifyContent: alignEnd ? 'flex-end' : 'flex-start' }]}>
                <View style={[styles.bubble, mine ? { backgroundColor: colors.primary } : { backgroundColor: colors.secondary }, alignEnd ? styles.tailEnd : styles.tailStart]}>
                  {mine ? (
                    <MessageText text={turn.content} style={styles.bubbleText} color={colors.primaryForeground} actionColor="rgba(255,255,255,0.78)" />
                  ) : (
                    <TypingText id={turn.id} animate={turn.createdAt >= openedAt.current - 1000} text={turn.content} style={styles.bubbleText} color={colors.foreground} actionColor={colors.mutedForeground} />
                  )}
                </View>
              </View>
            );
          }}
        />

        {exhausted && (
          <View testID="guest-trial-cap" accessibilityRole="alert" style={[styles.cap, { backgroundColor: colors.card, borderColor: colors.primaryLine }]}>
            <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 15, textAlign: ta }}>{copy.capTitle}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 12.5, lineHeight: 18, marginTop: 4, textAlign: ta }}>{copy.capBody}</Text>
            <Pressable testID="guest-trial-register" accessibilityRole="button" accessibilityLabel={copy.register} onPress={() => router.push(authHref('register'))} style={({ pressed }) => [styles.capBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1 }]}>
              <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold, fontSize: 15 }}>{copy.register}</Text>
            </Pressable>
            <Pressable testID="guest-trial-login" accessibilityRole="button" accessibilityLabel={copy.login} onPress={() => router.push(authHref('login'))} style={styles.capLink}>
              <Text style={{ color: colors.accent, fontWeight: W.medium, fontSize: 13.5 }}>{copy.login}</Text>
            </Pressable>
          </View>
        )}
        <View style={[styles.composer, { borderColor: colors.border, backgroundColor: colors.background, paddingBottom: bottomInset + 8 }, row]}>
          <TextInput
            testID="chat-input" accessibilityLabel={copy.placeholder} accessibilityHint={copy.limit}
            value={draft} onChangeText={setDraft} placeholder={copy.placeholder} placeholderTextColor={colors.mutedForeground}
            multiline maxLength={QA_CHAT_LIMITS.maxContentLength} editable={!!thread && !exhausted}
            // 엔터 = 보내기. 휴대폰 키보드는 엔터 키가 '보내기'가 되고, 웹은 Shift+엔터로 줄바꿈.
            returnKeyType="send" submitBehavior="submit" onSubmitEditing={() => submit()}
            onKeyPress={(e) => {
              if (Platform.OS !== 'web') return;
              const ev = e.nativeEvent as unknown as { key: string; shiftKey?: boolean; isComposing?: boolean; keyCode?: number };
              // 한글 등 IME 조합 중의 엔터는 글자 확정용이므로 무시한다.
              if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing || ev.keyCode === 229) return;
              (e as unknown as { preventDefault?: () => void }).preventDefault?.();
              submit();
            }}
            style={[styles.input, { backgroundColor: colors.glass, borderColor: colors.glassLine, color: colors.foreground, textAlign: ta }]} selectionColor={colors.primary}
          />
          {pending ? (
            <Pressable testID="chat-stop" accessibilityRole="button" accessibilityLabel={copy.stop} onPress={() => chat.cancel(id)} style={[styles.sendBtn, { backgroundColor: colors.secondary, borderWidth: 1, borderColor: colors.primaryLine }]}>
              <Ionicons name="stop" size={15} color={colors.accent} />
            </Pressable>
          ) : (
            <Pressable testID="chat-send" accessibilityRole="button" accessibilityLabel={copy.send} accessibilityState={{ disabled: !canSend }} disabled={!canSend} onPress={() => submit()} style={[styles.sendBtn, { backgroundColor: canSend ? colors.primary : colors.muted }]}>
              <Ionicons name={isRTL ? 'arrow-back' : 'arrow-up'} size={19} color={canSend ? colors.primaryForeground : colors.mutedForeground} />
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
      {thread && id ? <VideoFab label={videoOpenLabel(locale)} disabled={turns.length < 2} bottomGap={insets.bottom + 84} onPress={() => setVideoOpen(true)} /> : null}
      {thread && id ? <VideoSheet visible={videoOpen} onClose={() => setVideoOpen(false)} characterId={id} thread={thread} /> : null}
    </View>
  );
}

type ListItem = { key: string; at: number; turn?: ChatTurn; video?: ChatVideo };

const styles = StyleSheet.create({
  authorChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  resetBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  choice: { alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, alignSelf: 'flex-end', maxWidth: '88%' },
  storyCard: { width: 132, height: 92, borderRadius: 14, borderWidth: 1.5, overflow: 'hidden' },
  storyLock: { position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  nextEp: { borderWidth: 1, borderRadius: 16, padding: 12, marginTop: 8, gap: 10 },
  nextEpBtn: { height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 14 },
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  headerWrap: { borderBottomWidth: StyleSheet.hairlineWidth },
  statusPanel: { gap: 12, paddingHorizontal: 16, paddingBottom: 8, flexWrap: 'wrap' },
  statusTrack: { height: 5, borderRadius: 3, marginTop: 3, overflow: 'hidden' },
  header: { minHeight: 56, paddingHorizontal: 4, alignItems: 'center', gap: 2 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerId: { flex: 1, alignItems: 'center', gap: 10, minWidth: 0 },
  infoPanel: { marginHorizontal: 12, marginBottom: 10, borderRadius: 14, borderWidth: 1, padding: 12, gap: 6 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
  // Inverted: flex-end places content at the visual top, so no blank gap above a short thread.
  thread: { paddingHorizontal: 14, paddingVertical: 12, flexGrow: 1, justifyContent: 'flex-end' },
  intro: { paddingBottom: 16 },
  introCard: { borderRadius: 22, borderWidth: 1, overflow: 'hidden', width: '100%', maxWidth: 420, alignSelf: 'center' },
  introArt: { height: 220, width: '100%' },
  introName: { position: 'absolute', left: 14, right: 14, bottom: 8 },
  tags: { flexWrap: 'wrap', gap: 5, marginTop: 8 },
  prompt: { minHeight: 46, borderWidth: 1, borderRadius: 23, paddingHorizontal: 14, alignItems: 'center', gap: 10 },
  bubbleRow: { flexDirection: 'row' },
  bubble: { maxWidth: '82%', paddingHorizontal: 15, paddingVertical: 10, borderRadius: 20 },
  tailEnd: { borderBottomRightRadius: 6 },
  tailStart: { borderBottomLeftRadius: 6 },
  bubbleText: { fontSize: 16, lineHeight: 22 },
  thinking: { alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingTop: 8 },
  errorBox: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 8, alignItems: 'center', marginTop: 8 },
  retryBtn: { minHeight: 34, borderWidth: 1, borderRadius: 17, paddingHorizontal: 10, alignItems: 'center', gap: 5 },
  trial: { marginHorizontal: 12, marginBottom: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7, alignItems: 'center', gap: 7 },
  cap: { marginHorizontal: 12, marginBottom: 8, borderWidth: 1, borderRadius: 18, padding: 14 },
  capBtn: { minHeight: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  capLink: { minHeight: 40, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  composer: { alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, minHeight: 44, maxHeight: 130, borderWidth: 1, borderRadius: 22, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 16 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
