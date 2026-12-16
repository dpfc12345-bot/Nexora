import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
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
type Msg = { role: 'user' | 'assistant'; content: string; image?: string; apiContent?: string; checking?: boolean; character?: boolean };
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
  const wc = STUDIO_COPY_X[locale].welcome;

  const [messages, setMessages] = useState<Msg[]>([{ role: 'assistant', content: c.interviewHello }]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<'ask' | 'make' | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** 대표 이미지로 고른 그림 (서버가 다시 검사하고 저장한 주소) */
  const [kept, setKept] = useState<{ image: string; url: string } | null>(null);
  const [keeping, setKeeping] = useState(false);
  const keepPhoto = async (image: string) => {
    if (keeping || busy) return;
    setKeeping(true); setError(null);
    try {
      const out = await aiReadImage(image, locale, undefined, true);
      if (out.imageUrl) setKept({ image, url: out.imageUrl }); else setError(ph.failed);
    } catch (e) {
      const reason = e instanceof StudioBlocked ? e.reason : 'failed';
      setError(reason === 'minor' ? ph.minor : reason === 'real_person' ? ph.realPerson : reason === 'limit' || reason === 'off' ? c.errors[reason] : ph.failed);
    } finally { setKeeping(false); }
  };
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
      const next: Msg[] = [...before, { role: 'user', content: out.summary, image: data, apiContent, character: out.kind === 'character' }];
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
      setStudioDraft({ ...data, ...(kept ? { imageUrl: kept.url } : {}), mode });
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
          onPress={() => { setMessages([{ role: 'assistant', content: c.interviewHello }]); setReady(false); setError(null); setKept(null); }}>
          <Ionicons name="refresh" size={20} color={colors.mutedForeground} />
        </Pressable>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={styles.list} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        {answered === 0 ? (
          <LinearGradient testID="studio-interview-welcome" colors={['rgba(124,58,237,0.35)', 'rgba(192,38,211,0.18)', 'rgba(242,84,127,0.06)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.welcome, { borderColor: colors.glassLine }]}>
            <Ionicons name="chatbubbles" size={120} color="#c084fc" style={styles.welcomeArt} />
            <View style={[row, { alignItems: 'center', gap: 10 }]}>
              <WriterAvatar size={40} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.accent, fontSize: 12, fontWeight: W.bold }}>{wc.name}</Text>
                <Text style={{ color: colors.foreground, fontSize: 17, fontWeight: W.bold, textAlign: ta }}>{wc.title}</Text>
              </View>
            </View>
            <Text style={{ color: colors.secondaryForeground, fontSize: 13, lineHeight: 19, marginTop: 8, textAlign: ta }}>{wc.sub}</Text>
            <View style={[row, { alignItems: 'center', gap: 6, marginTop: 12, flexWrap: 'wrap' }]}>
              {wc.steps.map((s, i) => (
                <React.Fragment key={s}>
                  {i > 0 ? <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={12} color={colors.mutedForeground} /> : null}
                  <View style={[row, styles.step, { backgroundColor: 'rgba(255,255,255,0.08)' }]}>
                    <Text style={styles.stepNum}>{i + 1}</Text>
                    <Text style={{ color: colors.foreground, fontSize: 12, fontWeight: W.semibold }}>{s}</Text>
                  </View>
                </React.Fragment>
              ))}
            </View>
          </LinearGradient>
        ) : null}
        {messages.map((m, i) => {
          const mine = m.role === 'user';
          if (!mine) return (
            <View key={i} style={[row, { gap: 8, alignItems: 'flex-start' }]}>
              <WriterAvatar size={30} />
              <View style={[styles.bubble, { flexShrink: 1, backgroundColor: colors.card, borderColor: colors.glassLine, borderWidth: 1 }]}>
                <Text style={{ color: colors.foreground, fontSize: 14.5, lineHeight: 21, textAlign: ta }}>{m.content}</Text>
              </View>
            </View>
          );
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
              {m.image && m.character && !m.checking ? (
                <Pressable testID="studio-interview-photo-keep" accessibilityRole="button" accessibilityState={{ selected: kept?.image === m.image }} disabled={keeping || kept?.image === m.image}
                  onPress={() => void keepPhoto(m.image!)} style={[row, styles.keepBtn, { backgroundColor: kept?.image === m.image ? 'rgba(255,255,255,0.95)' : 'rgba(0,0,0,0.22)' }]}>
                  <Ionicons name={kept?.image === m.image ? 'checkmark-circle' : 'person-circle-outline'} size={15} color={kept?.image === m.image ? '#7c3aed' : '#fff'} />
                  <Text style={{ color: kept?.image === m.image ? '#7c3aed' : '#fff', fontSize: 12.5, fontWeight: W.bold }}>{keeping ? ph.keeping : kept?.image === m.image ? ph.kept : ph.keep}</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}
        {answered === 0 && !busy ? (
          <View testID="studio-interview-examples" style={{ marginTop: 4 }}>
            <View style={[row, { alignItems: 'center', gap: 6 }]}>
              <Ionicons name="bulb" size={15} color="#fbbf24" />
              <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: W.bold }}>{wc.examplesTitle}</Text>
            </View>
            <Text style={{ color: colors.mutedForeground, fontSize: 11.5, marginTop: 2, marginBottom: 8, textAlign: ta }}>{wc.examplesHint}</Text>
            <View style={styles.exGrid}>
              {wc.examples.map((ex, i) => (
                <Pressable key={ex.title} testID={`studio-interview-example-${i}`} accessibilityRole="button" accessibilityLabel={`${ex.title}: ${ex.text}`} onPress={() => setText(ex.text)}
                  style={({ pressed }) => [styles.exCard, { borderColor: text === ex.text ? colors.primary : colors.glassLine, backgroundColor: pressed || text === ex.text ? colors.primarySoft : colors.card }]}>
                  <GenreArt i={i} />
                  <View style={[row, { alignItems: 'center', gap: 8 }]}>
                    <View style={[styles.exIcon, { backgroundColor: `${GENRE_ART[i % GENRE_ART.length].tint}26` }]}>
                      <Ionicons name={GENRE_ART[i % GENRE_ART.length].icon} size={16} color={GENRE_ART[i % GENRE_ART.length].tint} />
                    </View>
                    <Text style={{ flex: 1, color: colors.foreground, fontSize: 14, fontWeight: W.bold, textAlign: ta }}>{ex.title}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
            <Pressable testID="studio-interview-photo-tip" accessibilityRole="button" onPress={() => void addPhoto()}
              style={[row, styles.photoTip, { borderColor: colors.glassLine, backgroundColor: colors.glass }]}>
              <View style={[styles.photoTipIcon, { backgroundColor: colors.primarySoft }]}><Ionicons name="image" size={16} color={colors.accent} /></View>
              <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 12.5, lineHeight: 18, textAlign: ta }}>{wc.photoTip}</Text>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.mutedForeground} />
            </Pressable>
          </View>
        ) : null}
        {busy === 'ask' ? (
          <View style={[row, { gap: 8, alignItems: 'center' }]}>
            <WriterAvatar size={30} />
            <View style={[row, styles.typing, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
              {[0, 1, 2].map((d) => <View key={d} style={[styles.typingDot, { backgroundColor: colors.mutedForeground, opacity: 0.5 + d * 0.2 }]} />)}
            </View>
          </View>
        ) : null}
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
          <TextInput testID="studio-interview-input" value={text} onChangeText={setText} placeholder={answered ? c.interviewPhNext : c.interviewPh} placeholderTextColor={colors.mutedForeground}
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

/** AI 작가 아이콘 (보라→분홍 그라데이션 원) */
function WriterAvatar({ size }: { size: number }) {
  return (
    <LinearGradient colors={['#7c3aed', '#f2547f']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="sparkles" size={size * 0.5} color="#fff" />
    </LinearGradient>
  );
}

type IconName = keyof typeof Ionicons.glyphMap;
/** 장르 카드 뒤에 연하게 깔리는 그림 (예시 순서: 오피스, 판타지, 힐링, 미스터리, SF, 연예계) */
const GENRE_ART: { tint: string; icon: IconName; art: { name: IconName; size: number; right: number; bottom: number; rotate: string }[] }[] = [
  { tint: '#60a5fa', icon: 'briefcase', art: [{ name: 'business', size: 64, right: -8, bottom: -14, rotate: '-8deg' }, { name: 'cafe', size: 26, right: 52, bottom: 30, rotate: '10deg' }] },
  { tint: '#a78bfa', icon: 'shield', art: [{ name: 'shield-half', size: 62, right: -6, bottom: -14, rotate: '12deg' }, { name: 'sparkles', size: 24, right: 54, bottom: 32, rotate: '0deg' }] },
  { tint: '#f59e0b', icon: 'cafe', art: [{ name: 'cafe', size: 62, right: -6, bottom: -14, rotate: '-6deg' }, { name: 'rainy', size: 26, right: 52, bottom: 30, rotate: '0deg' }] },
  { tint: '#818cf8', icon: 'moon', art: [{ name: 'moon', size: 60, right: -6, bottom: -12, rotate: '-14deg' }, { name: 'key', size: 24, right: 54, bottom: 32, rotate: '30deg' }] },
  { tint: '#22d3ee', icon: 'rocket', art: [{ name: 'planet', size: 64, right: -10, bottom: -16, rotate: '0deg' }, { name: 'rocket', size: 24, right: 56, bottom: 32, rotate: '20deg' }] },
  { tint: '#f472b6', icon: 'mic', art: [{ name: 'musical-notes', size: 62, right: -8, bottom: -14, rotate: '-8deg' }, { name: 'star', size: 22, right: 56, bottom: 34, rotate: '15deg' }] },
];

function GenreArt({ i }: { i: number }) {
  const g = GENRE_ART[i % GENRE_ART.length];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={[`${g.tint}2e`, `${g.tint}00`]} start={{ x: 1, y: 1 }} end={{ x: 0.3, y: 0 }} style={StyleSheet.absoluteFill} />
      {g.art.map((a, k) => (
        <Ionicons key={k} name={a.name} size={a.size} color={g.tint} style={{ position: 'absolute', right: a.right, bottom: a.bottom, opacity: 0.16 - k * 0.04, transform: [{ rotate: a.rotate }] }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  welcome: { borderRadius: 20, borderWidth: 1, padding: 16, overflow: 'hidden' },
  welcomeArt: { position: 'absolute', right: -18, top: -20, opacity: 0.12, transform: [{ rotate: '-10deg' }] },
  step: { alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  stepNum: { color: '#fff', fontSize: 10.5, fontWeight: '800', backgroundColor: '#7c3aed', width: 16, height: 16, borderRadius: 8, textAlign: 'center', lineHeight: 16, overflow: 'hidden' },
  exGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  exCard: { flexGrow: 1, flexBasis: '46%', borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, minHeight: 64, justifyContent: 'center', overflow: 'hidden' },
  exIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  photoTip: { alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, padding: 10, marginTop: 10 },
  photoTipIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  typing: { gap: 4, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 11 },
  typingDot: { width: 6, height: 6, borderRadius: 3 },
  header: { paddingHorizontal: 8, height: 48, alignItems: 'center', width: '100%', maxWidth: 560, alignSelf: 'center' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, gap: 10, width: '100%', maxWidth: 560, alignSelf: 'center' },
  bubble: { maxWidth: '85%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  footer: { borderTopWidth: 1, paddingHorizontal: 12, paddingTop: 10, width: '100%', maxWidth: 560, alignSelf: 'center' },
  input: { flex: 1, borderWidth: 1, borderRadius: 20, minHeight: 42, maxHeight: 120, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, fontSize: 14.5 },
  keepBtn: { alignSelf: 'flex-start', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, marginTop: 8 },
  photoBtn: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  photoWrap: { marginBottom: 6, borderRadius: 12, overflow: 'hidden' },
  photo: { width: 180, height: 180, borderRadius: 12 },
  photoBadge: { position: 'absolute', left: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  send: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
