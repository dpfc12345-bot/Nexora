import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { findCharacterWorld, type AiCharacter, type SwipeAction } from '@nexora/shared';
import { Image } from 'expo-image';
import { WORLD_COVERS } from '@/components/WorldArt';
import { useCharacterQuery, useSwipeAction } from '@/lib/api-hooks';
import { useChat } from '@/contexts/ChatContext';
import { useAuth } from '@/contexts/AuthContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Chip, Portrait, Skeleton, StatePanel, W } from '@/components/NexoraUI';

type Saved = { action: SwipeAction; updatedAt: string };

export default function ProfileScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const { user } = useAuth();
  const profile = useCharacterQuery(id);
  const swipe = useSwipeAction();
  const router = useRouter();
  const chat = useChat();
  const hasChat = !!(id && chat.getThread(id)?.turns.length);
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;
  const ar = locale === 'ar';
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  const heroH = Math.min(Math.max(height * 0.6, 380), 620);
  // Hold the last loaded profile: saving a choice invalidates discovery queries.
  const [held, setHeld] = useState<AiCharacter | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [swipeError, setSwipeError] = useState('');
  useEffect(() => { setSaved(null); setSwipeError(''); setHeld(null); }, [user?.id, id]);
  useEffect(() => { if (profile.data) setHeld(profile.data); }, [profile.data]);

  const copy = ar ? {
    back: 'رجوع', retry: 'إعادة المحاولة', error: 'تعذّر تحميل الملف الشخصي', ai: 'شخصية خيالية · ذكاء اصطناعي',
    personality: 'الشخصية', interests: 'الاهتمامات', language: 'اللغة', relation: 'أسلوب العلاقة', conversation: 'أسلوب المحادثة',
    chat: 'ابدأ المحادثة', resume: 'تابع المحادثة', note: 'ردود تجريبية · المحادثة للجلسة فقط',
    save: 'ما رأيك؟ يُحفظ اختيارك في حسابك', like: 'إعجاب', super: 'مميز', pass: 'تخطٍّ', saving: 'جارٍ الحفظ…',
    liked: 'حُفظ الإعجاب في حسابك', superLiked: 'حُفظ الإعجاب المميز في حسابك', passed: 'حُفظ التخطي. لن تظهر هذه الشخصية في الاكتشاف.',
    savedHint: 'شخصية خيالية؛ لا يوجد تطابق مع شخص حقيقي.', discover: 'العودة للاكتشاف', failed: 'لم يتم حفظ اختيارك. حاول مرة أخرى.',
    unavailable: 'هذا الملف الشخصي غير متاح الآن.', home: 'الصفحة الرئيسية',
    guestSave: 'سجّل الدخول لاستخدام الإعجاب والتخطي وحفظ اختياراتك. المحادثة لا تحتاج حسابًا.',
  } : {
    back: 'Back', retry: 'Try again', error: 'Profile could not load', ai: 'Fictional AI character',
    personality: 'Personality', interests: 'Interests', language: 'Language', relation: 'Relationship style', conversation: 'Conversation style',
    chat: 'Start chat', resume: 'Continue chat', note: 'Mock replies · Chat is session-only',
    save: 'What do you think? Saved to your account', like: 'Like', super: 'Super', pass: 'Pass', saving: 'Saving…',
    liked: 'Like saved to your account', superLiked: 'Super like saved to your account', passed: 'Pass saved. This character won’t appear in Discover.',
    savedHint: 'Fictional character — there’s no match with a real person.', discover: 'Back to Discover', failed: 'Your choice wasn’t saved. Please try again.',
    unavailable: 'This profile is not available right now.', home: 'Go home',
    guestSave: 'Sign in to use and save Like, Pass and Super. Chatting needs no account.',
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const c = profile.data ?? held;

  async function decide(action: SwipeAction) {
    if (!c || swipe.isPending) return;
    if (!user) { router.push(`/auth?mode=login&next=profile&characterId=${encodeURIComponent(c.id)}`); return; }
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

  const world = findCharacterWorld(c.worldId);
  const facts: [string, string][] = [
    [copy.personality, c.personality],
    [copy.conversation, c.conversationStyle],
    [copy.relation, c.relationshipStyle],
    [copy.language, `${c.language} · ${c.dialect}`],
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: 130 + bottomInset }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeIn.duration(350)} style={{ height: heroH, width: '100%' }}>
          <Portrait portrait={c.portrait} name={c.name} />
          <LinearGradient pointerEvents="none" colors={[colors.imageBadge, colors.scrimClear]} locations={[0, 1]} style={[styles.topFade, { height: topInset + 70 }]} />
          <LinearGradient pointerEvents="none" colors={[colors.scrimClear, colors.scrimMid, colors.background]} locations={[0.4, 0.75, 1]} style={StyleSheet.absoluteFill} />
          <View style={[styles.heroText, { maxWidth: Math.min(width, 600) }]}>
            <View style={[styles.aiPill, { backgroundColor: colors.imageBadge, borderColor: colors.glassLine, alignSelf: isRTL ? 'flex-end' : 'flex-start' }, row]}>
              <Ionicons name="sparkles" size={11} color={colors.accent} />
              <Text style={{ color: colors.onImageMuted, fontSize: 11.5, fontWeight: W.medium }}>{copy.ai}</Text>
            </View>
            <View style={[row, { alignItems: 'baseline', gap: 10, marginTop: 10 }]}>
              <Text style={{ color: colors.onImage, fontWeight: W.bold, fontSize: 34, letterSpacing: -0.8 }}>{c.name}</Text>
              <Text style={{ color: colors.onImageMuted, fontSize: 22 }}>{c.age}</Text>
            </View>
            <Text style={{ color: colors.accent, fontWeight: W.semibold, fontSize: 15, marginTop: 2, textAlign: ta }}>{c.occupation}</Text>
            <View style={[row, { alignItems: 'center', gap: 4, marginTop: 4 }]}>
              <Ionicons name="location-outline" size={13} color={colors.onImageSubtle} />
              <Text style={{ color: colors.onImageSubtle, fontSize: 13 }}>{c.city}, {c.country}</Text>
            </View>
          </View>
        </Animated.View>

        <View style={styles.wrap}>
          <Animated.Text entering={FadeInDown.delay(80).duration(380)} style={[styles.bio, { color: colors.foreground, textAlign: ta }]}>{c.bio}</Animated.Text>
          <View style={[styles.tags, row]}>{c.interests.map((i) => <Chip key={i} label={i} />)}</View>
          {c.openingLine ? (
            <View testID="profile-opening-line" style={[styles.opening, { borderColor: colors.primary }]}>
              <Text style={{ color: colors.mutedForeground, fontSize: 12, fontWeight: W.semibold, marginBottom: 4, textAlign: ta }}>{ar ? 'سطر البداية (مكتوب مسبقًا)' : 'Opening line (authored)'}</Text>
              <Text style={{ color: colors.foreground, fontSize: 15, lineHeight: 22, fontStyle: 'italic', textAlign: ta }}>“{c.openingLine}”</Text>
            </View>
          ) : null}
          {world ? (
            <Pressable testID={`profile-world-${world.id}`} accessibilityRole="link" accessibilityLabel={`${ar ? world.ar.name : world.name}`} onPress={() => router.push(`/world/${world.id}`)} style={({ pressed }) => [styles.worldLink, { backgroundColor: colors.card, borderColor: colors.glassLine, transform: [{ scale: pressed ? 0.98 : 1 }] }, row]}>
              <View style={styles.worldThumb}><Image source={WORLD_COVERS[world.id]} style={StyleSheet.absoluteFill} contentFit="cover" /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: colors.mutedForeground, fontSize: 11.5, textAlign: ta }}>{ar ? 'من عالم' : 'From the world of'} · {ar ? world.ar.genre : world.genre}</Text>
                <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 15, marginTop: 1, textAlign: ta }}>{ar ? world.ar.name : world.name}</Text>
                <Text numberOfLines={1} style={{ color: colors.secondaryForeground, fontSize: 12.5, marginTop: 1, textAlign: ta }}>{ar ? world.ar.tagline : world.tagline}</Text>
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
                    <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 3, textAlign: ta }}>{new Date(saved.updatedAt).toLocaleString(ar ? 'ar' : 'en')}{saved.action !== 'PASS' ? ` · ${copy.savedHint}` : ''}</Text>
                  </View>
                </View>
                {saved.action === 'PASS' ? (
                  <Pressable testID="offer-keep" accessibilityRole="button" onPress={() => router.replace('/')} style={[styles.smallBtn, { borderColor: colors.glassLine }, row]}>
                    <Ionicons name="compass-outline" size={15} color={colors.foreground} />
                    <Text style={{ color: colors.foreground, fontWeight: W.semibold }}>{copy.discover}</Text>
                  </Pressable>
                ) : (
                  <Pressable testID="offer-start-chat" accessibilityRole="button" accessibilityLabel={`${hasChat ? copy.resume : copy.chat}, ${c.name}`} onPress={() => router.push(`/chat/${c.id}`)} style={[styles.smallBtn, { borderColor: colors.primaryLine, backgroundColor: colors.primarySoft }, row]}>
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
        <Pressable testID="profile-start-chat" accessibilityRole="button" accessibilityLabel={`${hasChat ? copy.resume : copy.chat}, ${c.name}`} onPress={() => router.push(`/chat/${c.id}`)} style={({ pressed }) => [styles.ctaBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, row]}>
          <Ionicons name="chatbubble-ellipses" size={18} color={colors.primaryForeground} />
          <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold, fontSize: 16 }}>{hasChat ? copy.resume : copy.chat}</Text>
        </Pressable>
        <Text style={{ color: colors.mutedForeground, fontSize: 11, textAlign: 'center', marginTop: 7 }}>{copy.note}</Text>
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
