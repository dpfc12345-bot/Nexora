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
import { Avatar, Chip, StatePanel, W } from '@/components/NexoraUI';

export default function ChatScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const { status, retrySession, error: authError } = useAuth();
  const chat = useChat();
  const thread = id ? chat.getThread(id) : undefined;
  const profile = useCharacterQuery(status === 'signed-in' && id ? id : undefined);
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
    ask: 'اقتراحات للبدء', about: (i: string) => `ما الذي يجذبك إلى ${i}؟`, tell: 'عرّفني بنفسك أكثر', limit: `حتى ${QA_CHAT_LIMITS.maxContentLength} حرف`,
  } : {
    back: 'Back', profile: 'Profile', placeholder: 'Message…', send: 'Send message', stop: 'Stop reply', retry: 'Resend',
    thinking: 'Writing a reply…', cancelled: 'You stopped this reply. Resend it or write something new.',
    status: 'AI · Mock preview · Session only', info: 'Preview limits',
    limits: ['Preview chat: replies are generic mock responses, not based on this character.', 'Only your recent messages are sent as context.', 'No long-term memory and no server-saved history.', 'This chat resets when the app restarts or you sign out.'],
    error: 'Chat could not open', unavailable: 'This character is not available right now.', signin: 'Sign in to start a conversation.', tryAgain: 'Try again', home: 'Back to Discover',
    ask: 'Ways to start', about: (i: string) => `What draws you to ${i.toLocaleLowerCase()}?`, tell: 'Tell me a bit more about yourself', limit: `Up to ${QA_CHAT_LIMITS.maxContentLength} characters`,
  };

  const character = profile.data;
  const { ensureThread } = chat;
  useEffect(() => { if (character && !thread) ensureThread(character); }, [character, thread, ensureThread]);
  const pending = thread?.status === 'pending';
  const reversed = useMemo(() => (thread ? [...thread.turns].reverse() : []), [thread]);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const shell = (node: React.ReactNode) => (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="dark" />
      <View style={[styles.header, { borderColor: colors.border }, row]}>
        <Pressable testID="chat-back" accessibilityRole="button" accessibilityLabel={copy.back} onPress={goBack} style={styles.iconBtn}>
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.foreground} />
        </Pressable>
      </View>
      <View style={{ flex: 1, justifyContent: 'center' }}>{node}</View>
    </View>
  );
  if (status === 'loading') return shell(<ActivityIndicator color={colors.primary} />);
  if (status === 'error') return shell(<StatePanel title={copy.error} body={authError || copy.unavailable} action={copy.tryAgain} onAction={() => void retrySession()} />);
  if (status === 'signed-out') return shell(<StatePanel title={copy.error} body={copy.signin} action={copy.home} onAction={() => router.replace('/')} />);
  if (!id) return shell(<StatePanel title={copy.error} body={copy.unavailable} action={copy.home} onAction={() => router.replace('/')} />);

  const snapshot = character ?? thread?.character;
  if (!snapshot) {
    if (profile.isPending) return shell(<ActivityIndicator color={colors.primary} />);
    return shell(<StatePanel title={copy.error} body={(profile.error as Error)?.message || copy.unavailable} action={copy.tryAgain} onAction={() => void profile.refetch()} testID="chat-retry-load" />);
  }

  const turns = thread?.turns ?? [];
  const canSend = !!thread && !pending && draft.trim().length > 0;
  const lastIsUser = turns[turns.length - 1]?.role === 'user';
  const prompts = character ? [...character.interests.slice(0, 2).map(copy.about), copy.tell] : [copy.tell];
  function submit(text = draft) {
    if (!id || !thread || pending || !text.trim()) return;
    chat.send(id, text);
    setDraft('');
  }

  // Inverted list: footer renders at the visual top, header just above the composer.
  const intro = (
    <View style={styles.intro}>
      <View style={[row, { gap: 12, alignItems: 'center' }]}>
        <Avatar portrait={snapshot.portrait} name={snapshot.name} size={48} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 15, textAlign: ta }}>{snapshot.name}, {snapshot.age}</Text>
          <Text numberOfLines={1} style={{ color: colors.mutedForeground, fontSize: 13, textAlign: ta }}>{snapshot.occupation}</Text>
        </View>
      </View>
      {character ? <>
        <Text numberOfLines={3} style={{ color: colors.secondaryForeground, fontSize: 14, lineHeight: 20, marginTop: 10, textAlign: ta }}>{character.bio}</Text>
        <View style={[row, styles.tags]}>{character.interests.slice(0, 4).map((i) => <Chip key={i} label={i} />)}</View>
      </> : null}
      {turns.length === 0 && (
        <View style={{ marginTop: 14, gap: 7 }}>
          <Text style={{ color: colors.mutedForeground, fontSize: 12, fontWeight: W.semibold, textAlign: ta }}>{copy.ask}</Text>
          {prompts.map((p, i) => (
            <Pressable key={p} testID={`chat-prompt-${i}`} accessibilityRole="button" accessibilityLabel={p} disabled={!thread} onPress={() => submit(p)} style={({ pressed }) => [styles.prompt, { borderColor: colors.border, backgroundColor: pressed ? colors.secondary : colors.card }, row]}>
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
      <StatusBar style="dark" />
      <View style={[styles.headerWrap, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.header, row]}>
          <Pressable testID="chat-back" accessibilityRole="button" accessibilityLabel={copy.back} onPress={goBack} style={styles.iconBtn}>
            <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.foreground} />
          </Pressable>
          <Pressable testID="chat-open-profile" accessibilityRole="button" accessibilityLabel={`${copy.profile}, ${snapshot.name}`} onPress={() => router.push(`/profile/${snapshot.id}`)} style={[styles.headerId, row]}>
            <Avatar portrait={snapshot.portrait} name={snapshot.name} size={36} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 16, textAlign: ta }}>{snapshot.name}</Text>
              <Text testID="chat-status-line" numberOfLines={1} style={{ color: colors.mutedForeground, fontSize: 11, textAlign: ta }}>{copy.status}</Text>
            </View>
          </Pressable>
          <Pressable testID="chat-info" accessibilityRole="button" accessibilityLabel={copy.info} accessibilityState={{ expanded: infoOpen }} onPress={() => setInfoOpen((v) => !v)} style={styles.iconBtn}>
            <Ionicons name={infoOpen ? 'information-circle' : 'information-circle-outline'} size={23} color={colors.primary} />
          </Pressable>
        </View>
        {infoOpen && (
          <View testID="chat-info-panel" style={[styles.infoPanel, { backgroundColor: colors.secondary }]}>
            {copy.limits.map((l) => (
              <View key={l} style={[row, { gap: 8 }]}>
                <View style={[styles.dot, { backgroundColor: colors.primary }]} />
                <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 13, lineHeight: 19, textAlign: ta }}>{l}</Text>
              </View>
            ))}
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
            {(thread?.status === 'error' || thread?.status === 'cancelled') && lastIsUser && (
              <View accessibilityRole="alert" style={[styles.errorBox, { borderColor: thread.status === 'error' ? colors.destructive : colors.border }, row]}>
                <Text style={{ flex: 1, color: thread.status === 'error' ? colors.destructive : colors.mutedForeground, fontSize: 13, lineHeight: 19, textAlign: ta }}>{thread.status === 'error' ? thread.error : copy.cancelled}</Text>
                <Pressable testID="chat-retry" accessibilityRole="button" accessibilityLabel={copy.retry} onPress={() => chat.retry(id)} style={[styles.retryBtn, { borderColor: colors.border }, row]}>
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
              <View style={[styles.bubbleRow, { justifyContent: alignEnd ? 'flex-end' : 'flex-start' }]}>
                <View style={[styles.bubble, mine ? { backgroundColor: colors.primary } : { backgroundColor: colors.card, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth }, alignEnd ? styles.tailEnd : styles.tailStart]}>
                  <Text selectable style={[styles.bubbleText, { color: mine ? colors.primaryForeground : colors.foreground, writingDirection: 'auto' }]}>{turn.content}</Text>
                </View>
              </View>
            );
          }}
        />

        <View style={[styles.composer, { borderColor: colors.border, backgroundColor: colors.card, paddingBottom: bottomInset + 8 }, row]}>
          <TextInput
            testID="chat-input" accessibilityLabel={copy.placeholder} accessibilityHint={copy.limit}
            value={draft} onChangeText={setDraft} placeholder={copy.placeholder} placeholderTextColor={colors.mutedForeground}
            multiline maxLength={QA_CHAT_LIMITS.maxContentLength} editable={!!thread}
            style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.foreground, textAlign: ta }]}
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
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  headerWrap: { borderBottomWidth: StyleSheet.hairlineWidth },
  header: { minHeight: 56, paddingHorizontal: 4, alignItems: 'center', gap: 2 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerId: { flex: 1, alignItems: 'center', gap: 10, minWidth: 0 },
  infoPanel: { marginHorizontal: 12, marginBottom: 10, borderRadius: 12, padding: 12, gap: 6 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
  // Inverted: flex-end places content at the visual top, so no blank gap above a short thread.
  thread: { paddingHorizontal: 14, paddingVertical: 12, flexGrow: 1, justifyContent: 'flex-end' },
  intro: { paddingBottom: 14 },
  tags: { flexWrap: 'wrap', gap: 5, marginTop: 8 },
  prompt: { minHeight: 44, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, alignItems: 'center', gap: 10 },
  bubbleRow: { flexDirection: 'row' },
  bubble: { maxWidth: '84%', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18 },
  tailEnd: { borderBottomRightRadius: 6 },
  tailStart: { borderBottomLeftRadius: 6 },
  bubbleText: { fontSize: 16, lineHeight: 22 },
  thinking: { alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingTop: 8 },
  errorBox: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 8, alignItems: 'center', marginTop: 8 },
  retryBtn: { minHeight: 34, borderWidth: 1, borderRadius: 17, paddingHorizontal: 10, alignItems: 'center', gap: 5 },
  composer: { alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, minHeight: 44, maxHeight: 130, borderWidth: 1, borderRadius: 22, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 16 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
