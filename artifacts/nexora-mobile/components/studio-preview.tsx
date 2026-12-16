import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CREATOR_PREVIEW_MAX_MESSAGES, type CreatorPreviewDebug, type CreatorState, type CustomCharacter } from '@nexora/shared';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Chip, W } from '@/components/NexoraUI';
import { STUDIO_COPY } from '@/components/studio-copy';
import { STUDIO_COPY_X } from '@/components/studio-copy-x';
import { Button, useDir } from '@/components/studio-ui';
import { StudioBlocked, aiPreview } from '@/lib/studio';
import { splitChoices } from '@/contexts/ChatContext';

type Msg = { role: 'user' | 'assistant'; content: string; choices?: string[] };
/** 한 번의 미리보기에서 보낼 수 있는 내 메시지 수 (AI 작가 하루 사용량을 아끼려고) */
const MAX_USER_TURNS = 15;

/**
 * 편집기 미리보기 대화. 저장하지 않은 지금 시트로 서버(사내 LLM)와 몇 마디 주고받는다.
 * 기록·기억은 남지 않고, 상태창 변수·에피소드 종료는 서버가 계산해 돌려준다.
 */
export function PreviewChat({ open, onClose, sheet, onOpenChat }: { open: boolean; onClose: () => void; sheet: () => CustomCharacter | null; onOpenChat: () => void }) {
  const colors = useColors();
  const { locale } = useLocale();
  const { ta, row } = useDir();
  const insets = useSafeAreaInsets();
  const c = STUDIO_COPY[locale];
  const x = STUDIO_COPY_X[locale].preview;
  const md = STUDIO_COPY_X[locale].model;
  const [data, setData] = useState<CustomCharacter | null>(null);
  const [storyId, setStoryId] = useState<string | undefined>();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [state, setState] = useState<CreatorState | undefined>();
  const [ended, setEnded] = useState(false);
  const [debug, setDebug] = useState<CreatorPreviewDebug | undefined>();
  const [showDebug, setShowDebug] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const opening = (d: CustomCharacter, id?: string) => {
    const s = d.scenarios?.find((y) => y.id === id) ?? d.scenarios?.[0];
    return s?.opening || d.openingLine;
  };
  const restart = (d: CustomCharacter | null, id?: string) => {
    abort.current?.abort();
    setBusy(false); setError(null); setEnded(false); setState(undefined); setInput(''); setDebug(undefined);
    const first = d ? opening(d, id) : undefined;
    setMessages(first ? [{ role: 'assistant', content: first }] : []);
  };

  // 열 때마다 지금 시트를 다시 읽는다 (편집한 내용이 바로 반영되게)
  useEffect(() => {
    if (!open) { abort.current?.abort(); return; }
    const d = sheet();
    setData(d);
    const id = d?.scenarios?.[0]?.id;
    setStoryId(id);
    restart(d, id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => () => abort.current?.abort(), []);

  const userTurns = messages.filter((m) => m.role === 'user').length;
  const full = userTurns >= MAX_USER_TURNS;

  const send = async (picked?: string) => {
    const text = (picked ?? input).trim();
    if (!data || !text || busy || full || ended) return;
    const next: Msg[] = [...messages, { role: 'user', content: text }];
    setMessages(next); setInput(''); setBusy(true); setError(null);
    abort.current = new AbortController();
    try {
      const out = await aiPreview({
        data, locale, messages: next.slice(-CREATOR_PREVIEW_MAX_MESSAGES).map(({ role, content }) => ({ role, content })),
        ...(storyId ? { scenarioId: storyId } : {}), ...(state ? { creatorState: state } : {}),
      }, abort.current.signal);
      const { body, choices } = splitChoices(out.reply);
      setMessages((p) => [...p, { role: 'assistant', content: body, ...(choices.length ? { choices } : {}) }]);
      if (out.creatorState) setState(out.creatorState);
      if (out.ended) setEnded(true);
      setDebug(out.debug);
    } catch (e) {
      if (abort.current?.signal.aborted) return;
      setMessages((p) => p.slice(0, -1));
      setInput(text);
      setError(c.errors[e instanceof StudioBlocked ? e.reason : 'failed']);
    } finally {
      setBusy(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    }
  };

  const bars = (data?.variables ?? []).filter((v) => !v.hidden).slice(0, 4);

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.backdrop]}>
        <View testID="studio-preview" style={[styles.sheet, { backgroundColor: colors.background, borderColor: colors.glassLine, paddingBottom: insets.bottom + 10 }]}>
          <View style={[row, { alignItems: 'center', gap: 8 }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.foreground, fontSize: 17, fontWeight: W.bold, textAlign: ta }}>{x.title}{data?.name ? ` · ${data.name}` : ''}</Text>
              <Text style={{ color: colors.mutedForeground, fontSize: 11.5, lineHeight: 16, marginTop: 2, textAlign: ta }}>{x.sub}</Text>
            </View>
            <Pressable testID="studio-preview-debug-toggle" accessibilityRole="switch" accessibilityState={{ checked: showDebug }} accessibilityLabel={md.debug} onPress={() => setShowDebug((v) => !v)} hitSlop={6} style={styles.icon}>
              <Ionicons name="bug-outline" size={19} color={showDebug ? colors.accent : colors.mutedForeground} />
            </Pressable>
            <Pressable testID="studio-preview-reset" accessibilityRole="button" accessibilityLabel={x.reset} onPress={() => restart(data, storyId)} hitSlop={6} style={styles.icon}>
              <Ionicons name="refresh" size={20} color={colors.foreground} />
            </Pressable>
            <Pressable testID="studio-preview-close" accessibilityRole="button" accessibilityLabel={x.close} onPress={onClose} hitSlop={6} style={styles.icon}>
              <Ionicons name="close" size={22} color={colors.foreground} />
            </Pressable>
          </View>

          {!data ? (
            <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 13, marginTop: 16, textAlign: ta }}>{x.need}</Text>
          ) : (
            <>
              {(data.scenarios?.length ?? 0) > 1 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 10 }} contentContainerStyle={{ gap: 6 }}>
                  {data.scenarios!.map((s, i) => (
                    <Chip key={s.id} testID={`studio-preview-story-${s.id}`} label={data.episodic ? `${STUDIO_COPY_X[locale].ep.episode(i + 1)} · ${s.title}` : s.title} selected={s.id === storyId}
                      onPress={() => { setStoryId(s.id); restart(data, s.id); }} />
                  ))}
                </ScrollView>
              ) : null}
              {bars.length ? (
                <View testID="studio-preview-status" style={[row, { gap: 10, marginTop: 10 }]}>
                  {bars.map((v) => {
                    const value = state?.vars[v.key] ?? v.initial;
                    const ratio = v.max > v.min ? Math.min(1, Math.max(0, (value - v.min) / (v.max - v.min))) : 0;
                    return (
                      <View key={v.key} style={{ flex: 1 }}>
                        <View style={[row, { justifyContent: 'space-between' }]}>
                          <Text numberOfLines={1} style={{ color: colors.secondaryForeground, fontSize: 11, fontWeight: W.semibold }}>{v.label}</Text>
                          <Text style={{ color: colors.accent, fontSize: 11, fontWeight: W.bold }}>{value}</Text>
                        </View>
                        <View style={[styles.track, { backgroundColor: colors.glass }]}><View style={{ width: `${Math.round(ratio * 100)}%`, height: '100%', borderRadius: 3, backgroundColor: colors.primary }} /></View>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              {showDebug ? (
                <View testID="studio-preview-debug" style={[styles.debug, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
                  <Text style={{ color: colors.accent, fontSize: 11.5, fontWeight: W.bold, textAlign: ta }}>{md.debug} · {md.debugHint}</Text>
                  {debug ? ([
                    [md.creativity, md[debug.creativity]],
                    [md.lore, debug.lore.join(', ') || md.none],
                    [md.events, debug.events.join(', ') || md.none],
                    [md.vars, Object.entries(debug.vars).map(([k, v]) => `${k}=${v}`).join(', ') || md.none],
                    [md.turns, String(debug.turns) + (debug.ended ? ` · ${md.ended}` : '')],
                  ] as const).map(([k, v]) => (
                    <Text key={k} style={{ color: colors.secondaryForeground, fontSize: 11.5, lineHeight: 16, textAlign: ta }}><Text style={{ fontWeight: W.bold }}>{k}</Text> · {v}</Text>
                  )) : <Text style={{ color: colors.mutedForeground, fontSize: 11.5, textAlign: ta }}>{md.none}</Text>}
                </View>
              ) : null}
              <ScrollView ref={scroll} style={{ flex: 1, marginTop: 10 }} contentContainerStyle={{ gap: 8, paddingVertical: 6 }}
                onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
                {messages.map((m, i) => (
                  <View key={i} style={[styles.bubble, m.role === 'user'
                    ? { alignSelf: 'flex-end', backgroundColor: colors.primary }
                    : { alignSelf: 'flex-start', backgroundColor: colors.card, borderColor: colors.glassLine, borderWidth: 1 }]}>
                    <Text testID={m.role === 'assistant' ? 'studio-preview-reply' : undefined} style={{ color: m.role === 'user' ? colors.primaryForeground : colors.foreground, fontSize: 14, lineHeight: 21 }}>{m.content}</Text>
                  </View>
                ))}
                {!busy && !ended && !full && messages[messages.length - 1]?.choices?.length ? (
                  <View testID="studio-preview-choices" style={{ gap: 6, alignItems: 'flex-end' }}>
                    {messages[messages.length - 1]!.choices!.map((ch, i) => (
                      <Pressable key={`${i}-${ch}`} testID={`studio-preview-choice-${i}`} accessibilityRole="button" onPress={() => void send(ch)}
                        style={[styles.choice, { borderColor: colors.primaryLine, backgroundColor: colors.card }]}>
                        <Text style={{ color: colors.foreground, fontSize: 13.5 }}><Text style={{ color: colors.accent, fontWeight: W.bold }}>▷ </Text>{ch}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {busy ? <ActivityIndicator color={colors.primary} style={{ alignSelf: 'flex-start', marginStart: 8 }} /> : null}
                {ended ? <Text testID="studio-preview-ended" style={{ color: colors.accent, fontSize: 13, fontWeight: W.bold, textAlign: 'center', marginTop: 6 }}>{x.ended}</Text> : null}
                {full ? <Text style={{ color: colors.mutedForeground, fontSize: 12.5, textAlign: 'center', marginTop: 6 }}>{x.full}</Text> : null}
              </ScrollView>

              {error ? <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 12.5, marginBottom: 6, textAlign: ta }}>{error}</Text> : null}
              <View style={[row, { gap: 8, alignItems: 'center' }]}>
                <TextInput testID="studio-preview-input" value={input} onChangeText={setInput} placeholder={x.ph} placeholderTextColor={colors.mutedForeground}
                  maxLength={500} editable={!busy && !full && !ended} onSubmitEditing={() => void send()} returnKeyType="send" selectionColor={colors.primary}
                  style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.glassLine, textAlign: ta }]} />
                <Pressable testID="studio-preview-send" accessibilityRole="button" accessibilityLabel={x.send} disabled={!input.trim() || busy || full || ended} onPress={() => void send()}
                  style={[styles.send, { backgroundColor: colors.primary, opacity: !input.trim() || busy || full || ended ? 0.4 : 1 }]}>
                  <Ionicons name="arrow-up" size={20} color={colors.primaryForeground} />
                </Pressable>
              </View>
              <Button kind="ghost" icon="chatbubble-ellipses-outline" label={x.openChat} testID="studio-preview-open-chat" onPress={onOpenChat} style={{ marginTop: 8, height: 40 }} />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  debug: { marginTop: 10, borderWidth: 1, borderRadius: 12, padding: 10, gap: 2 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: { height: '88%', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, padding: 16, width: '100%', maxWidth: 560, alignSelf: 'center' },
  icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, marginTop: 4, overflow: 'hidden' },
  choice: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, maxWidth: '90%' },
  bubble: { maxWidth: '86%', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9 },
  input: { flex: 1, borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, height: 44, fontSize: 14.5 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
