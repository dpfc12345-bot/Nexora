import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { QA_CHAT_LIMITS, GUEST_TRIAL_LIMIT } from '@nexora/shared';
import { useCharacterQuery } from '@/lib/api-hooks';
import { useChat } from '@/contexts/ChatContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { LinearGradient } from 'expo-linear-gradient';
import { Avatar, Chip, Portrait, StatePanel, W } from '@/components/NexoraUI';

export default function ChatScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const chat = useChat();
  const thread = id ? chat.getThread(id) : undefined;
  const profile = useCharacterQuery(id);
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;
  const [draft, setDraft] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const ar = locale === 'ar';
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  const copy = ar ? {
    back: 'رجوع', profile: 'الملف الشخصي', placeholder: 'اكتب رسالة…', send: 'إرسال', stop: 'إيقاف الرد', retry: 'إعادة الإرسال',
    thinking: 'يكتب الرد…', cancelled: 'أوقفت هذا الرد. أعد الإرسال أو اكتب رسالة جديدة.',
    status: 'ذكاء اصطناعي · معاينة تجريبية · للجلسة فقط', info: 'حدود المعاينة',
    limits: ['محادثة معاينة: الردود عامة من خدمة تجريبية وليست مبنية على هذه الشخصية.', 'تُرسل الرسائل الأخيرة فقط كسياق للرد.', 'لا ذاكرة طويلة المدى ولا سجل محفوظ على الخادم.', 'تُمسح المحادثة عند إعادة تشغيل التطبيق أو تسجيل الخروج.'],
    error: 'تعذّر فتح المحادثة', unavailable: 'هذه الشخصية غير متاحة الآن.', signin: 'سجّل الدخول لبدء محادثة.', tryAgain: 'إعادة المحاولة', home: 'العودة للاكتشاف',
    ask: 'اقتراحات للبدء', about: (i: string) => `ما الذي يجذبك إلى ${i}؟`, tell: 'عرّفني بنفسك أكثر',
    trial: (r: number, l: number) => `معاينة مجانية بدون حساب · ${r} من ${l} ردود متبقية لكل الشخصيات`,
    trialLoading: 'جارٍ التحقق من رصيد المعاينة…', trialError: 'تعذّر التحقق من رصيد المعاينة.', trialRetry: 'إعادة التحقق',
    capTitle: 'انتهت ردود المعاينة المجانية', capBody: 'أنشئ حسابًا لمتابعة هذه المحادثة. تبقى رسائلك الحالية مفتوحة في هذه الجلسة من التطبيق، لكنها لا تُحفظ في حسابك.',
    register: 'إنشاء حساب للمتابعة', login: 'لدي حساب بالفعل',
    guestLimits: [`معاينة الضيف: حتى ${chat.guestTrial?.limit ?? GUEST_TRIAL_LIMIT} ردود إجمالًا عبر كل الشخصيات خلال 24 ساعة.`, 'سجل محادثة الضيف في الذاكرة فقط وقد يُمسح عند إعادة التحميل. يحتفظ الخادم مؤقتًا بنص الرد فقط لإعادة المحاولة بأمان، ولا يحفظ رسائلك.', 'إنشاء حساب يُبقي هذه المحادثة مفتوحة في هذه الجلسة؛ ليست ذاكرة محفوظة في الحساب.'],
    people: 'هذه شخصية خيالية. تعرّف على أشخاص حقيقيين باهتمامات مشتركة (اختياري)',
    limit: `حتى ${QA_CHAT_LIMITS.maxContentLength} حرف`,
  } : {
    back: 'Back', profile: 'Profile', placeholder: 'Message…', send: 'Send message', stop: 'Stop reply', retry: 'Resend',
    thinking: 'Writing a reply…', cancelled: 'You stopped this reply. Resend it or write something new.',
    status: 'AI · Mock preview · Session only', info: 'Preview limits',
    limits: ['Preview chat: replies are generic mock responses, not based on this character.', 'Only your recent messages are sent as context.', 'No long-term memory and no server-saved history.', 'This chat resets when the app restarts or you sign out.'],
    error: 'Chat could not open', unavailable: 'This character is not available right now.', signin: 'Sign in to start a conversation.', tryAgain: 'Try again', home: 'Back to Discover',
    ask: 'Ways to start', about: (i: string) => `What draws you to ${i.toLocaleLowerCase()}?`, tell: 'Tell me a bit more about yourself',
    trial: (r: number, l: number) => `Free preview, no account · ${r} of ${l} replies left across all characters`,
    trialLoading: 'Checking your preview allowance…', trialError: 'Couldn’t check your preview allowance.', trialRetry: 'Check again',
    capTitle: 'Your free preview replies are used up', capBody: 'Create an account to keep this conversation going. Your current messages stay open in this app session, but they are not saved to your account.',
    register: 'Create account to continue', login: 'I already have an account',
    guestLimits: [`Guest preview: up to ${chat.guestTrial?.limit ?? GUEST_TRIAL_LIMIT} replies in total across all characters within 24 hours.`, 'Guest chat history lives in memory only and may reset on reload. The server briefly keeps reply text so a retry is safe; it does not store your messages.', 'Creating an account keeps this chat open in this session; it is not account-saved memory.'],
    people: 'This is a fictional character. Meet real people with shared interests (optional)',
    limit: `Up to ${QA_CHAT_LIMITS.maxContentLength} characters`,
  };

  const character = profile.data;
  const { ensureThread } = chat;
  useEffect(() => { if (character && !thread) ensureThread(character); }, [character, thread, ensureThread]);
  const pending = thread?.status === 'pending';
  const reversed = useMemo(() => (thread ? [...thread.turns].reverse() : []), [thread]);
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

  const snapshot = character ?? thread?.character;
  if (!snapshot) {
    if (profile.isPending) return shell(<ActivityIndicator color={colors.primary} />);
    return shell(<StatePanel title={copy.error} body={(profile.error as Error)?.message || copy.unavailable} action={copy.tryAgain} onAction={() => void profile.refetch()} testID="chat-retry-load" />);
  }

  const turns = thread?.turns ?? [];
  const guest = chat.isGuest;
  const trial = chat.guestTrial;
  const exhausted = guest && chat.trialExhausted;
  const trialReady = !guest || (!!trial && trial.remaining > 0 && !chat.guestTrialLoading);
  const canSend = !!thread && !pending && trialReady && draft.trim().length > 0;
  const authHref = (mode: 'register' | 'login') => `/auth?mode=${mode}&next=chat&characterId=${encodeURIComponent(snapshot!.id)}` as const;
  const lastIsUser = turns[turns.length - 1]?.role === 'user';
  const prompts = character ? [...character.interests.slice(0, 2).map(copy.about), copy.tell] : [copy.tell];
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
          <Portrait portrait={snapshot.portrait} name={snapshot.name} />
          <LinearGradient pointerEvents="none" colors={[colors.scrimClear, colors.card]} locations={[0.35, 1]} style={StyleSheet.absoluteFill} />
          <View style={styles.introName}>
            <Text style={{ color: colors.onImage, fontWeight: W.bold, fontSize: 22, letterSpacing: -0.4, textAlign: ta }}>{snapshot.name} <Text style={{ color: colors.onImageMuted, fontWeight: W.regular, fontSize: 17 }}>{snapshot.age}</Text></Text>
            <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 13, fontWeight: W.medium, textAlign: ta }}>{snapshot.occupation}</Text>
          </View>
        </View>
        <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}>
      {character ? <>
        <Text numberOfLines={3} style={{ color: colors.secondaryForeground, fontSize: 14, lineHeight: 20, marginTop: 4, textAlign: ta }}>{character.bio}</Text>
        <View style={[row, styles.tags]}>{character.interests.slice(0, 4).map((i) => <Chip key={i} label={i} />)}</View>
      </> : null}
        </View>
      </View>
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
          <Pressable testID="chat-open-profile" accessibilityRole="button" accessibilityLabel={`${copy.profile}, ${snapshot.name}`} onPress={() => router.push(`/profile/${snapshot.id}`)} style={[styles.headerId, row]}>
            <Avatar portrait={snapshot.portrait} name={snapshot.name} size={36} ring={pending} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 16, textAlign: ta }}>{snapshot.name}</Text>
              <Text testID="chat-status-line" numberOfLines={1} style={{ color: colors.mutedForeground, fontSize: 11, textAlign: ta }}>{copy.status}</Text>
            </View>
          </Pressable>
          <Pressable testID="chat-open-real-people" accessibilityRole="button" accessibilityLabel={copy.people} onPress={() => router.push(`/people?characterId=${encodeURIComponent(snapshot.id)}`)} style={styles.iconBtn}>
            <Ionicons name="people-outline" size={22} color={colors.accent} />
          </Pressable>
          <Pressable testID="chat-info" accessibilityRole="button" accessibilityLabel={copy.info} accessibilityState={{ expanded: infoOpen }} onPress={() => setInfoOpen((v) => !v)} style={styles.iconBtn}>
            <Ionicons name={infoOpen ? 'information-circle' : 'information-circle-outline'} size={23} color={colors.primary} />
          </Pressable>
        </View>
        {infoOpen && (
          <View testID="chat-info-panel" style={[styles.infoPanel, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
            {(guest ? [...copy.limits.slice(0, 2), ...copy.guestLimits] : copy.limits).map((l) => (
              <View key={l} style={[row, { gap: 8 }]}>
                <View style={[styles.dot, { backgroundColor: colors.primary }]} />
                <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 13, lineHeight: 19, textAlign: ta }}>{l}</Text>
              </View>
            ))}
            <Pressable testID="chat-real-people" accessibilityRole="link" accessibilityLabel={copy.people} onPress={() => router.push(`/people?characterId=${encodeURIComponent(snapshot.id)}`)} style={[row, { gap: 8, alignItems: 'center', marginTop: 4, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
              <Ionicons name="people-outline" size={15} color={colors.accent} />
              <Text style={{ flex: 1, color: colors.accent, fontSize: 13, fontWeight: W.medium, textAlign: ta }}>{copy.people}</Text>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={15} color={colors.mutedForeground} />
            </Pressable>
          </View>
        )}
        {guest && (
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
          keyExtractor={(turn) => turn.id}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.thread}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          ListHeaderComponent={<View>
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
          renderItem={({ item: turn }) => {
            const mine = turn.role === 'user';
            const alignEnd = mine !== isRTL;
            return (
              <View testID={`chat-turn-${turn.id}`} style={[styles.bubbleRow, { justifyContent: alignEnd ? 'flex-end' : 'flex-start' }]}>
                <View style={[styles.bubble, mine ? { backgroundColor: colors.primary } : { backgroundColor: colors.secondary }, alignEnd ? styles.tailEnd : styles.tailStart]}>
                  <Text selectable style={[styles.bubbleText, { color: mine ? colors.primaryForeground : colors.foreground, writingDirection: 'auto' }]}>{turn.content}</Text>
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
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  headerWrap: { borderBottomWidth: StyleSheet.hairlineWidth },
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
