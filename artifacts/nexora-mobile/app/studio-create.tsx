import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CREATOR_IDEA_MAX, type CreatorMode } from '@nexora/shared';
import { useContent } from '@/contexts/ContentContext';
import { FeatureOffScreen } from '@/components/FeatureOff';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Chip, W } from '@/components/NexoraUI';
import { STUDIO_COPY } from '@/components/studio-copy';
import { Button, Choice, OptionCard, useDir } from '@/components/studio-ui';
import { StudioBlocked, aiGenerate, allowedMode, importCard, setStudioDraft } from '@/lib/studio';

/**
 * Creator Studio 시작: 한 문장 → AI가 캐릭터 시트 전체를 만든다 (Beginner).
 * 다른 방법: AI 작가와 대화하며 만들기 · 직접 만들기(Advanced) · 캐릭터 카드 가져오기.
 * 예전 주소(?id=…)는 편집기로 보낸다.
 */
export default function StudioCreateScreen() {
  const { features } = useContent();
  if (!features.studio) return <FeatureOffScreen testID="studio-create-off" />;
  return <StudioStart />;
}

function StudioStart() {
  const params = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const colors = useColors();
  const { locale } = useLocale();
  const { ta, row, isRTL } = useDir();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const c = STUDIO_COPY[locale];
  const { creator: creatorOps } = useContent();

  const [wantMode, setMode] = useState<CreatorMode>('beginner');
  const mode = allowedMode(creatorOps.modes, wantMode);
  const modeTabs = (['beginner', 'advanced', 'professional'] as const).filter((k) => creatorOps.modes[k]).map((k) => ({ key: k, label: c.modes[k], sub: c.modeSub[k] }));
  const [idea, setIdea] = useState('');
  const [gender, setGender] = useState<'FEMALE' | 'MALE' | 'any'>('any');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [cardText, setCardText] = useState('');
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (params.id) router.replace(`/studio-edit?id=${encodeURIComponent(params.id)}`);
  }, [params.id, router]);
  useEffect(() => () => abort.current?.abort(), []);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/studio'));

  const make = async () => {
    if (idea.trim().length < 2 || busy) return;
    setBusy(true);
    setError(null);
    abort.current = new AbortController();
    try {
      const data = await aiGenerate({ idea: idea.trim(), locale, ...(gender !== 'any' ? { gender } : {}) }, abort.current.signal);
      setStudioDraft({ ...data, mode });
      router.push(`/studio-edit?draft=1&mode=${mode}`);
    } catch (e) {
      setError(c.errors[e instanceof StudioBlocked ? e.reason : 'failed']);
    } finally {
      setBusy(false);
    }
  };

  const runImport = () => {
    const draft = importCard(cardText);
    if (!draft) { setError(c.importBad); return; }
    setError(null);
    setStudioDraft({ ...draft, mode });
    router.push(`/studio-edit?draft=1&mode=${mode}`);
  };

  const pickFile = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file || file.size > 200_000) { setError(c.importBad); return; }
      void file.text().then((t) => setCardText(t));
    };
    input.click();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      <View style={[row, styles.header]}>
        <Pressable testID="studio-create-back" accessibilityRole="button" accessibilityLabel={c.back} onPress={goBack} hitSlop={8} style={styles.iconBtn}>
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={26} color={colors.foreground} />
        </Pressable>
        <Text style={{ flex: 1, color: colors.foreground, fontSize: 17, fontWeight: W.bold, textAlign: 'center' }}>{c.title}</Text>
        <View style={styles.iconBtn} />
      </View>
      <KeyboardAwareScrollViewCompat bottomOffset={24} contentContainerStyle={[styles.wrap, { paddingBottom: insets.bottom + 40 }]}>
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: 22, fontWeight: W.bold, lineHeight: 30, textAlign: ta }}>{c.startTitle}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: 13, lineHeight: 19, marginTop: 6, textAlign: ta }}>{c.startSub}</Text>

        {modeTabs.length > 1 ? (
          <View testID="studio-create-mode" style={{ marginTop: 18 }}>
            <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: W.bold, marginBottom: 8, textAlign: ta }}>{c.modePick}</Text>
            <View style={{ gap: 8 }}>
              {modeTabs.map((t, i) => {
                const on = t.key === mode;
                const icon = t.key === 'beginner' ? 'sparkles' : t.key === 'advanced' ? 'options' : 'git-network';
                return (
                  <Pressable key={t.key} testID={`studio-mode-${t.key}`} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setMode(t.key)}
                    style={({ pressed }) => [styles.modeCard, { borderColor: on ? colors.primary : colors.glassLine, backgroundColor: on ? colors.primarySoft : colors.card, transform: [{ scale: pressed ? 0.99 : 1 }] }]}>
                    <View style={[row, { alignItems: 'center', gap: 12 }]}>
                      <View style={[styles.modeIcon, { backgroundColor: on ? colors.primary : colors.glass }]}>
                        <Ionicons name={icon} size={20} color={on ? colors.primaryForeground : colors.accent} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: W.bold, textAlign: ta }}>{t.label}</Text>
                        <Text style={{ color: colors.secondaryForeground, fontSize: 12.5, marginTop: 2, textAlign: ta }}>{t.sub}</Text>
                      </View>
                      <View style={[row, { gap: 3 }]}>
                        {[0, 1, 2].map((d) => <View key={d} style={[styles.dot, { backgroundColor: d <= i ? colors.accent : colors.glassLine }]} />)}
                      </View>
                      <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={on ? colors.primary : colors.mutedForeground} />
                    </View>
                    <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 8, textAlign: ta }}>
                      <Text style={{ color: colors.accent, fontWeight: W.semibold }}>{c.modeForLabel} · </Text>{c.modeFor[t.key]}
                    </Text>
                    {on ? (
                      <View testID="studio-create-mode-has" style={[styles.modeHas, { borderColor: colors.glassLine }]}>
                        <Text style={{ color: colors.foreground, fontSize: 12, fontWeight: W.bold, marginBottom: 4, textAlign: ta }}>{c.modeHasLabel}</Text>
                        {c.modeHas[t.key].split(' · ').map((item) => (
                          <View key={item} style={[row, { gap: 6, alignItems: 'flex-start' }]}>
                            <Ionicons name="checkmark" size={14} color={colors.accent} style={{ marginTop: 2 }} />
                            <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 12.5, lineHeight: 19, textAlign: ta }}>{item}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
            <Text style={{ color: colors.mutedForeground, fontSize: 11.5, lineHeight: 17, marginTop: 4, textAlign: 'center' }}>{c.modePickSub}</Text>
          </View>
        ) : null}

        {creatorOps.aiWriter ? <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.primaryLine }]}>
          <TextInput testID="studio-idea" value={idea} onChangeText={setIdea} placeholder={c.ideaPh} placeholderTextColor={colors.mutedForeground}
            maxLength={CREATOR_IDEA_MAX} multiline editable={!busy} selectionColor={colors.primary}
            style={[styles.idea, { color: colors.foreground, textAlign: ta }]} />
          <View style={[row, { alignItems: 'center', gap: 5, marginTop: 6 }]}>
            <Ionicons name="bulb-outline" size={14} color={colors.accent} />
            <Text testID="studio-idea-examples-label" style={{ color: colors.accent, fontSize: 12, fontWeight: W.semibold }}>{c.exampleLabel}</Text>
          </View>
          <View style={[row, { flexWrap: 'wrap', gap: 6, marginTop: 6 }]}>
            {c.ideaExamples.map((ex, i) => <Chip key={i} testID={`studio-idea-example-${i}`} label={ex} onPress={() => setIdea(ex)} />)}
          </View>
          <Choice label={c.gender} value={gender} onChange={setGender} testID="studio-idea-gender"
            options={[{ value: 'any', label: c.any }, { value: 'FEMALE', label: c.female }, { value: 'MALE', label: c.male }]} />
          {busy ? (
            <View style={{ marginTop: 16 }}>
              <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: W.bold, textAlign: ta }}>{c.making}</Text>
              <Text style={{ color: colors.mutedForeground, fontSize: 12.5, marginTop: 3, textAlign: ta }}>{c.makingSub}</Text>
            </View>
          ) : null}
          <Button testID="studio-ai-make" label={busy ? c.making : c.aiMake} icon="sparkles" busy={busy} disabled={idea.trim().length < 2} onPress={() => void make()} style={{ marginTop: 16 }} />
        </View> : null}

        {error ? <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 13, marginTop: 12, textAlign: ta }}>{error}</Text> : null}

        <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: W.bold, marginTop: 26, marginBottom: 10, textAlign: ta }}>{c.otherWays}</Text>
        <View style={{ gap: 10 }}>
          {creatorOps.aiWriter ? <OptionCard testID="studio-way-interview" icon="chatbubbles-outline" title={c.interview} sub={c.interviewSub} onPress={() => router.push(`/studio-interview?mode=${mode}`)} /> : null}
          <OptionCard testID="studio-way-manual" icon="create-outline" title={c.manual} sub={c.manualSub} onPress={() => { setStudioDraft({ mode }); router.push(`/studio-edit?draft=1&mode=${mode}`); }} />
          <OptionCard testID="studio-way-import" icon="download-outline" title={c.importTitle} sub={c.importSub} onPress={() => setImportOpen((v) => !v)} />
        </View>
        {importOpen ? (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
            <TextInput testID="studio-import-text" value={cardText} onChangeText={setCardText} placeholder={c.importPh} placeholderTextColor={colors.mutedForeground}
              multiline maxLength={200_000} style={[styles.importBox, { color: colors.foreground, backgroundColor: colors.glass, borderColor: colors.glassLine }]} />
            <View style={[row, { gap: 8, marginTop: 10 }]}>
              {Platform.OS === 'web' ? <Button kind="ghost" label={c.importFile} icon="document-outline" onPress={pickFile} style={{ flex: 1 }} /> : null}
              <Button testID="studio-import-run" label={c.importRun} disabled={!cardText.trim()} onPress={runImport} style={{ flex: 1 }} />
            </View>
          </View>
        ) : null}
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 8, height: 48, alignItems: 'center', width: '100%', maxWidth: 560, alignSelf: 'center' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  wrap: { paddingHorizontal: 16, paddingTop: 8, width: '100%', maxWidth: 560, alignSelf: 'center' },
  card: { borderWidth: 1, borderRadius: 20, padding: 14, marginTop: 16 },
  modeCard: { borderWidth: 1.5, borderRadius: 18, padding: 14 },
  modeIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  modeHas: { borderTopWidth: 1, marginTop: 10, paddingTop: 10, gap: 3 },
  idea: { minHeight: 84, fontSize: 16, lineHeight: 23, textAlignVertical: 'top' },
  importBox: { borderWidth: 1, borderRadius: 12, minHeight: 120, padding: 10, fontSize: 12.5, textAlignVertical: 'top', fontFamily: Platform.OS === 'web' ? 'monospace' : undefined },
});
