import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { SwipeAction } from '@nexora/shared';
import { useChat, type ChatCharacterSnapshot } from '@/contexts/ChatContext';
import { useAuth } from '@/contexts/AuthContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { useDiscoveryQuery, useSwipeAction } from '@/lib/api-hooks';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Brand, LocaleToggle, Portrait, StatePanel } from '@/components/NexoraUI';

export default function HomeScreen() {
  const { user, status, busy, error, authenticate, clearError, retrySession, signOut } = useAuth();
  const { locale, isRTL, fonts } = useLocale();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const discovery = useDiscoveryQuery(status === 'signed-in');
  const swipe = useSwipeAction();
  const [swipeError, setSwipeError] = useState('');
  const [offer, setOffer] = useState<{ character: ChatCharacterSnapshot; action: SwipeAction } | null>(null);
  const chat = useChat();
  useEffect(() => {
    setOffer(null);
    setSwipeError('');
  }, [user?.id]);
  const ar = locale === 'ar';
  const copy = ar ? {
    eyebrow: 'مساحة خيالية، بوضوح كامل', headline: 'تواصل على\nطريقتك.', intro: 'اكتشف رفقاء ذكاء اصطناعي خياليين، وتعرّف عليهم بمحادثاتك الخاصة.',
    login: 'تسجيل الدخول', register: 'إنشاء حساب', email: 'البريد الإلكتروني', password: 'كلمة المرور', submit: mode === 'login' ? 'متابعة إلى حسابك' : 'إنشاء حسابك',
    switch: mode === 'login' ? 'جديد هنا؟ إنشاء حساب' : 'لديك حساب؟ تسجيل الدخول', ai: 'كل شخصية خيالية ومُنشأة بالذكاء الاصطناعي. لا يوجد أشخاص حقيقيون هنا.',
    adults: 'للبالغين فقط · يجب أن يكون عمرك 18 عامًا أو أكثر', min: 'يجب أن تتكوّن كلمة المرور من 12 حرفًا على الأقل.',
    title: 'تعرّف على رفقاء جدد', sub: 'كل شخصية خيالية ومُنشأة بالذكاء الاصطناعي.', fictional: 'شخصية خيالية · ذكاء اصطناعي',
    pass: 'تخطي', like: 'إعجاب', super: 'إعجاب مميز', profile: 'عرض الملف الشخصي', empty: 'وصلت إلى نهاية القائمة', emptySub: 'يمكنك العودة لاحقًا لاستكشاف المزيد.',
    retry: 'إعادة المحاولة', chat: 'ابدأ المحادثة', recent: 'محادثات هذه الجلسة', recentNote: 'تُمسح عند إعادة تشغيل التطبيق', liked: 'أعجبتك', superLiked: 'أرسلت إعجابًا مميزًا إلى', offerBody: 'ابدأ محادثة معاينة الآن، أو تابع الاكتشاف.', keep: 'تابع الاكتشاف', preview: 'محادثة معاينة تجريبية', loading: 'جارٍ العثور على رفقاء', error: 'تعذّر تحميل الاستكشاف', signout: 'تسجيل الخروج', failed: 'لم يتم حفظ اختيارك. حاول مرة أخرى.',
  } : {
    eyebrow: 'A fictional space, made clear', headline: 'Connection,\non your terms.', intro: 'Meet fictional AI companions and get to know them through thoughtful conversation.',
    login: 'Sign in', register: 'Create account', email: 'Email address', password: 'Password', submit: mode === 'login' ? 'Continue to your account' : 'Create your account',
    switch: mode === 'login' ? 'New to NEXORA? Create an account' : 'Already have an account? Sign in', ai: 'Every character is fictional and AI-generated. There are no real people here.',
    adults: 'Adults only · You must be 18 or older', min: 'Password must be at least 12 characters.',
    title: 'Meet someone new', sub: 'Every companion is fictional and AI-generated.', fictional: 'FICTIONAL AI CHARACTER',
    pass: 'Pass', like: 'Like', super: 'Super like', profile: 'View full profile', empty: 'You’re all caught up', emptySub: 'Come back later to discover more companions.',
    retry: 'Try again', chat: 'Start chat', recent: 'Chats this session', recentNote: 'Cleared when the app restarts', liked: 'You liked', superLiked: 'You super liked', offerBody: 'Start a preview chat now, or keep discovering.', keep: 'Keep discovering', preview: 'Preview mock chat', loading: 'Finding companions', error: 'Discovery could not load', signout: 'Sign out', failed: 'Your choice wasn’t saved. Please try again.',
  };
  const textAlign = isRTL ? 'right' as const : 'left' as const;

  async function submit() {
    setFormError('');
    clearError();
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError(ar ? 'يرجى إدخال بريد إلكتروني صالح.' : 'Enter a valid email address.');
      return;
    }
    if (password.length < 12) { setFormError(copy.min); return; }
    try {
      await authenticate(mode, { email: email.trim(), password });
      setPassword('');
    } catch (submitError) {
      setFormError(
        submitError instanceof Error
          ? submitError.message
          : (ar ? 'تعذّر إكمال الطلب. حاول مرة أخرى.' : 'We couldn’t complete that request. Please try again.'),
      );
    }
  }

  async function decide(action: SwipeAction) {
    const character = discovery.data?.[0];
    if (!character || swipe.isPending) return;
    setSwipeError('');
    try {
      await swipe.mutateAsync({ characterId: character.id, action });
      if (action !== 'PASS') setOffer({ character, action });
      if (Platform.OS !== 'web') {
        const feedback =
          action === 'PASS'
            ? Haptics.selectionAsync()
            : Haptics.impactAsync(
                action === 'LIKE'
                  ? Haptics.ImpactFeedbackStyle.Light
                  : Haptics.ImpactFeedbackStyle.Medium,
              );
        void feedback.catch(() => undefined);
      }
    } catch { setSwipeError(copy.failed); }
  }

  if (status === 'loading') return <View style={[styles.center, { backgroundColor: colors.background, paddingTop: topInset }]}><StatusBar style="dark" /><Brand /><View style={styles.sessionLoading}><ActivityIndicator color={colors.primary} /><Text style={[styles.muted, { color: colors.mutedForeground, fontFamily: fonts.regular }]}>{ar ? 'جارٍ استعادة جلستك' : 'Restoring your session'}</Text></View></View>;
  if (status === 'error') return <View style={[styles.center, { backgroundColor: colors.background, padding: 24, paddingTop: topInset }]}><Brand /><StatePanel title={ar ? 'تعذّر التحقق من الجلسة' : 'Session check failed'} body={error || (ar ? 'تحقق من اتصالك وحاول مرة أخرى.' : 'Check your connection and try again.')} action={copy.retry} onAction={() => void retrySession()} testID="session-retry" /></View>;
  if (status === 'signed-out') return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="dark" />
      <KeyboardAwareScrollViewCompat contentContainerStyle={[styles.authScroll, { paddingBottom: bottomInset + 28 }]} bottomOffset={24} keyboardShouldPersistTaps="handled">
        <View style={[styles.authTop, isRTL && styles.rowRTL]}><Brand /><LocaleToggle /></View>
        <View style={[styles.story, { backgroundColor: colors.secondary }]}>
          <Text style={[styles.eyebrow, { color: colors.primary, fontFamily: fonts.semibold, textAlign }]}>{copy.eyebrow}</Text>
          <Text style={[styles.heroTitle, { color: colors.foreground, fontFamily: fonts.medium, textAlign }]}>{copy.headline}</Text>
          <Text style={[styles.intro, { color: colors.mutedForeground, fontFamily: fonts.regular, textAlign }]}>{copy.intro}</Text>
          <View style={[styles.disclosure, { borderColor: colors.border }, isRTL && styles.rowRTL]}>
            <View style={[styles.aiDot, { borderColor: colors.primary }]}><Text style={{ color: colors.primary, fontFamily: fonts.semibold }}>AI</Text></View>
            <Text style={[styles.disclosureText, { color: colors.mutedForeground, fontFamily: fonts.regular, textAlign }]}>{copy.ai}</Text>
          </View>
        </View>
        <View style={styles.formWrap}>
          <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: fonts.semibold, textAlign }]}>{mode === 'login' ? copy.login : copy.register}</Text>
          <View style={[styles.tabs, { backgroundColor: colors.muted, borderColor: colors.border }, isRTL && styles.rowRTL]}>
            {(['login', 'register'] as const).map((item) => <Pressable key={item} testID={`auth-tab-${item}`} accessibilityRole="tab" accessibilityState={{ selected: mode === item }} onPress={() => { setMode(item); setFormError(''); clearError(); }} style={[styles.tab, mode === item && { backgroundColor: colors.card }]}><Text style={{ color: mode === item ? colors.foreground : colors.mutedForeground, fontFamily: fonts.medium }}>{item === 'login' ? copy.login : copy.register}</Text></Pressable>)}
          </View>
          <Text style={[styles.label, { color: colors.mutedForeground, fontFamily: fonts.medium, textAlign }]}>{copy.email}</Text>
          <TextInput testID="auth-email" accessibilityLabel={copy.email} autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} textContentType="emailAddress" style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground, fontFamily: fonts.regular }]} textAlign="left" placeholder="name@example.com" placeholderTextColor={colors.mutedForeground} />
          <Text style={[styles.label, { color: colors.mutedForeground, fontFamily: fonts.medium, textAlign }]}>{copy.password}</Text>
          <TextInput testID="auth-password" accessibilityLabel={copy.password} autoCapitalize="none" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} secureTextEntry value={password} onChangeText={setPassword} textContentType={mode === 'login' ? 'password' : 'newPassword'} style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground, fontFamily: fonts.regular }]} textAlign="left" />
          {(formError || error) ? <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.destructive, fontFamily: fonts.regular }]}>{formError || error}</Text> : null}
          <Pressable testID="auth-submit" accessibilityRole="button" accessibilityLabel={copy.submit} onPress={() => void submit()} disabled={busy} style={[styles.primaryButton, { backgroundColor: colors.primary }, isRTL && styles.rowRTL]}>
            {busy ? <ActivityIndicator color={colors.primaryForeground} /> : <Text style={{ color: colors.primaryForeground, fontFamily: fonts.semibold }}>{copy.submit}</Text>}
            {!busy && <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={18} color={colors.primaryForeground} />}
          </Pressable>
          <Pressable testID="auth-switch" accessibilityRole="button" onPress={() => { setMode(mode === 'login' ? 'register' : 'login'); setFormError(''); clearError(); }} style={styles.switchButton}><Text style={{ color: colors.primary, fontFamily: fonts.medium }}>{copy.switch}</Text></Pressable>
          <Text style={[styles.adultNote, { color: colors.mutedForeground, fontFamily: fonts.regular }]}>{copy.adults}</Text>
        </View>
      </KeyboardAwareScrollViewCompat>
    </View>
  );

  const character = discovery.data?.[0];
  async function handleSignOut() {
    try {
      await signOut();
    } catch {
      // AuthContext exposes the failure message while preserving the session.
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="dark" />
      <View style={[styles.topBar, { borderColor: colors.border, backgroundColor: colors.card }, isRTL && styles.rowRTL]}>
        <Brand />
        <View style={[styles.topActions, isRTL && styles.rowRTL]}><LocaleToggle /><Pressable testID="sign-out" accessibilityRole="button" accessibilityLabel={copy.signout} disabled={busy} onPress={() => void handleSignOut()} style={styles.iconButton}>{busy ? <ActivityIndicator color={colors.mutedForeground} /> : <Ionicons name="log-out-outline" size={21} color={colors.mutedForeground} />}</Pressable></View>
      </View>
      <ScrollView contentContainerStyle={[styles.discoveryScroll, { paddingBottom: bottomInset + 22 }]} showsVerticalScrollIndicator={false}>
        {error ? <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.destructive, fontFamily: fonts.regular }]}>{error}</Text> : null}
        {chat.threads.length > 0 && (
          <View style={styles.recentWrap}>
            <View style={[styles.recentHead, isRTL && styles.rowRTL]}>
              <Text style={{ color: colors.foreground, fontFamily: fonts.semibold, fontSize: 14 }}>{copy.recent}</Text>
              <Text style={{ color: colors.mutedForeground, fontFamily: fonts.regular, fontSize: 11 }}>{copy.recentNote}</Text>
            </View>
            {chat.threads.slice(0, 3).map((t) => {
              const last = t.turns[t.turns.length - 1];
              return (
                <Pressable key={t.character.id} testID={`recent-chat-${t.character.id}`} accessibilityRole="button" accessibilityLabel={`${copy.chat}, ${t.character.name}`} onPress={() => router.push(`/chat/${t.character.id}`)} style={[styles.recentRow, { borderColor: colors.border }, isRTL && styles.rowRTL]}>
                  <View style={styles.recentAvatar}><Portrait portrait={t.character.portrait} name={t.character.name} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.foreground, fontFamily: fonts.medium, fontSize: 15, textAlign }}>{t.character.name}</Text>
                    <Text numberOfLines={1} style={{ color: colors.mutedForeground, fontFamily: fonts.regular, fontSize: 13, marginTop: 2, textAlign }}>{last?.content}</Text>
                  </View>
                  <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.mutedForeground} />
                </Pressable>
              );
            })}
          </View>
        )}
        <Text style={[styles.discoverTitle, { color: colors.foreground, fontFamily: fonts.semibold, textAlign }]}>{copy.title}</Text>
        <Text style={[styles.discoverSub, { color: colors.mutedForeground, fontFamily: fonts.regular, textAlign }]}>{copy.sub}</Text>
        {discovery.isPending ? <View style={[styles.loadingCard, { backgroundColor: colors.card, borderColor: colors.border }]}><View style={[styles.skeletonImage, { backgroundColor: colors.muted }]} /><View style={{ padding: 20, gap: 10 }}><View style={[styles.skeletonLine, { backgroundColor: colors.muted, width: '44%' }]} /><View style={[styles.skeletonLine, { backgroundColor: colors.muted, width: '78%' }]} /></View></View>
          : discovery.isError ? <StatePanel title={copy.error} body={(discovery.error as Error)?.message || copy.retry} action={copy.retry} onAction={() => void discovery.refetch()} testID="discovery-retry" />
              : offer ? (
                <View testID="like-offer" style={[styles.offer, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={styles.offerAvatar}><Portrait portrait={offer.character.portrait} name={offer.character.name} /></View>
                  <View style={[styles.offerIcon, { backgroundColor: colors.secondary }, isRTL && styles.rowRTL]}>
                    <Ionicons name={offer.action === 'SUPER_LIKE' ? 'star' : 'heart'} size={13} color={colors.accent} />
                    <Text style={{ color: colors.primary, fontFamily: fonts.medium, fontSize: 12 }}>{offer.action === 'SUPER_LIKE' ? copy.superLiked : copy.liked} {offer.character.name}</Text>
                  </View>
                  <Text style={{ color: colors.mutedForeground, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 10 }}>{copy.offerBody}</Text>
                  <Pressable testID="offer-start-chat" accessibilityRole="button" accessibilityLabel={`${copy.chat}, ${offer.character.name}`} onPress={() => { const c = offer.character; setOffer(null); router.push(`/chat/${c.id}`); }} style={[styles.chatButton, { backgroundColor: colors.primary, alignSelf: 'stretch', marginTop: 18 }, isRTL && styles.rowRTL]}>
                    <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.primaryForeground} />
                    <Text style={{ color: colors.primaryForeground, fontFamily: fonts.semibold, fontSize: 15 }}>{copy.chat}</Text>
                  </Pressable>
                  <Pressable testID="offer-keep" accessibilityRole="button" accessibilityLabel={copy.keep} onPress={() => setOffer(null)} style={styles.switchButton}>
                    <Text style={{ color: colors.primary, fontFamily: fonts.medium }}>{copy.keep}</Text>
                  </Pressable>
                </View>
              )
              : !character ? <StatePanel title={copy.empty} body={copy.emptySub} action={copy.retry} onAction={() => void discovery.refetch()} testID="discovery-empty-retry" />
              : <>
                <View style={[styles.profileCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={[styles.photoStage, { backgroundColor: colors.secondary }]}>
                    <Portrait portrait={character.portrait} name={character.name} />
                    <View style={[styles.photoShade, { backgroundColor: colors.imageOverlay }]} />
                    <View style={[styles.fictionBadge, { backgroundColor: colors.imageBadge }, isRTL && styles.rowRTL]}><Text style={[styles.badgeAI, { color: colors.onImage }]}>AI</Text><Text style={[styles.badgeText, { color: colors.onImage, fontFamily: fonts.medium }]}>{copy.fictional}</Text></View>
                    <View style={[styles.identity, isRTL && { alignItems: 'flex-end' }]}>
                      <Text style={[styles.name, { color: colors.onImage, fontFamily: fonts.semibold, textAlign }]}>{character.name}<Text style={[styles.age, { color: colors.onImageMuted, fontFamily: fonts.regular }]}>, {character.age}</Text></Text>
                      <Text style={[styles.location, { color: colors.onImageSubtle, fontFamily: fonts.regular, textAlign }]}>{character.city}, {character.country}</Text>
                    </View>
                  </View>
                  <View style={styles.profileBody}>
                    <Text style={[styles.occupation, { color: colors.primary, fontFamily: fonts.semibold, textAlign }]}>{character.occupation}</Text>
                    <Text style={[styles.bio, { color: colors.mutedForeground, fontFamily: fonts.regular, textAlign }]} numberOfLines={3}>{character.bio}</Text>
                    <View style={[styles.tagRow, isRTL && styles.rowRTL]}>{character.interests.slice(0, 4).map((interest) => <View key={interest} style={[styles.tag, { backgroundColor: colors.secondary, borderColor: colors.border }]}><Text style={{ color: colors.primary, fontFamily: fonts.medium }}>{interest}</Text></View>)}</View>
                    <View style={[styles.cardActions, isRTL && styles.rowRTL]}>
                    <Pressable testID="discovery-start-chat" accessibilityRole="button" accessibilityLabel={`${copy.chat}, ${character.name}`} onPress={() => router.push(`/chat/${character.id}`)} style={[styles.chatButton, { backgroundColor: colors.primary, flex: 1 }, isRTL && styles.rowRTL]}>
                      <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.primaryForeground} />
                      <Text style={{ color: colors.primaryForeground, fontFamily: fonts.semibold, fontSize: 15 }}>{copy.chat}</Text>
                    </Pressable>
                    <Pressable testID="open-profile" accessibilityRole="button" accessibilityLabel={`${copy.profile}, ${character.name}`} onPress={() => router.push(`/profile/${character.id}`)} style={[styles.profileLink, isRTL && styles.rowRTL]}><Text style={{ color: colors.primary, fontFamily: fonts.semibold }}>{ar ? 'الملف' : 'Profile'}</Text><Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={16} color={colors.primary} /></Pressable>
                    </View>
                    <Text style={{ color: colors.mutedForeground, fontFamily: fonts.regular, fontSize: 11, marginTop: 8, textAlign }}>{copy.preview}</Text>
                  </View>
                </View>
                <View style={[styles.controls, isRTL && styles.rowRTL]}>
                  <ActionButton testID="action-pass" label={copy.pass} icon="close" color={colors.mutedForeground} disabled={swipe.isPending} onPress={() => void decide('PASS')} />
                  <ActionButton testID="action-like" label={copy.like} icon="heart-outline" color={colors.primaryForeground} primary={colors.primary} disabled={swipe.isPending} onPress={() => void decide('LIKE')} />
                  <ActionButton testID="action-super-like" label={copy.super} icon="star-outline" color={colors.accent} disabled={swipe.isPending} onPress={() => void decide('SUPER_LIKE')} />
                </View>
                {swipe.isPending && <Text style={[styles.muted, { color: colors.mutedForeground, fontFamily: fonts.regular }]}>{ar ? 'جارٍ حفظ اختيارك…' : 'Saving your choice…'}</Text>}
                {(swipeError || swipe.isError) && <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.destructive, fontFamily: fonts.regular }]}>{swipeError || copy.failed}</Text>}
              </>}
      </ScrollView>
    </View>
  );
}

function ActionButton({ testID, label, icon, color, primary, disabled, onPress }: { testID: string; label: string; icon: React.ComponentProps<typeof Ionicons>['name']; color: string; primary?: string; disabled: boolean; onPress: () => void }) {
  const { fonts } = useLocale();
  const colors = useColors();
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={styles.action}>
    <View style={[styles.actionCircle, { backgroundColor: primary || colors.card, borderColor: primary || colors.border }]}><Ionicons name={icon} size={primary ? 27 : 23} color={color} /></View>
    <Text style={[styles.actionLabel, { color: colors.mutedForeground, fontFamily: fonts.medium }]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sessionLoading: { marginTop: 28, alignItems: 'center', gap: 12 },
  muted: { fontSize: 13 },
  authScroll: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 28 },
  authTop: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowRTL: { flexDirection: 'row-reverse' },
  story: { marginTop: 8, borderRadius: 18, padding: 20, overflow: 'hidden' },
  eyebrow: { fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 10 },
  heroTitle: { fontSize: 28, lineHeight: 35, letterSpacing: -0.5 },
  intro: { fontSize: 15, lineHeight: 24, marginTop: 14 },
  disclosure: { marginTop: 24, paddingTop: 16, borderTopWidth: 1, flexDirection: 'row', gap: 12, alignItems: 'center' },
  aiDot: { width: 36, height: 36, borderWidth: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  disclosureText: { flex: 1, fontSize: 12, lineHeight: 19 },
  formWrap: { paddingTop: 22 },
  sectionTitle: { fontSize: 23, marginBottom: 18 },
  tabs: { flexDirection: 'row', borderWidth: 1, borderRadius: 13, padding: 4, marginBottom: 22 },
  tab: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  label: { fontSize: 12, marginBottom: 8, marginTop: 14 },
  input: { height: 50, borderWidth: 1, borderRadius: 11, paddingHorizontal: 14, fontSize: 15 },
  errorText: { marginTop: 12, fontSize: 13, lineHeight: 20 },
  primaryButton: { minHeight: 52, borderRadius: 12, paddingHorizontal: 17, marginTop: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  adultNote: { fontSize: 11, textAlign: 'center', marginTop: 19 },
  topBar: { minHeight: 62, paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  discoveryScroll: { paddingHorizontal: 18, paddingTop: 18, alignItems: 'center' },
  discoverTitle: { width: '100%', fontSize: 21, letterSpacing: -0.3 },
  discoverSub: { width: '100%', fontSize: 13, lineHeight: 20, marginTop: 7, marginBottom: 19 },
  profileCard: { width: '100%', maxWidth: 500, overflow: 'hidden', borderRadius: 20, borderWidth: 1 },
  photoStage: { height: 340, overflow: 'hidden' },
  photoShade: { position: 'absolute', left: 0, right: 0, bottom: 0, top: '48%' },
  fictionBadge: { position: 'absolute', top: 15, left: 14, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 7 },
  badgeAI: { fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
  badgeText: { fontSize: 9, letterSpacing: 0.8 },
  identity: { position: 'absolute', bottom: 20, left: 20, right: 20 },
  name: { fontSize: 29 },
  age: { fontSize: 19 },
  location: { fontSize: 13, marginTop: 4 },
  profileBody: { paddingHorizontal: 19, paddingTop: 16, paddingBottom: 14 },
  occupation: { fontSize: 12 },
  bio: { fontSize: 14, lineHeight: 21, marginTop: 7, marginBottom: 12 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  tag: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 },
  profileLink: { minHeight: 48, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 },
  chatButton: { minHeight: 48, borderRadius: 13, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  recentWrap: { width: '100%', maxWidth: 500, marginBottom: 22 },
  recentHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 },
  recentRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  recentAvatar: { width: 42, height: 42, borderRadius: 21, overflow: 'hidden' },
  offer: { width: '100%', maxWidth: 500, borderWidth: 1, borderRadius: 20, padding: 22, alignItems: 'center' },
  offerAvatar: { width: 96, height: 96, borderRadius: 48, overflow: 'hidden', marginBottom: 14 },
  offerIcon: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 16 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 35, marginTop: 20, marginBottom: 4 },
  action: { alignItems: 'center', gap: 7 },
  actionCircle: { width: 52, height: 52, borderWidth: 1, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: 11 },
  loadingCard: { width: '100%', maxWidth: 500, borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  skeletonImage: { height: 390 },
  skeletonLine: { height: 11, borderRadius: 6 },
});
