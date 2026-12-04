import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { AiCharacter, SwipeAction } from '@nexora/shared';
import { useCharacterQuery, useSwipeAction } from '@/lib/api-hooks';
import { useChat } from '@/contexts/ChatContext';
import { useAuth } from '@/contexts/AuthContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Chip, Portrait, StatePanel, W } from '@/components/NexoraUI';

type Saved = { action: SwipeAction; updatedAt: string };

export default function ProfileScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const { status, user } = useAuth();
  const profile = useCharacterQuery(status === 'signed-in' ? id : undefined);
  const swipe = useSwipeAction();
  const router = useRouter();
  const chat = useChat();
  const hasChat = !!(id && chat.getThread(id)?.turns.length);
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;
  const ar = locale === 'ar';
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  // Hold the last loaded profile: saving a choice invalidates discovery queries.
  const [held, setHeld] = useState<AiCharacter | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [swipeError, setSwipeError] = useState('');
  useEffect(() => { setSaved(null); setSwipeError(''); setHeld(null); }, [user?.id, id]);
  useEffect(() => { if (profile.data) setHeld(profile.data); }, [profile.data]);

  const copy = ar ? {
    back: 'رجوع', retry: 'إعادة المحاولة', error: 'تعذّر تحميل الملف الشخصي', ai: 'شخصية خيالية · ذكاء اصطناعي',
    about: 'نبذة', personality: 'الشخصية', interests: 'الاهتمامات', language: 'اللغة', relation: 'أسلوب العلاقة', conversation: 'أسلوب المحادثة',
    chat: 'ابدأ المحادثة', resume: 'تابع المحادثة', note: 'معاينة تجريبية · للجلسة فقط',
    save: 'احفظ اختيارك', like: 'إعجاب', super: 'إعجاب مميز', pass: 'تخطٍّ', saving: 'جارٍ الحفظ…',
    liked: 'حُفظ الإعجاب في حسابك', superLiked: 'حُفظ الإعجاب المميز في حسابك', passed: 'حُفظ التخطي. لن تظهر هذه الشخصية في الاكتشاف.',
    savedHint: 'إنها شخصية خيالية؛ لا يوجد تطابق مع شخص حقيقي.', discover: 'العودة للاكتشاف', failed: 'لم يتم حفظ اختيارك. حاول مرة أخرى.',
    unavailable: 'هذا الملف الشخصي غير متاح الآن.', login: 'سجّل الدخول لعرض الملفات الشخصية.', home: 'الصفحة الرئيسية',
  } : {
    back: 'Back', retry: 'Try again', error: 'Profile could not load', ai: 'Fictional AI character',
    about: 'About', personality: 'Personality', interests: 'Interests', language: 'Language', relation: 'Relationship style', conversation: 'Conversation style',
    chat: 'Start chat', resume: 'Continue chat', note: 'Mock preview · Session only',
    save: 'Save your choice', like: 'Like', super: 'Super like', pass: 'Pass', saving: 'Saving…',
    liked: 'Like saved to your account', superLiked: 'Super like saved to your account', passed: 'Pass saved. This character won’t appear in Discover.',
    savedHint: 'This is a fictional character — there’s no match with a real person.', discover: 'Back to Discover', failed: 'Your choice wasn’t saved. Please try again.',
    unavailable: 'This profile is not available right now.', login: 'Sign in to view profiles.', home: 'Go home',
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const c = profile.data ?? held;

  async function decide(action: SwipeAction) {
    if (!c || swipe.isPending) return;
    setSwipeError('');
    try {
      const res = await swipe.mutateAsync({ characterId: c.id, action });
      setSaved({ action: res.action, updatedAt: res.updatedAt });
      if (Platform.OS !== 'web') {
        void (action === 'PASS' ? Haptics.selectionAsync() : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)).catch(() => undefined);
      }
    } catch { setSwipeError(copy.failed); }
  }

  const topBar = (
    <View style={[styles.topBar, row]}>
      <Pressable testID="profile-back" accessibilityRole="button" accessibilityLabel={copy.back} onPress={goBack} style={[styles.roundBtn, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={22} color={colors.foreground} />
      </Pressable>
    </View>
  );

  if (status !== 'signed-in' || !id) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
        {topBar}
        {status === 'loading' ? <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
          : <StatePanel title={copy.error} body={status === 'signed-out' ? copy.login : copy.unavailable} action={copy.home} onAction={() => router.replace('/')} />}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="dark" />
      {topBar}
      {!c ? (
        profile.isPending ? (
          <View style={styles.wrap}>
            <View style={[row, { gap: 14, alignItems: 'center' }]}>
              <View style={[styles.photo, { backgroundColor: colors.muted }]} />
              <View style={{ flex: 1, gap: 9 }}><View style={[styles.skel, { backgroundColor: colors.muted, width: '60%' }]} /><View style={[styles.skel, { backgroundColor: colors.muted, width: '80%' }]} /></View>
            </View>
            <View style={[styles.skel, { backgroundColor: colors.muted, width: '100%', marginTop: 24 }]} />
            <View style={[styles.skel, { backgroundColor: colors.muted, width: '90%', marginTop: 10 }]} />
          </View>
        ) : <StatePanel title={copy.error} body={(profile.error as Error)?.message || copy.unavailable} action={copy.retry} onAction={() => void profile.refetch()} testID="profile-retry" />
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.wrap} showsVerticalScrollIndicator={false}>
            <View style={[row, { gap: 16, alignItems: 'center' }]}>
              <View style={styles.photo}><Portrait portrait={c.portrait} name={c.name} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: colors.foreground, fontWeight: W.bold, fontSize: 26, letterSpacing: -0.4, textAlign: ta }}>{c.name}<Text style={{ color: colors.mutedForeground, fontWeight: W.regular, fontSize: 18 }}>  {c.age}</Text></Text>
                <Text style={{ color: colors.primary, fontWeight: W.semibold, fontSize: 14, marginTop: 2, textAlign: ta }}>{c.occupation}</Text>
                <Text style={{ color: colors.mutedForeground, fontSize: 13, marginTop: 2, textAlign: ta }}>{c.city}, {c.country}</Text>
                <View style={[styles.aiPill, { backgroundColor: colors.secondary }, row]}>
                  <Text style={{ color: colors.primary, fontWeight: W.bold, fontSize: 10 }}>AI</Text>
                  <Text style={{ color: colors.secondaryForeground, fontSize: 11, fontWeight: W.medium }}>{copy.ai}</Text>
                </View>
              </View>
            </View>

            <Text style={[styles.bio, { color: colors.foreground, textAlign: ta }]}>{c.bio}</Text>

            <Section title={copy.personality}><Text style={[styles.body, { color: colors.secondaryForeground, textAlign: ta }]}>{c.personality}</Text></Section>
            <Section title={copy.interests}><View style={[styles.tags, row]}>{c.interests.map((i) => <Chip key={i} label={i} />)}</View></Section>
            <Section title={copy.language}><Text style={[styles.body, { color: colors.secondaryForeground, textAlign: ta }]}>{c.language} · {c.dialect}</Text></Section>
            <Section title={copy.conversation}><Text style={[styles.body, { color: colors.secondaryForeground, textAlign: ta }]}>{c.conversationStyle}</Text></Section>
            <Section title={copy.relation}><Text style={[styles.body, { color: colors.secondaryForeground, textAlign: ta }]}>{c.relationshipStyle}</Text></Section>

            <View style={[styles.decide, { borderColor: colors.border }]}>
              {saved ? (
                <View testID="like-offer" accessibilityLiveRegion="polite">
                  <View style={[row, { gap: 8, alignItems: 'center' }]}>
                    <Ionicons name={saved.action === 'PASS' ? 'checkmark-circle' : saved.action === 'SUPER_LIKE' ? 'star' : 'heart'} size={18} color={saved.action === 'PASS' ? colors.mutedForeground : colors.accent} />
                    <Text style={{ flex: 1, color: colors.foreground, fontWeight: W.semibold, fontSize: 14, textAlign: ta }}>{saved.action === 'PASS' ? copy.passed : saved.action === 'SUPER_LIKE' ? copy.superLiked : copy.liked}</Text>
                  </View>
                  <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 4, textAlign: ta }}>{new Date(saved.updatedAt).toLocaleString(ar ? 'ar' : 'en')}{saved.action !== 'PASS' ? ` · ${copy.savedHint}` : ''}</Text>
                  {saved.action === 'PASS' ? (
                    <Pressable testID="offer-keep" accessibilityRole="button" onPress={() => router.replace('/')} style={[styles.smallBtn, { borderColor: colors.border }]}>
                      <Text style={{ color: colors.primary, fontWeight: W.semibold }}>{copy.discover}</Text>
                    </Pressable>
                  ) : (
                    <Pressable testID="offer-start-chat" accessibilityRole="button" accessibilityLabel={`${hasChat ? copy.resume : copy.chat}, ${c.name}`} onPress={() => router.push(`/chat/${c.id}`)} style={[styles.smallBtn, { borderColor: colors.primary, backgroundColor: colors.secondary }, row]}>
                      <Ionicons name="chatbubble-ellipses" size={15} color={colors.primary} />
                      <Text style={{ color: colors.primary, fontWeight: W.semibold }}>{hasChat ? copy.resume : copy.chat}</Text>
                    </Pressable>
                  )}
                </View>
              ) : (
                <>
                  <Text style={{ color: colors.mutedForeground, fontSize: 12, fontWeight: W.semibold, marginBottom: 8, textAlign: ta }}>{copy.save}</Text>
                  <View style={[row, { gap: 8 }]}>
                    <SwipeBtn testID="action-like" icon="heart-outline" label={copy.like} disabled={swipe.isPending} onPress={() => void decide('LIKE')} />
                    <SwipeBtn testID="action-super-like" icon="star-outline" label={copy.super} disabled={swipe.isPending} onPress={() => void decide('SUPER_LIKE')} />
                    <SwipeBtn testID="action-pass" icon="close" label={copy.pass} disabled={swipe.isPending} onPress={() => void decide('PASS')} />
                  </View>
                  {swipe.isPending && <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 8, textAlign: ta }}>{copy.saving}</Text>}
                  {swipeError ? <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 13, marginTop: 8, textAlign: ta }}>{swipeError}</Text> : null}
                </>
              )}
            </View>
          </ScrollView>
          <View style={[styles.cta, { backgroundColor: colors.card, borderColor: colors.border, paddingBottom: bottomInset + 10 }]}>
            <Pressable testID="profile-start-chat" accessibilityRole="button" accessibilityLabel={`${hasChat ? copy.resume : copy.chat}, ${c.name}`} onPress={() => router.push(`/chat/${c.id}`)} style={({ pressed }) => [styles.ctaBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.88 : 1 }, row]}>
              <Ionicons name="chatbubble-ellipses" size={18} color={colors.primaryForeground} />
              <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold, fontSize: 16 }}>{hasChat ? copy.resume : copy.chat}</Text>
            </Pressable>
            <Text style={{ color: colors.mutedForeground, fontSize: 11, textAlign: 'center', marginTop: 6 }}>{copy.note}</Text>
          </View>
        </>
      )}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const colors = useColors();
  const { isRTL } = useLocale();
  return (
    <View style={[styles.section, { borderColor: colors.border }]}>
      <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 14, marginBottom: 6, textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
      {children}
    </View>
  );
}

function SwipeBtn({ testID, icon, label, disabled, onPress }: { testID: string; icon: React.ComponentProps<typeof Ionicons>['name']; label: string; disabled: boolean; onPress: () => void }) {
  const colors = useColors();
  const { isRTL } = useLocale();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.swipeBtn, { borderColor: colors.border, backgroundColor: pressed ? colors.secondary : colors.card, opacity: disabled ? 0.5 : 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      <Ionicons name={icon} size={16} color={icon === 'close' ? colors.mutedForeground : colors.accent} />
      <Text style={{ color: colors.foreground, fontWeight: W.medium, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  topBar: { paddingHorizontal: 12, paddingVertical: 6 },
  roundBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  wrap: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 28, width: '100%', maxWidth: 600, alignSelf: 'center' },
  photo: { width: 112, height: 140, borderRadius: 20, overflow: 'hidden' },
  aiPill: { alignSelf: 'flex-start', alignItems: 'center', gap: 6, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4, marginTop: 8 },
  bio: { fontSize: 16, lineHeight: 24, marginTop: 18 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 13, marginTop: 4 },
  body: { fontSize: 15, lineHeight: 22 },
  tags: { flexWrap: 'wrap', gap: 6 },
  skel: { height: 12, borderRadius: 6 },
  decide: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14, marginTop: 4 },
  swipeBtn: { flex: 1, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  smallBtn: { alignSelf: 'flex-start', height: 38, borderRadius: 19, borderWidth: 1, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10 },
  cta: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18, paddingTop: 10 },
  ctaBtn: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', maxWidth: 560, alignSelf: 'center' },
});
