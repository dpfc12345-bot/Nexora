import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { QA_CHAT_LIMITS } from '@nexora/shared';
import { useCharacterQuery } from '@/lib/api-hooks';
import { useAuth } from '@/contexts/AuthContext';
import { useChat } from '@/contexts/ChatContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Brand, Portrait, StatePanel } from '@/components/NexoraUI';

export default function ChatScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const { status, retrySession, error: authError } = useAuth();
  const chat = useChat();
  const thread = id ? chat.getThread(id) : undefined;
  const profile = useCharacterQuery(status === 'signed-in' && id ? id : undefined);
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL, fonts } = useLocale();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;
  const [draft, setDraft] = useState('');
  const ar = locale === 'ar';
  const textAlign = isRTL ? 'right' as const : 'left' as const;
  const copy = ar ? {
    back: 'رجوع', profile: 'الملف الشخصي', placeholder: 'اكتب رسالة…', send: 'إرسال', stop: 'إيقاف الرد', retry: 'إعادة الإرسال',
    thinking: 'يكتب الرد…', cancelled: 'أوقفت هذا الرد. يمكنك إعادة الإرسال أو كتابة رسالة جديدة.', ai: 'شخصية خيالية · ذكاء اصطناعي',
    notice: 'محادثة معاينة: الردود تأتي من خدمة رفيق تجريبية عامة، وليست مبنية على هذه الشخصية. تُرسل الرسائل الأخيرة كسياق فقط، دون ذاكرة طويلة المدى أو سجل محفوظ. تُمسح المحادثة عند إعادة تشغيل التطبيق.',
    start: 'ابدأ بسؤال بسيط', error: 'تعذّر فتح المحادثة', unavailable: 'هذه الشخصية غير متاحة الآن.', signin: 'سجّل الدخول لبدء محادثة.', tryAgain: 'إعادة المحاولة', home: 'العودة للاكتشاف',
    prompts: ['كيف كان يومك؟', 'أخبرني شيئًا يجعلك تبتسم', 'ما الذي تحب الحديث عنه؟'], limit: `حتى ${QA_CHAT_LIMITS.maxContentLength} حرف`,
  } : {
    back: 'Back', profile: 'Profile', placeholder: 'Write a message…', send: 'Send message', stop: 'Stop reply', retry: 'Resend',
    thinking: 'Writing a reply…', cancelled: 'You stopped this reply. Resend it or write something new.', ai: 'Fictional AI character',
    notice: 'Preview chat: replies come from a general mock companion service. They are not based on this character. Recent messages are sent as context, but there is no long-term memory or saved history. This chat resets when the app restarts.',
    start: 'Start with something simple', error: 'Chat could not open', unavailable: 'This character is not available right now.', signin: 'Sign in to start a conversation.', tryAgain: 'Try again', home: 'Back to discovery',
    prompts: ['How was your day?', 'Tell me something that makes you smile', 'What do you love talking about?'], limit: `Up to ${QA_CHAT_LIMITS.maxContentLength} characters`,
  };

  const character = profile.data;
  const { ensureThread } = chat;
  useEffect(() => { if (character && !thread) ensureThread(character); }, [character, thread, ensureThread]);
  const pending = thread?.status === 'pending';
  const reversed = useMemo(() => (thread ? [...thread.turns].reverse() : []), [thread]);

  const shell = (node: React.ReactNode) => <View style={[styles.center, { backgroundColor: colors.background, paddingTop: topInset }]}><StatusBar style="dark" /><Brand />{node}</View>;
  if (status === 'loading') return shell(<ActivityIndicator style={{ marginTop: 24 }} color={colors.primary} />);
  if (status === 'error') return shell(<StatePanel title={copy.error} body={authError || copy.unavailable} action={copy.tryAgain} onAction={() => void retrySession()} />);
  if (status === 'signed-out') return shell(<StatePanel title={copy.error} body={copy.signin} action={copy.home} onAction={() => router.replace('/')} />);
  if (!id) return shell(<StatePanel title={copy.error} body={copy.unavailable} action={copy.home} onAction={() => router.replace('/')} />);

  const snapshot = character ?? thread?.character;
  if (!snapshot) {
    if (profile.isPending) return shell(<ActivityIndicator style={{ marginTop: 24 }} color={colors.primary} />);
    return shell(<StatePanel title={copy.error} body={(profile.error as Error)?.message || copy.unavailable} action={copy.tryAgain} onAction={() => void profile.refetch()} testID="chat-retry-load" />);
  }

  const turns = thread?.turns ?? [];
  const canSend = !!thread && !pending && draft.trim().length > 0;
  const lastIsUser = turns[turns.length - 1]?.role === 'user';
  function submit(text = draft) {
    if (!id || !thread || pending || !text.trim()) return;
    chat.send(id, text);
    setDraft('');
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="dark" />
      <View style={[styles.header, { backgroundColor: colors.card, borderColor: colors.border }, isRTL && styles.rowRTL]}>
        <Pressable testID="chat-back" accessibilityRole="button" accessibilityLabel={copy.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.iconButton}>
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.foreground} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${copy.profile}, ${snapshot.name}`} onPress={() => router.push(`/profile/${snapshot.id}`)} style={[styles.headerId, isRTL && styles.rowRTL]}>
          <View style={styles.avatar}><Portrait portrait={snapshot.portrait} name={snapshot.name} /></View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={[styles.headerName, { color: colors.foreground, fontFamily: fonts.semibold, textAlign }]}>{snapshot.name}</Text>
            <Text numberOfLines={1} style={[styles.headerMeta, { color: colors.mutedForeground, fontFamily: fonts.regular, textAlign }]}>{copy.ai}</Text>
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.profile} onPress={() => router.push(`/profile/${snapshot.id}`)} style={styles.iconButton}>
          <Ionicons name="information-circle-outline" size={23} color={colors.primary} />
        </Pressable>
      </View>

      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }} keyboardVerticalOffset={0}>
        <FlatList
          inverted
          data={reversed}
          keyExtractor={(turn) => turn.id}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.thread}
          ListHeaderComponent={<>
          {pending && (
            <View accessibilityLiveRegion="polite" style={[styles.thinking, isRTL && styles.rowRTL]}>
              <ActivityIndicator size="small" color={colors.accent} />
              <Text style={{ color: colors.mutedForeground, fontFamily: fonts.regular, fontSize: 13 }}>{copy.thinking}</Text>
            </View>
          )}
          {(thread?.status === 'error' || thread?.status === 'cancelled') && lastIsUser && (
            <View accessibilityRole="alert" style={[styles.errorBox, { borderColor: thread.status === 'error' ? colors.destructive : colors.border }]}>
              <Text style={{ color: thread.status === 'error' ? colors.destructive : colors.mutedForeground, fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, textAlign }}>{thread.status === 'error' ? thread.error : copy.cancelled}</Text>
              <Pressable testID="chat-retry" accessibilityRole="button" accessibilityLabel={copy.retry} onPress={() => chat.retry(id)} style={[styles.retryBtn, isRTL && styles.rowRTL]}>
                <Ionicons name="refresh" size={15} color={colors.primary} />
                <Text style={{ color: colors.primary, fontFamily: fonts.semibold }}>{copy.retry}</Text>
              </Pressable>
            </View>
          )}
          </>}
          ListFooterComponent={<View style={{ gap: 10 }}>
          <View style={[styles.notice, { backgroundColor: colors.secondary }, isRTL && styles.rowRTL]}>
            <Ionicons name="flask-outline" size={16} color={colors.primary} style={{ marginTop: 2 }} />
            <Text style={[styles.noticeText, { color: colors.secondaryForeground, fontFamily: fonts.regular, textAlign }]}>{copy.notice}</Text>
          </View>
          <View style={styles.intro}>
            <View style={styles.introAvatar}><Portrait portrait={snapshot.portrait} name={snapshot.name} /></View>
            <Text style={[styles.introName, { color: colors.foreground, fontFamily: fonts.semibold }]}>{snapshot.name}, {snapshot.age}</Text>
            <Text style={[styles.introMeta, { color: colors.mutedForeground, fontFamily: fonts.regular }]}>{snapshot.occupation}</Text>
          </View>

          {turns.length === 0 && (
            <View style={{ gap: 8 }}>
              <Text style={[styles.startLabel, { color: colors.mutedForeground, fontFamily: fonts.medium, textAlign }]}>{copy.start}</Text>
              {copy.prompts.map((p) => (
                <Pressable key={p} accessibilityRole="button" accessibilityLabel={p} disabled={!thread} onPress={() => submit(p)} style={[styles.prompt, { borderColor: colors.border, backgroundColor: colors.card }, isRTL && styles.rowRTL]}>
                  <Text style={{ flex: 1, color: colors.foreground, fontFamily: fonts.regular, fontSize: 15, textAlign }}>{p}</Text>
                  <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={16} color={colors.primary} />
                </Pressable>
              ))}
            </View>
          )}

          </View>}
          renderItem={({ item: turn }) => {
            const mine = turn.role === 'user';
            const alignEnd = mine !== isRTL;
            return (
              <View key={turn.id} style={[styles.bubbleRow, { justifyContent: alignEnd ? 'flex-end' : 'flex-start' }]}>
                <View style={[styles.bubble, mine ? { backgroundColor: colors.primary } : { backgroundColor: colors.card, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth }, alignEnd ? styles.tailEnd : styles.tailStart]}>
                  <Text selectable style={[styles.bubbleText, { color: mine ? colors.primaryForeground : colors.foreground, fontFamily: fonts.regular, writingDirection: 'auto' }]}>{turn.content}</Text>
                </View>
              </View>
            );
          }}
        />

        <View style={[styles.composer, { borderColor: colors.border, backgroundColor: colors.card, paddingBottom: bottomInset + 10 }, isRTL && styles.rowRTL]}>
          <TextInput
            testID="chat-input" accessibilityLabel={copy.placeholder} accessibilityHint={copy.limit}
            value={draft} onChangeText={setDraft} placeholder={copy.placeholder} placeholderTextColor={colors.mutedForeground}
            multiline maxLength={QA_CHAT_LIMITS.maxContentLength} editable={!!thread}
            style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.foreground, fontFamily: fonts.regular, textAlign }]}
          />
          {pending ? (
            <Pressable testID="chat-stop" accessibilityRole="button" accessibilityLabel={copy.stop} onPress={() => chat.cancel(id)} style={[styles.sendBtn, { backgroundColor: colors.accent }]}>
              <Ionicons name="stop" size={16} color={colors.accentForeground} />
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  rowRTL: { flexDirection: 'row-reverse' },
  header: { minHeight: 60, paddingHorizontal: 6, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerId: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 38, height: 38, borderRadius: 19, overflow: 'hidden' },
  headerName: { fontSize: 16 },
  headerMeta: { fontSize: 11, marginTop: 1 },
  thread: { padding: 16, gap: 10, flexGrow: 1 },
  notice: { flexDirection: 'row', gap: 9, padding: 12, borderRadius: 12 },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 18 },
  intro: { alignItems: 'center', paddingVertical: 18 },
  introAvatar: { width: 72, height: 72, borderRadius: 36, overflow: 'hidden', marginBottom: 10 },
  introName: { fontSize: 17 },
  introMeta: { fontSize: 13, marginTop: 3 },
  startLabel: { fontSize: 12, marginBottom: 2 },
  prompt: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  bubbleRow: { flexDirection: 'row' },
  bubble: { maxWidth: '82%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  tailEnd: { borderBottomRightRadius: 6 },
  tailStart: { borderBottomLeftRadius: 6 },
  bubbleText: { fontSize: 16, lineHeight: 23 },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingVertical: 6 },
  errorBox: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 6 },
  retryBtn: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, minHeight: 44, maxHeight: 130, borderWidth: 1, borderRadius: 22, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 16 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
