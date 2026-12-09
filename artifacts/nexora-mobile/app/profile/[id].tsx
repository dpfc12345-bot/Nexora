import React, { useEffect, useState, useRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { localizeCharacter, worldCopy, type AiCharacter, type SwipeAction } from '@nexora/shared';
import { WorldCover } from '@/components/WorldCover';
import { useContent } from '@/contexts/ContentContext';
import { characterImageUri } from '@/lib/media';
import { useCharacterQuery, useSwipeAction } from '@/lib/api-hooks';
import { useDeckSwipes } from '@/lib/deck-swipes';
import { useChat } from '@/contexts/ChatContext';
import { useAuth } from '@/contexts/AuthContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Chip, Portrait, Skeleton, StatePanel, W, dateLocale } from '@/components/NexoraUI';
import { CharacterVideo, characterVideoSrc, useVideoAvailable } from '@/components/CharacterVideo';

type Saved = { action: SwipeAction; updatedAt: string };

export default function ProfileScreen() {
  const params = useLocalSearchParams<{ id: string; play?: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const { user } = useAuth();
  const profile = useCharacterQuery(id);
  const swipe = useSwipeAction();
  const deck = useDeckSwipes();
  const router = useRouter();
  const chat = useChat();
  const { findWorld } = useContent();
  const hasChat = !!(id && chat.getThread(id)?.turns.length);
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 8) : insets.bottom;
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  const heroH = Math.min(Math.max(height * 0.6, 380), 620);
  // Hold the last loaded profile: saving a choice invalidates discovery queries.
  const [held, setHeld] = useState<AiCharacter | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [swipeError, setSwipeError] = useState('');
  useEffect(() => { setSaved(null); setSwipeError(''); setHeld(null); }, [user?.id, id]);
  useEffect(() => { if (profile.data) setHeld(profile.data); }, [profile.data]);
  // 소개 영상: 재생 버튼 → 소리와 함께 한 번 재생 → 끝나면 바로 대화로 들어간다
  const videoSrc = characterVideoSrc(profile.data ?? (held?.id === id ? held : null));
  const hasVideo = useVideoAvailable(videoSrc);
  const [playing, setPlaying] = useState(false);
  useEffect(() => { setPlaying(false); }, [id]);
  // 둘러보기·스와이프의 ▶ 로 들어오면 바로 재생 (한 번만)
  const autoPlayed = useRef<string | null>(null);
  useEffect(() => {
    if (params.play === '1' && hasVideo && id && autoPlayed.current !== id) { autoPlayed.current = id; setPlaying(true); }
  }, [params.play, hasVideo, id]);

  const copy = pick(locale, { ar: {
    back: 'رجوع', retry: 'إعادة المحاولة', error: 'تعذّر تحميل الملف الشخصي', ai: 'شخصية خيالية · ذكاء اصطناعي',
    personality: 'الشخصية', interests: 'الاهتمامات', language: 'اللغة', relation: 'أسلوب العلاقة', conversation: 'أسلوب المحادثة',
    chat: 'ابدأ المحادثة', resume: 'تابع المحادثة', note: 'تُحفظ المحادثات على هذا الجهاز', play: 'شاهد الفيديو', skip: 'تخطَّ إلى المحادثة', playHint: 'تبدأ المحادثة بعد الفيديو مباشرة',
    save: 'ما رأيك؟ يُحفظ اختيارك في حسابك', like: 'إعجاب', super: 'مميز', pass: 'تخطٍّ', saving: 'جارٍ الحفظ…',
    liked: 'حُفظ الإعجاب في حسابك', superLiked: 'حُفظ الإعجاب المميز في حسابك', passed: 'حُفظ التخطي. لن تظهر هذه الشخصية في الاكتشاف.',
    savedHint: 'شخصية خيالية؛ لا يوجد تطابق مع شخص حقيقي.', discover: 'العودة للاكتشاف', failed: 'لم يتم حفظ اختيارك. حاول مرة أخرى.',
    unavailable: 'هذا الملف الشخصي غير متاح الآن.', home: 'الصفحة الرئيسية',
    guestSave: 'ما رأيك؟ يُحفظ اختيارك على هذا الجهاز.', opening: 'سطر البداية (مكتوب مسبقًا)', fromWorld: 'من عالم',
  }, ko: {
    back: '뒤로', retry: '다시 시도', error: '프로필을 불러오지 못했어요', ai: 'AI 가상 캐릭터',
    personality: '성격', interests: '관심사', language: '언어', relation: '연애 스타일', conversation: '대화 스타일',
    chat: '대화 시작하기', resume: '이어서 대화하기', note: '채팅은 이 기기에 저장돼요', play: '영상 보기', skip: '건너뛰고 대화하기', playHint: '영상이 끝나면 바로 대화가 시작돼요',
    save: '어떤가요? 선택한 내용은 계정에 저장돼요', like: '좋아요', super: '슈퍼 좋아요', pass: '넘기기', saving: '저장하는 중…',
    liked: '좋아요를 계정에 저장했어요', superLiked: '슈퍼 좋아요를 계정에 저장했어요', passed: '넘기기를 저장했어요. 이 캐릭터는 발견 화면에 다시 나오지 않아요.',
    savedHint: '가상 캐릭터라서 실제 사람과 매칭되지는 않아요.', discover: '발견으로 돌아가기', failed: '선택한 내용을 저장하지 못했어요. 다시 시도해 주세요.',
    unavailable: '지금은 이 프로필을 볼 수 없어요.', home: '홈으로',
    guestSave: '어떤가요? 선택한 내용은 이 기기에 저장돼요.', opening: '첫인사 (미리 작성됨)', fromWorld: '세계관',
  }, ja: {
    back: '戻る', retry: '再試行', error: 'プロフィールを読み込めませんでした', ai: 'AIの架空キャラクター',
    personality: '性格', interests: '趣味', language: '言語', relation: '恋愛スタイル', conversation: '会話スタイル',
    chat: '会話を始める', resume: '会話の続きへ', note: 'チャットはこの端末に保存されます', play: '動画を見る', skip: 'スキップして会話へ', playHint: '動画が終わるとすぐに会話が始まります',
    save: 'どうかな？選んだ内容はアカウントに保存されます', like: 'いいね', super: 'スーパーいいね', pass: 'スキップ', saving: '保存中…',
    liked: 'いいねをアカウントに保存しました', superLiked: 'スーパーいいねをアカウントに保存しました', passed: 'スキップを保存しました。このキャラクターは「見つける」に再表示されません。',
    savedHint: '架空のキャラクターなので、実在の人とマッチすることはありません。', discover: '「見つける」に戻る', failed: '選んだ内容を保存できませんでした。もう一度お試しください。',
    unavailable: '今はこのプロフィールを表示できません。', home: 'ホームへ',
    guestSave: 'どうかな？選んだ内容はこの端末に保存されます。', opening: '最初のあいさつ（作成済み）', fromWorld: '世界観',
  }, zh: {
    back: '返回', retry: '重试', error: '资料加载失败', ai: 'AI 虚构角色',
    personality: '性格', interests: '兴趣', language: '语言', relation: '恋爱风格', conversation: '聊天风格',
    chat: '开始聊天', resume: '继续聊天', note: '聊天记录保存在此设备上', play: '观看视频', skip: '跳过，直接聊天', playHint: '视频结束后会立即开始聊天',
    save: '觉得怎么样？你的选择会保存到账号', like: '喜欢', super: '超级喜欢', pass: '跳过', saving: '保存中…',
    liked: '已将喜欢保存到账号', superLiked: '已将超级喜欢保存到账号', passed: '已保存跳过。这个角色不会再出现在「发现」中。',
    savedHint: '这是虚构角色，不会与真人配对。', discover: '返回发现', failed: '你的选择未能保存，请重试。',
    unavailable: '暂时无法查看此资料。', home: '回到首页',
    guestSave: '觉得怎么样？你的选择会保存在此设备上。', opening: '开场白（预设）', fromWorld: '世界观',
  }, en: {
    back: 'Back', retry: 'Try again', error: 'Profile could not load', ai: 'Fictional AI character',
    personality: 'Personality', interests: 'Interests', language: 'Language', relation: 'Relationship style', conversation: 'Conversation style',
    chat: 'Start chat', resume: 'Continue chat', note: 'Chats are saved on this device', play: 'Watch video', skip: 'Skip to chat', playHint: 'The chat starts right after the video',
    save: 'What do you think? Saved to your account', like: 'Like', super: 'Super', pass: 'Pass', saving: 'Saving…',
    liked: 'Like saved to your account', superLiked: 'Super like saved to your account', passed: 'Pass saved. This character won’t appear in Discover.',
    savedHint: 'Fictional character — there’s no match with a real person.', discover: 'Back to Discover', failed: 'Your choice wasn’t saved. Please try again.',
    unavailable: 'This profile is not available right now.', home: 'Go home',
    guestSave: 'What do you think? Saved on this device.', opening: 'Opening line (authored)', fromWorld: 'From the world of',
  } });

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const c = profile.data ?? held;

  async function decide(action: SwipeAction) {
    if (!c || swipe.isPending) return;
    // 비회원도 가입 없이 바로 Like/Pass (기기에 저장). 회원은 계정 DB에 저장.
    if (!user) {
      deck.record(c.id, action);
      setSaved({ action, updatedAt: new Date().toISOString() });
      if (action !== 'PASS') chat.ensureThread(c);
      return;
    }
    setSwipeError('');
    try {
      const res = await swipe.mutateAsync({ characterId: c.id, action });
      setSaved({ action: res.action, updatedAt: res.updatedAt });
      if (Platform.OS !== 'web') {
        void (action === 'PASS' ? Haptics.selectionAsync() : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)).catch(() => undefined);
      }
    } catch { setSwipeError(copy.failed); }
  }

  const backBtn = (
    <Pressable testID="profile-back" accessibilityRole="button" accessibilityLabel={copy.back} onPress={goBack} hitSlop={6} style={({ pressed }) => [styles.roundBtn, { top: topInset + 8, backgroundColor: colors.imageBadge, borderColor: colors.glassLine, transform: [{ scale: pressed ? 0.92 : 1 }] }, isRTL ? { right: 14 } : { left: 14 }]}>
      <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={22} color={colors.onImage} />
    </Pressable>
  );

  if (!id) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset + 56 }}>
        <StatusBar style="light" />
        <StatePanel icon={<Ionicons name="alert-circle-outline" size={22} color={colors.primary} />} title={copy.error} body={copy.unavailable} action={copy.home} onAction={() => router.replace('/')} />
        {backBtn}
      </View>
    );
  }

  if (!c) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <StatusBar style="light" />
        {profile.isPending ? (
          <View>
            <Skeleton style={{ width: '100%', height: heroH, borderRadius: 0 }} />
            <View style={{ padding: 20, gap: 12 }}>
              <Skeleton style={{ height: 14, width: '90%' }} />
              <Skeleton style={{ height: 14, width: '70%' }} />
            </View>
          </View>
        ) : (
          <View style={{ paddingTop: topInset + 56 }}>
            <StatePanel icon={<Ionicons name="cloud-offline-outline" size={22} color={colors.primary} />} title={copy.error} body={(profile.error as Error)?.message || copy.unavailable} action={copy.retry} onAction={() => void profile.refetch()} testID="profile-retry" />
          </View>
        )}
        {backBtn}
      </View>
    );
  }

  // Raw `c` drives IDs and chat threads; `lc` is the localized copy for display.
  const lc = localizeCharacter(c, locale);
  const world = findWorld(c.worldId);
  const wc = world ? worldCopy(world, locale) : null;
  const facts: [string, string][] = [
    [copy.personality, lc.personality],
    [copy.conversation, lc.conversationStyle],
    [copy.relation, lc.relationshipStyle],
    [copy.language, `${lc.language} · ${lc.dialect}`],
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: 130 + bottomInset }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeIn.duration(350)} style={{ height: heroH, width: '100%' }}>
          <Portrait portrait={c.portrait} name={lc.name} uri={characterImageUri(c)} />
          {playing && videoSrc ? (
            <CharacterVideo src={videoSrc} mode="play" onEnded={() => { setPlaying(false); router.push(`/chat/${c.id}`); }} onError={() => setPlaying(false)} />
          ) : null}
          <LinearGradient pointerEvents="none" colors={[colors.imageBadge, colors.scrimClear]} locations={[0, 1]} style={[styles.topFade, { height: topInset + 70 }]} />
          <LinearGradient pointerEvents="none" colors={[colors.scrimClear, colors.scrimMid, colors.background]} locations={[0.4, 0.75, 1]} style={StyleSheet.absoluteFill} />
          {hasVideo && !playing ? (
            <Pressable testID="profile-play-video" accessibilityRole="button" accessibilityLabel={`${copy.play}, ${lc.name}`} onPress={() => setPlaying(true)}
              style={({ pressed }) => [styles.playBtn, { top: heroH * 0.36, backgroundColor: colors.imageBadge, borderColor: colors.glassLine, transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
              <View style={[styles.playCircle, { backgroundColor: colors.primary }]}>
                <Ionicons name="play" size={30} color={colors.primaryForeground} style={{ marginLeft: 4 }} />
              </View>
              <Text style={{ color: colors.onImage, fontWeight: W.semibold, fontSize: 14, marginTop: 8 }}>{copy.play}</Text>
            </Pressable>
          ) : null}
          <View pointerEvents={playing ? 'none' : 'auto'} style={[styles.heroText, { maxWidth: Math.min(width, 600), opacity: playing ? 0 : 1 }]}>
            <View style={[styles.aiPill, { backgroundColor: colors.imageBadge, borderColor: colors.glassLine, alignSelf: isRTL ? 'flex-end' : 'flex-start' }, row]}>
              <Ionicons name="sparkles" size={11} color={colors.accent} />
              <Text style={{ color: colors.onImageMuted, fontSize: 11.5, fontWeight: W.medium }}>{copy.ai}</Text>
            </View>
            <View style={[row, { alignItems: 'baseline', gap: 10, marginTop: 10 }]}>
              <Text style={{ color: colors.onImage, fontWeight: W.bold, fontSize: 34, letterSpacing: -0.8 }}>{lc.name}</Text>
              <Text style={{ color: colors.onImageMuted, fontSize: 22 }}>{c.age}</Text>
            </View>
            <Text style={{ color: colors.accent, fontWeight: W.semibold, fontSize: 15, marginTop: 2, textAlign: ta }}>{lc.occupation}</Text>
            <View style={[row, { alignItems: 'center', gap: 4, marginTop: 4 }]}>
              <Ionicons name="location-outline" size={13} color={colors.onImageSubtle} />
              <Text style={{ color: colors.onImageSubtle, fontSize: 13 }}>{lc.city}, {lc.country}</Text>
            </View>
          </View>
        </Animated.View>

        <View style={styles.wrap}>
          <Animated.Text entering={FadeInDown.delay(80).duration(380)} style={[styles.bio, { color: colors.foreground, textAlign: ta }]}>{lc.bio}</Animated.Text>
          <View style={[styles.tags, row]}>{lc.interests.map((i) => <Chip key={i} label={i} />)}</View>
          {lc.openingLine ? (
            <View testID="profile-opening-line" style={[styles.opening, { borderColor: colors.primary }]}>
              <Text style={{ color: colors.mutedForeground, fontSize: 12, fontWeight: W.semibold, marginBottom: 4, textAlign: ta }}>{copy.opening}</Text>
              <Text style={{ color: colors.foreground, fontSize: 15, lineHeight: 22, fontStyle: 'italic', textAlign: ta }}>“{lc.openingLine}”</Text>
            </View>
          ) : null}
          {world && wc ? (
            <Pressable testID={`profile-world-${world.id}`} accessibilityRole="link" accessibilityLabel={wc.name} onPress={() => router.push(`/world/${world.id}`)} style={({ pressed }) => [styles.worldLink, { backgroundColor: colors.card, borderColor: colors.glassLine, transform: [{ scale: pressed ? 0.98 : 1 }] }, row]}>
              <View style={styles.worldThumb}><WorldCover world={world} iconSize={18} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: colors.mutedForeground, fontSize: 11.5, textAlign: ta }}>{copy.fromWorld} · {wc.genre}</Text>
                <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 15, marginTop: 1, textAlign: ta }}>{wc.name}</Text>
                <Text numberOfLines={1} style={{ color: colors.secondaryForeground, fontSize: 12.5, marginTop: 1, textAlign: ta }}>{wc.tagline}</Text>
              </View>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.mutedForeground} />
            </Pressable>
          ) : null}

          <View style={[styles.decide, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
            {saved ? (
              <Animated.View entering={FadeIn.duration(260)} testID="like-offer" accessibilityLiveRegion="polite">
                <View style={[row, { gap: 12, alignItems: 'center' }]}>
                  <View style={[styles.savedMark, { backgroundColor: saved.action === 'PASS' ? colors.secondary : colors.primarySoft }]}>
                    <Ionicons name={saved.action === 'PASS' ? 'checkmark' : saved.action === 'SUPER_LIKE' ? 'star' : 'heart'} size={18} color={saved.action === 'PASS' ? colors.mutedForeground : colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 14.5, textAlign: ta }}>{saved.action === 'PASS' ? copy.passed : saved.action === 'SUPER_LIKE' ? copy.superLiked : copy.liked}</Text>
                    <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 3, textAlign: ta }}>{new Date(saved.updatedAt).toLocaleString(dateLocale(locale))}{saved.action !== 'PASS' ? ` · ${copy.savedHint}` : ''}</Text>
                  </View>
                </View>
                {saved.action === 'PASS' ? (
                  <Pressable testID="offer-keep" accessibilityRole="button" onPress={() => router.replace('/')} style={[styles.smallBtn, { borderColor: colors.glassLine }, row]}>
                    <Ionicons name="compass-outline" size={15} color={colors.foreground} />
                    <Text style={{ color: colors.foreground, fontWeight: W.semibold }}>{copy.discover}</Text>
                  </Pressable>
                ) : (
                  <Pressable testID="offer-start-chat" accessibilityRole="button" accessibilityLabel={`${hasChat ? copy.resume : copy.chat}, ${lc.name}`} onPress={() => router.push(`/chat/${c.id}`)} style={[styles.smallBtn, { borderColor: colors.primaryLine, backgroundColor: colors.primarySoft }, row]}>
                    <Ionicons name="chatbubble-ellipses" size={15} color={colors.accent} />
                    <Text style={{ color: colors.accent, fontWeight: W.semibold }}>{hasChat ? copy.resume : copy.chat}</Text>
                  </Pressable>
                )}
              </Animated.View>
            ) : (
              <>
                <Text style={{ color: colors.mutedForeground, fontSize: 12.5, textAlign: 'center', marginBottom: 14 }}>{user ? copy.save : copy.guestSave}</Text>
                <View style={[styles.actions, row]}>
                  <SwipeBtn testID="action-pass" icon="close" label={copy.pass} size={56} tone="muted" disabled={swipe.isPending} onPress={() => void decide('PASS')} />
                  <SwipeBtn testID="action-super-like" icon="star" label={copy.super} size={50} tone="soft" disabled={swipe.isPending} onPress={() => void decide('SUPER_LIKE')} />
                  <SwipeBtn testID="action-like" icon="heart" label={copy.like} size={64} tone="primary" disabled={swipe.isPending} onPress={() => void decide('LIKE')} />
                </View>
                {swipe.isPending && <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 10, textAlign: 'center' }}>{copy.saving}</Text>}
                {swipeError ? <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 13, marginTop: 10, textAlign: 'center' }}>{swipeError}</Text> : null}
              </>
            )}
          </View>

          <View style={{ marginTop: 8 }}>
            {facts.map(([k, v]) => (
              <View key={k} style={[styles.fact, { borderColor: colors.border }]}>
                <Text style={{ color: colors.mutedForeground, fontSize: 12, fontWeight: W.semibold, letterSpacing: 0.4, marginBottom: 5, textAlign: ta }}>{k}</Text>
                <Text style={{ color: colors.secondaryForeground, fontSize: 15, lineHeight: 22, textAlign: ta }}>{v}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      {backBtn}

      <LinearGradient pointerEvents="box-none" colors={[colors.scrimClear, colors.background]} locations={[0, 0.35]} style={[styles.cta, { paddingBottom: bottomInset + 12 }]}>
        <Pressable testID="profile-start-chat" accessibilityRole="button" accessibilityLabel={`${hasChat ? copy.resume : copy.chat}, ${lc.name}`} onPress={() => router.push(`/chat/${c.id}`)} style={({ pressed }) => [styles.ctaBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, row]}>
          <Ionicons name="chatbubble-ellipses" size={18} color={colors.primaryForeground} />
          <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold, fontSize: 16 }}>{playing ? copy.skip : hasChat ? copy.resume : copy.chat}</Text>
        </Pressable>
        <Text style={{ color: colors.mutedForeground, fontSize: 11, textAlign: 'center', marginTop: 7 }}>{playing ? copy.playHint : copy.note}</Text>
      </LinearGradient>
    </View>
  );
}

function SwipeBtn({ testID, icon, label, size, tone, disabled, onPress }: {
  testID: string; icon: React.ComponentProps<typeof Ionicons>['name']; label: string; size: number; tone: 'muted' | 'soft' | 'primary'; disabled: boolean; onPress: () => void;
}) {
  const colors = useColors();
  const bg = tone === 'primary' ? colors.primary : tone === 'soft' ? colors.primarySoft : colors.glass;
  const border = tone === 'primary' ? colors.primary : tone === 'soft' ? colors.primaryLine : colors.glassLine;
  const fg = tone === 'primary' ? colors.primaryForeground : tone === 'soft' ? colors.accent : colors.secondaryForeground;
  return (
    <View style={{ alignItems: 'center', gap: 7 }}>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderColor: border, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.9 : 1 }] }]}>
        <Ionicons name={icon} size={Math.round(size * 0.4)} color={fg} />
      </Pressable>
      <Text style={{ color: colors.mutedForeground, fontSize: 12, fontWeight: W.medium }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  playBtn: { position: 'absolute', alignSelf: 'center', alignItems: 'center', borderWidth: 1, borderRadius: 28, paddingHorizontal: 22, paddingTop: 14, paddingBottom: 12 },
  playCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  roundBtn: { position: 'absolute', width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  topFade: { position: 'absolute', top: 0, left: 0, right: 0 },
  heroText: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingBottom: 6, alignSelf: 'center', width: '100%' },
  aiPill: { alignItems: 'center', gap: 5, borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
  wrap: { paddingHorizontal: 20, paddingTop: 12, width: '100%', maxWidth: 600, alignSelf: 'center' },
  bio: { fontSize: 16, lineHeight: 24 },
  tags: { flexWrap: 'wrap', gap: 7, marginTop: 14 },
  opening: { borderLeftWidth: 2, paddingLeft: 12, marginTop: 18 },
  worldLink: { borderWidth: 1, borderRadius: 16, padding: 10, gap: 12, alignItems: 'center', marginTop: 16 },
  worldThumb: { width: 52, height: 52, borderRadius: 12, overflow: 'hidden' },
  decide: { borderWidth: 1, borderRadius: 22, padding: 18, marginTop: 22 },
  actions: { justifyContent: 'center', alignItems: 'flex-end', gap: 26 },
  savedMark: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  smallBtn: { alignSelf: 'center', height: 40, borderRadius: 20, borderWidth: 1, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 14 },
  fact: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 14 },
  cta: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 30 },
  ctaBtn: { minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', maxWidth: 560, alignSelf: 'center' },
});
