import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CREATOR_IDEA_MAX, type CreatorGenerateRequest, type CreatorMode, type CustomCharacter } from '@nexora/shared';
import { useContent } from '@/contexts/ContentContext';
import { FeatureOffScreen } from '@/components/FeatureOff';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Chip, W } from '@/components/NexoraUI';
import { STUDIO_COPY } from '@/components/studio-copy';
import { STUDIO_COPY_X } from '@/components/studio-copy-x';
import { Button, Choice, Field, OptionCard, useDir } from '@/components/studio-ui';
import { StudioBlocked, aiGenerate, allowedMode, importCard, setStudioDraft, type SheetDraft } from '@/lib/studio';

/**
 * Creator Studio 시작. 1단계: 모드 고르기 → 2단계: 모드에 맞는 제작 과정.
 *   간편(AI 90%)   한 문장 → AI가 캐릭터 시트 전체를 만든다.
 *   상세(AI 50%)   이름·성격·관계·말투 등 핵심은 내가 쓰고(keep, AI가 바꾸지 않음) 나머지는 AI가 채운다.
 *   전문가(AI 20%) 빈 설계도(스토리·호감도 변수 틀)로 편집기를 연다. 원하면 AI가 기본 정보만 제안.
 * 다른 방법: AI 작가와 대화하며 만들기 · 직접 만들기 · 캐릭터 카드 가져오기.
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
  const f = STUDIO_COPY_X[locale].flow;
  const { creator: creatorOps } = useContent();

  const [wantMode, setMode] = useState<CreatorMode>('beginner');
  const mode = allowedMode(creatorOps.modes, wantMode);
  const modeTabs = (['beginner', 'advanced', 'professional'] as const).filter((k) => creatorOps.modes[k]).map((k) => ({ key: k, label: c.modes[k], sub: c.modeSub[k] }));
  const [step, setStep] = useState<'pick' | 'make'>(modeTabs.length > 1 ? 'pick' : 'make');
  const [mine, setMine] = useState({ name: '', age: '25', occupation: '', personality: '', relationship: '', speechStyle: '', backstory: '' });
  const setMineField = (k: keyof typeof mine) => (v: string) => setMine((m) => ({ ...m, [k]: v }));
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

  const goBack = () => {
    if (step === 'make' && modeTabs.length > 1) { abort.current?.abort(); setBusy(false); setError(null); setStep('pick'); return; }
    if (router.canGoBack()) router.back(); else router.replace('/studio');
  };

  const run = async (req: CreatorGenerateRequest, toDraft: (d: CustomCharacter) => SheetDraft) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    abort.current = new AbortController();
    try {
      const data = await aiGenerate(req, abort.current.signal);
      setStudioDraft({ ...toDraft(data), mode });
      router.push(`/studio-edit?draft=1&mode=${mode}`);
    } catch (e) {
      if (!abort.current?.signal.aborted) setError(c.errors[e instanceof StudioBlocked ? e.reason : 'failed']);
    } finally {
      setBusy(false);
    }
  };
  const genderOpt = gender !== 'any' ? { gender } : {};

  // 간편: 한 문장 → 전부 AI
  const make = () => { if (idea.trim().length >= 2) void run({ idea: idea.trim(), locale, ...genderOpt }, (d) => d); };

  // 상세: 내가 쓴 핵심은 그대로(keep), 나머지는 AI
  const mineAge = Number.parseInt(mine.age, 10);
  const mineReady = mine.name.trim().length > 0 && mine.personality.trim().length >= 2;
  const makeAdvanced = () => {
    if (!mineReady) { setError(f.need); return; }
    if (!Number.isFinite(mineAge) || mineAge < 19 || mineAge > 99) { setError(c.need); return; }
    const keep = Object.fromEntries(Object.entries({ ...mine, age: mineAge }).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]).filter(([, v]) => v !== '')) as CreatorGenerateRequest['keep'];
    const said = [mine.name, mine.occupation, mine.personality, mine.relationship, mine.backstory].map((v) => v.trim()).filter(Boolean).join(', ');
    void run({ idea: said.slice(0, CREATOR_IDEA_MAX), locale, ...genderOpt, keep }, (d) => d);
  };

  // 전문가: 빈 설계도. AI 는 (원하면) 기본 정보만
  const skeleton = (): SheetDraft => ({
    scenarios: [{ id: 'ep1', title: f.skeleton.story, setting: '' }],
    variables: [{ key: 'affection', label: f.skeleton.affection, initial: 0, min: 0, max: 100 }],
  });
  const startBlank = () => { setStudioDraft({ ...skeleton(), ...genderOpt, mode }); router.push(`/studio-edit?draft=1&mode=${mode}`); };
  const startProAi = () => {
    if (idea.trim().length < 2) return;
    void run({ idea: idea.trim(), locale, ...genderOpt }, (d) => ({
      ...skeleton(),
      name: d.name, gender: d.gender, age: d.age, occupation: d.occupation, personality: d.personality,
      ...(d.speechStyle ? { speechStyle: d.speechStyle } : {}), ...(d.lookPrompt ? { lookPrompt: d.lookPrompt } : {}), bio: '',
    }));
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
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: 22, fontWeight: W.bold, lineHeight: 30, textAlign: ta }}>{step === 'pick' ? c.startTitle : mode === 'advanced' ? f.advTitle : mode === 'professional' ? f.proTitle : c.startTitle}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: 13, lineHeight: 19, marginTop: 6, textAlign: ta }}>{step === 'pick' ? c.startSub : mode === 'advanced' ? f.advSub : mode === 'professional' ? f.proSub : c.startSub}</Text>

        {step === 'pick' && modeTabs.length > 1 ? (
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
                        <RatioBar mode={t.key} />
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
            <Button testID="studio-mode-next" label={`${f.next} · ${c.modes[mode]}`} icon={isRTL ? 'arrow-back' : 'arrow-forward'} onPress={() => { setError(null); setStep('make'); }} style={{ marginTop: 14 }} />
          </View>
        ) : null}

        {step === 'make' && modeTabs.length > 1 ? (
          <View testID="studio-make-mode" style={[row, styles.modeBar, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
            <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{f.step(2)}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: W.bold, textAlign: ta }}>{c.modes[mode]}</Text>
              <RatioBar mode={mode} />
            </View>
            <Pressable testID="studio-mode-back" accessibilityRole="button" onPress={goBack} hitSlop={6}>
              <Text style={{ color: colors.accent, fontSize: 12.5, fontWeight: W.semibold }}>{f.back}</Text>
            </Pressable>
          </View>
        ) : null}

        {step === 'make' && mode === 'beginner' ? <>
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

        </> : null}

        {step === 'make' && mode === 'advanced' ? (
          <View testID="studio-advanced-form" style={[styles.card, { backgroundColor: colors.card, borderColor: colors.primaryLine, gap: 10 }]}>
            <View style={[row, { gap: 8 }]}>
              <View style={[styles.split, { backgroundColor: colors.primarySoft }]}>
                <Text style={{ color: colors.accent, fontSize: 11.5, fontWeight: W.bold }}>✍️ {f.mine}</Text>
                <Text style={{ color: colors.secondaryForeground, fontSize: 11.5, lineHeight: 16, marginTop: 2 }}>{[f.name, f.personality, f.relationship, f.speech].join(' · ')}</Text>
              </View>
              <View style={[styles.split, { backgroundColor: colors.glass }]}>
                <Text style={{ color: colors.accent, fontSize: 11.5, fontWeight: W.bold }}>✨ {f.aiFills}</Text>
                <Text style={{ color: colors.secondaryForeground, fontSize: 11.5, lineHeight: 16, marginTop: 2 }}>{f.aiList}</Text>
              </View>
            </View>
            <View style={[row, { gap: 8 }]}>
              <Field compact label={f.name} value={mine.name} onChange={setMineField('name')} max={30} placeholder={f.namePh} testID="studio-adv-name" />
              <Field compact label={f.age} value={mine.age} onChange={setMineField('age')} max={2} numeric testID="studio-adv-age" />
            </View>
            <Choice label={c.gender} value={gender} onChange={setGender} testID="studio-adv-gender"
              options={[{ value: 'any', label: c.any }, { value: 'FEMALE', label: c.female }, { value: 'MALE', label: c.male }]} />
            <Field label={f.occupation} value={mine.occupation} onChange={setMineField('occupation')} max={40} placeholder={f.occupationPh} testID="studio-adv-occupation" />
            <Field label={f.personality} value={mine.personality} onChange={setMineField('personality')} max={300} multiline placeholder={f.personalityPh} testID="studio-adv-personality" />
            <Field label={f.relationship} value={mine.relationship} onChange={setMineField('relationship')} max={200} placeholder={f.relationshipPh} testID="studio-adv-relationship" />
            <Field label={f.speech} value={mine.speechStyle} onChange={setMineField('speechStyle')} max={200} placeholder={f.speechPh} testID="studio-adv-speech" />
            <Field label={f.backstory} value={mine.backstory} onChange={setMineField('backstory')} max={600} multiline placeholder={f.backstoryPh} testID="studio-adv-backstory" />
            {busy ? <Text style={{ color: colors.mutedForeground, fontSize: 12.5, textAlign: ta }}>{c.makingSub}</Text> : null}
            <Button testID="studio-adv-make" label={busy ? c.making : f.make} icon="sparkles" busy={busy} disabled={!mineReady || !creatorOps.aiWriter} onPress={makeAdvanced} />
          </View>
        ) : null}

        {step === 'make' && mode === 'professional' ? (
          <View testID="studio-pro-start" style={[styles.card, { backgroundColor: colors.card, borderColor: colors.primaryLine }]}>
            <View style={{ gap: 6 }}>
              {f.blueprint.map((b, i) => (
                <View key={b} style={[row, { gap: 10, alignItems: 'center' }]}>
                  <View style={[styles.num, { backgroundColor: colors.primarySoft }]}><Text style={{ color: colors.accent, fontSize: 11, fontWeight: W.bold }}>{i + 1}</Text></View>
                  <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 13.5, textAlign: ta }}>{b}</Text>
                </View>
              ))}
            </View>
            <Button testID="studio-pro-blank" label={f.proBlank} icon="construct-outline" onPress={startBlank} style={{ marginTop: 16 }} disabled={busy} />
            {creatorOps.aiWriter ? (
              <View style={[styles.modeHas, { borderColor: colors.glassLine, marginTop: 16 }]}>
                <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: W.bold, textAlign: ta }}>{f.proAiLabel}</Text>
                <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 17, marginBottom: 6, textAlign: ta }}>{f.proAiHint}</Text>
                <Field value={idea} onChange={setIdea} max={CREATOR_IDEA_MAX} placeholder={f.proAiPh} testID="studio-pro-idea" />
                <Button testID="studio-pro-ai" kind="ghost" label={busy ? c.making : f.proAiStart} icon="sparkles-outline" busy={busy} disabled={idea.trim().length < 2} onPress={startProAi} style={{ marginTop: 8 }} />
              </View>
            ) : null}
          </View>
        ) : null}

        {error ? <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 13, marginTop: 12, textAlign: ta }}>{error}</Text> : null}

        {step === 'make' ? <>
        <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: W.bold, marginTop: 26, marginBottom: 10, textAlign: ta }}>{c.otherWays}</Text>
        <View style={{ gap: 10 }}>
          {creatorOps.aiWriter ? <OptionCard testID="studio-way-interview" icon="chatbubbles-outline" title={c.interview} sub={c.interviewSub} onPress={() => router.push(`/studio-interview?mode=${mode}`)} /> : null}
          {mode !== 'professional' ? <OptionCard testID="studio-way-manual" icon="create-outline" title={c.manual} sub={c.manualSub} onPress={() => { setStudioDraft({ mode }); router.push(`/studio-edit?draft=1&mode=${mode}`); }} /> : null}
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
        </> : null}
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
  modeBar: { marginTop: 16, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, alignItems: 'center', gap: 10 },
  split: { flex: 1, borderRadius: 12, padding: 10 },
  num: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  ratioTrack: { height: 7, borderRadius: 3, flexDirection: 'row', overflow: 'hidden', marginTop: 5, maxWidth: 180 },
  idea: { minHeight: 84, fontSize: 16, lineHeight: 23, textAlignVertical: 'top' },
  importBox: { borderWidth: 1, borderRadius: 12, minHeight: 120, padding: 10, fontSize: 12.5, textAlignVertical: 'top', fontFamily: Platform.OS === 'web' ? 'monospace' : undefined },
});

/** AI 와 내가 만드는 비율 (간편 90:10 · 상세 50:50 · 전문가 20:80). AI 는 하늘색, 나는 주황색으로 확실히 구분 */
const AI_COLOR = '#5cc8ff';
const ME_COLOR = '#ffb547';
function RatioBar({ mode }: { mode: CreatorMode }) {
  const colors = useColors();
  const { row } = useDir();
  const { locale } = useLocale();
  const f = STUDIO_COPY_X[locale].flow;
  const ai = mode === 'beginner' ? 9 : mode === 'advanced' ? 5 : 2;
  const dot = (color: string, label: string, pct: number) => (
    <View style={[row, { alignItems: 'center', gap: 4 }]}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text style={{ color: colors.secondaryForeground, fontSize: 11, fontWeight: W.semibold }}>{label} {pct}%</Text>
    </View>
  );
  return (
    <View testID={`studio-ratio-${mode}`}>
      <View style={[styles.ratioTrack, { backgroundColor: colors.glassLine }]}>
        <View style={{ flex: ai, backgroundColor: AI_COLOR }} />
        <View style={{ width: 2, backgroundColor: colors.background }} />
        <View style={{ flex: 10 - ai, backgroundColor: ME_COLOR }} />
      </View>
      <View style={[row, { gap: 10, marginTop: 4 }]}>
        {dot(AI_COLOR, f.aiShare, ai * 10)}
        {dot(ME_COLOR, f.meShare, 100 - ai * 10)}
      </View>
    </View>
  );
}
