import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CREATOR_INTERVIEW_MAX_MESSAGES, type CreatorMode } from '@nexora/shared';
import { useContent } from '@/contexts/ContentContext';
import { FeatureOffScreen } from '@/components/FeatureOff';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { W } from '@/components/NexoraUI';
import { STUDIO_COPY } from '@/components/studio-copy';
import { Button, enterToSend, useDir } from '@/components/studio-ui';
import { StudioBlocked, aiGenerate, aiInterview, allowedMode, setStudioDraft } from '@/lib/studio';

type Msg = { role: 'user' | 'assistant'; content: string };

/** AI 작가와 대화하며 만들기: 질문에 답하다가 '이대로 만들기' → 캐릭터 시트 → 편집기 */
export default function StudioInterviewScreen() {
  const { features } = useContent();
  if (!features.studio) return <FeatureOffScreen testID="studio-interview-off" />;
  return <Interview />;
}

function Interview() {
  const router = useRouter();
  const { creator: creatorOps } = useContent();
  const mode = allowedMode(creatorOps.modes, (useLocalSearchParams<{ mode?: string }>().mode as CreatorMode) || 'beginner');
  const colors = useColors();
  const { locale } = useLocale();
  const { ta, row, isRTL } = useDir();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const c = STUDIO_COPY[locale];

  const [messages, setMessages] = useState<Msg[]>([{ role: 'assistant', content: c.interviewHello }]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<'ask' | 'make' | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const answered = messages.filter((m) => m.role === 'user').length;
  const full = messages.length >= CREATOR_INTERVIEW_MAX_MESSAGES - 1;

  const send = async () => {
    const t = text.trim();
    if (!t || busy || full) return;
    const next: Msg[] = [...messages, { role: 'user', content: t.slice(0, 600) }];
    setMessages(next);
    setText('');
    setBusy('ask');
    setError(null);
    abort.current = new AbortController();
    try {
      const out = await aiInterview(next, locale, abort.current.signal);
      setMessages([...next, { role: 'assistant', content: out.reply }]);
      if (out.ready) setReady(true);
    } catch (e) {
      setError(c.errors[e instanceof StudioBlocked ? e.reason : 'failed']);
    } finally {
      setBusy(null);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    }
  };

  const make = async () => {
    if (busy || !answered) return;
    setBusy('make');
    setError(null);
    abort.current = new AbortController();
    try {
      const idea = messages.filter((m) => m.role === 'user').map((m) => m.content).join(' / ').slice(0, 400);
      const data = await aiGenerate({ idea, locale, interview: messages.slice(-CREATOR_INTERVIEW_MAX_MESSAGES) }, abort.current.signal);
      setStudioDraft({ ...data, mode });
      router.replace(`/studio-edit?draft=1&mode=${mode}`);
    } catch (e) {
      setError(c.errors[e instanceof StudioBlocked ? e.reason : 'failed']);
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      <View style={[row, styles.header]}>
        <Pressable accessibilityRole="button" accessibilityLabel={c.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/studio-create'))} hitSlop={8} style={styles.iconBtn}>
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={26} color={colors.foreground} />
        </Pressable>
        <Text style={{ flex: 1, color: colors.foreground, fontSize: 17, fontWeight: W.bold, textAlign: 'center' }}>{c.interviewTitle}</Text>
        <Pressable testID="studio-interview-restart" accessibilityRole="button" accessibilityLabel={c.restart} disabled={!!busy} hitSlop={8} style={styles.iconBtn}
          onPress={() => { setMessages([{ role: 'assistant', content: c.interviewHello }]); setReady(false); setError(null); }}>
          <Ionicons name="refresh" size={20} color={colors.mutedForeground} />
        </Pressable>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={styles.list} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        {messages.map((m, i) => {
          const mine = m.role === 'user';
          return (
            <View key={i} style={[styles.bubble, mine ? { alignSelf: isRTL ? 'flex-start' : 'flex-end', backgroundColor: colors.primary } : { alignSelf: isRTL ? 'flex-end' : 'flex-start', backgroundColor: colors.card, borderColor: colors.glassLine, borderWidth: 1 }]}>
              <Text style={{ color: mine ? colors.primaryForeground : colors.foreground, fontSize: 14.5, lineHeight: 21, textAlign: ta }}>{m.content}</Text>
            </View>
          );
        })}
        {busy === 'ask' ? <Text style={{ color: colors.mutedForeground, fontSize: 13, textAlign: ta }}>…</Text> : null}
        {busy === 'make' ? (
          <View style={{ marginTop: 6 }}>
            <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: W.bold, textAlign: ta }}>{c.making}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 12.5, marginTop: 3, textAlign: ta }}>{c.makingSub}</Text>
          </View>
        ) : null}
        {error ? <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 13, textAlign: ta }}>{error}</Text> : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 10, borderColor: colors.glassLine, backgroundColor: colors.background }]}>
        {answered > 0 ? (
          <Button testID="studio-interview-make" kind={ready ? 'primary' : 'ghost'} icon="sparkles" label={busy === 'make' ? c.making : c.makeNow} busy={busy === 'make'} disabled={!!busy && busy !== 'make'} onPress={() => void make()} style={{ marginBottom: 8 }} />
        ) : null}
        <View style={[row, { gap: 8, alignItems: 'flex-end' }]}>
          <TextInput testID="studio-interview-input" value={text} onChangeText={setText} placeholder={c.interviewPh} placeholderTextColor={colors.mutedForeground}
            editable={!busy && !full} multiline maxLength={600} {...enterToSend(() => void send())} selectionColor={colors.primary}
            style={[styles.input, { color: colors.foreground, backgroundColor: colors.glass, borderColor: colors.glassLine, textAlign: ta }]} />
          <Pressable testID="studio-interview-send" accessibilityRole="button" accessibilityLabel={c.send} disabled={!text.trim() || !!busy || full} onPress={() => void send()}
            style={[styles.send, { backgroundColor: colors.primary, opacity: !text.trim() || busy || full ? 0.4 : 1 }]}>
            <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={20} color={colors.primaryForeground} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 8, height: 48, alignItems: 'center', width: '100%', maxWidth: 560, alignSelf: 'center' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, gap: 10, width: '100%', maxWidth: 560, alignSelf: 'center' },
  bubble: { maxWidth: '85%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  footer: { borderTopWidth: 1, paddingHorizontal: 12, paddingTop: 10, width: '100%', maxWidth: 560, alignSelf: 'center' },
  input: { flex: 1, borderWidth: 1, borderRadius: 20, minHeight: 42, maxHeight: 120, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, fontSize: 14.5 },
  send: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
