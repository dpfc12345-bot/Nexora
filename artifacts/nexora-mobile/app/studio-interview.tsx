import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { CREATOR_IMAGE_MAX_CHARS, CREATOR_INTERVIEW_MAX_MESSAGES, type CreatorMode } from '@nexora/shared';
import { STUDIO_COPY_X } from '@/components/studio-copy-x';
import { useContent } from '@/contexts/ContentContext';
import { FeatureOffScreen } from '@/components/FeatureOff';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { W } from '@/components/NexoraUI';
import { STUDIO_COPY } from '@/components/studio-copy';
import { Button, enterToSend, useDir } from '@/components/studio-ui';
import { StudioBlocked, aiGenerate, aiInterview, aiReadImage, allowedMode, setStudioDraft } from '@/lib/studio';

/**
 * image: 화면에만 보여 주는 사진 (기기 안에만 있고 서버에 저장하지 않음)
 * apiContent: AI 작가에게 보내는 글 (사진이면 사내 LLM 이 읽은 요약·외모)
 */
type Msg = { role: 'user' | 'assistant'; content: string; image?: string; apiContent?: string; checking?: boolean };
const toApi = (list: Msg[]) => list.filter((m) => !m.checking).map((m) => ({ role: m.role, content: (m.apiContent ?? m.content).slice(0, 600) }));

/** 웹: 고른 사진을 긴 변 768px JPEG 로 줄여 data URL 로 (보내는 크기를 줄인다) */
async function shrinkOnWeb(file: File): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => { const i = new window.Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
    const scale = Math.min(1, 768 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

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
  const ph = STUDIO_COPY_X[locale].photo;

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

  /** AI 작가에게 지금까지 대화를 보내고 다음 질문을 받는다 */
  const ask = async (next: Msg[]) => {
    setBusy('ask');
    setError(null);
    abort.current = new AbortController();
    try {
      const out = await aiInterview(toApi(next), locale, abort.current.signal);
      setMessages([...next, { role: 'assistant', content: out.reply }]);
      if (out.ready) setReady(true);
    } catch (e) {
      setError(c.errors[e instanceof StudioBlocked ? e.reason : 'failed']);
    } finally {
      setBusy(null);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    }
  };

  const send = async () => {
    const t = text.trim();
    if (!t || busy || full) return;
    const next: Msg[] = [...messages, { role: 'user', content: t.slice(0, 600) }];
    setMessages(next);
    setText('');
    await ask(next);
  };

  /**
   * 사진 넣기: 사내 LLM 이 먼저 검사(실제 사람·실사풍·미성년이면 막음)하고, 통과하면 요약·외모 글로 AI 작가에게 넘긴다.
   * 막힌 사진은 화면에서도 바로 지운다.
   */
  const addPhoto = async () => {
    if (busy || full) return;
    let data: string | null = null;
    if (Platform.OS === 'web') {
      const file = await new Promise<File | null>((resolve) => {
        const input = document.createElement('input');
        input.type = 'file'; input.accept = 'image/png,image/jpeg,image/webp';
        input.onchange = () => resolve(input.files?.[0] ?? null);
        input.click();
      });
      if (!file) return;
      data = await shrinkOnWeb(file);
    } else {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.5 });
      const a = picked.canceled ? null : picked.assets[0];
      if (!a?.base64) return;
      data = `data:${a.mimeType === 'image/png' ? 'image/png' : a.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg'};base64,${a.base64}`;
    }
    if (!data || data.length > CREATOR_IMAGE_MAX_CHARS) { setError(ph.tooBig); return; }
    const before = messages;
    setMessages([...before, { role: 'user', content: ph.checking, image: data, checking: true }]);
    setBusy('ask');
    setError(null);
    abort.current = new AbortController();
    try {
      const out = await aiReadImage(data, locale, abort.current.signal);
      const apiContent = `[${ph.note}] ${out.summary}${out.look ? ` (look: ${out.look})` : ''}${out.mood ? ` (mood: ${out.mood})` : ''}`.slice(0, 600);
      const next: Msg[] = [...before, { role: 'user', content: out.summary, image: data, apiContent }];
      setMessages(next);
      await ask(next);
    } catch (e) {
      setMessages(before);
      const reason = e instanceof StudioBlocked ? e.reason : 'failed';
      setError(reason === 'minor' ? ph.minor : reason === 'real_person' ? ph.realPerson : reason === 'limit' || reason === 'off' || reason === 'network' ? c.errors[reason] : ph.failed);
      setBusy(null);
    }
  };

  const make = async () => {
    if (busy || !answered) return;
    setBusy('make');
    setError(null);
    abort.current = new AbortController();
    try {
      const api = toApi(messages);
      const idea = api.filter((m) => m.role === 'user').map((m) => m.content).join(' / ').slice(0, 400);
      const data = await aiGenerate({ idea, locale, interview: api.slice(-CREATOR_INTERVIEW_MAX_MESSAGES) }, abort.current.signal);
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
              {m.image ? (
                <View style={styles.photoWrap}>
                  <Image testID="studio-interview-photo" source={{ uri: m.image }} contentFit="cover" style={[styles.photo, m.checking ? { opacity: 0.5 } : null]} />
                  {m.checking ? <View style={styles.photoBadge}><Ionicons name="shield-checkmark" size={13} color="#fff" /><Text style={{ color: '#fff', fontSize: 11.5, fontWeight: W.semibold }}>{ph.checking}</Text></View> : null}
                </View>
              ) : null}
              {m.image && m.checking ? null : (
                <Text style={{ color: mine ? colors.primaryForeground : colors.foreground, fontSize: 14.5, lineHeight: 21, textAlign: ta }}>{m.image ? `📷 ${m.content}` : m.content}</Text>
              )}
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
          <Pressable testID="studio-interview-photo-add" accessibilityRole="button" accessibilityLabel={ph.add} disabled={!!busy || full} onPress={() => void addPhoto()}
            style={[styles.photoBtn, { borderColor: colors.glassLine, backgroundColor: colors.glass, opacity: busy || full ? 0.4 : 1 }]}>
            <Ionicons name="image-outline" size={20} color={colors.accent} />
          </Pressable>
          <TextInput testID="studio-interview-input" value={text} onChangeText={setText} placeholder={c.interviewPh} placeholderTextColor={colors.mutedForeground}
            editable={!busy && !full} multiline maxLength={600} {...enterToSend(() => void send())} selectionColor={colors.primary}
            style={[styles.input, { color: colors.foreground, backgroundColor: colors.glass, borderColor: colors.glassLine, textAlign: ta }]} />
          <Pressable testID="studio-interview-send" accessibilityRole="button" accessibilityLabel={c.send} disabled={!text.trim() || !!busy || full} onPress={() => void send()}
            style={[styles.send, { backgroundColor: colors.primary, opacity: !text.trim() || busy || full ? 0.4 : 1 }]}>
            <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={20} color={colors.primaryForeground} />
          </Pressable>
        </View>
        <View style={[row, { gap: 5, alignItems: 'flex-start', marginTop: 7 }]}>
          <Ionicons name="shield-checkmark-outline" size={12} color={colors.mutedForeground} style={{ marginTop: 2 }} />
          <Text testID="studio-interview-photo-rule" style={{ flex: 1, color: colors.mutedForeground, fontSize: 11, lineHeight: 15, textAlign: ta }}>{ph.rule}</Text>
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
  photoBtn: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  photoWrap: { marginBottom: 6, borderRadius: 12, overflow: 'hidden' },
  photo: { width: 180, height: 180, borderRadius: 12 },
  photoBadge: { position: 'absolute', left: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  send: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
