import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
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
import { photoNote, pickStudioPhoto } from '@/lib/studio-photo';
import { StudioBlocked, aiReadImage, aiGenerate, allowedMode, importCard, setStudioDraft, type SheetDraft } from '@/lib/studio';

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

  // 모드: 간편·상세·전문가. (AI 작가와 대화하며 만들기는 모드가 아니라 위쪽의 따로 된 카드)
  const [picked, setPicked] = useState<CreatorMode>('beginner');
  const mode = allowedMode(creatorOps.modes, picked);
  const modeTabs = (['beginner', 'advanced', 'professional'] as const).filter((k) => creatorOps.modes[k]);
  type PickCard = { key: CreatorMode; label: string; sub: string; forWho: string; has: string; icon: keyof typeof Ionicons.glyphMap; level: number; ai: number };
  const cards: PickCard[] = [
    ...modeTabs.map((k): PickCard => ({ key: k, label: c.modes[k], sub: c.modeSub[k], forWho: c.modeFor[k], has: c.modeHas[k], icon: k === 'beginner' ? 'sparkles' : k === 'advanced' ? 'options' : 'git-network', level: k === 'beginner' ? 1 : k === 'advanced' ? 2 : 3, ai: k === 'beginner' ? 9 : k === 'advanced' ? 5 : 2 })),
  ];
  const pickedKey = mode;
  const pickedCard = cards.find((x) => x.key === pickedKey);
  const [step, setStep] = useState<'pick' | 'make'>(cards.length > 1 ? 'pick' : 'make');
  const [mine, setMine] = useState({ name: '', age: '25', occupation: '', personality: '', relationship: '', speechStyle: '', backstory: '' });
  const setMineField = (k: keyof typeof mine) => (v: string) => setMine((m) => ({ ...m, [k]: v }));
  const [idea, setIdea] = useState('');
  const [gender, setGender] = useState<'FEMALE' | 'MALE' | 'any'>('any');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  /** 간편: 참고 사진 (사내 LLM 이 먼저 검사. 사진은 저장하지 않고 읽은 내용만 AI 에 넘긴다. 대표 이미지로 고르면 그때만 저장) */
  const ph = STUDIO_COPY_X[locale].photo;
  const [photo, setPhoto] = useState<{ data: string; summary: string; note: string; character: boolean } | null>(null);
  const [photoBusy, setPhotoBusy] = useState<'check' | 'keep' | null>(null);
  const [keptUrl, setKeptUrl] = useState<string | null>(null);
  const photoError = (e: unknown) => {
    const reason = e instanceof StudioBlocked ? e.reason : 'failed';
    setError(reason === 'minor' ? ph.minor : reason === 'real_person' ? ph.realPerson : reason === 'limit' || reason === 'off' || reason === 'network' ? c.errors[reason] : ph.failed);
  };
  const addPhoto = async () => {
    if (busy || photoBusy) return;
    const data = await pickStudioPhoto();
    if (!data) return;
    if (data === 'tooBig') { setError(ph.tooBig); return; }
    setError(null); setPhoto(null); setKeptUrl(null); setPhotoBusy('check');
    try {
      const out = await aiReadImage(data, locale);
      setPhoto({ data, summary: out.summary, note: photoNote(out, ph.note, 300), character: out.kind === 'character' });
    } catch (e) { photoError(e); } finally { setPhotoBusy(null); }
  };
  const keepPhoto = async () => {
    if (!photo || photoBusy || keptUrl) return;
    setPhotoBusy('keep'); setError(null);
    try {
      const out = await aiReadImage(photo.data, locale, undefined, true);
      if (out.imageUrl) setKeptUrl(out.imageUrl); else setError(ph.failed);
    } catch (e) { photoError(e); } finally { setPhotoBusy(null); }
  };
  const removePhoto = () => { setPhoto(null); setKeptUrl(null); };
  const [cardText, setCardText] = useState('');
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (params.id) router.replace(`/studio-edit?id=${encodeURIComponent(params.id)}`);
  }, [params.id, router]);
  useEffect(() => () => abort.current?.abort(), []);

  const goBack = () => {
    if (step === 'make' && cards.length > 1) { abort.current?.abort(); setBusy(false); setError(null); setStep('pick'); return; }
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
  const canMake = idea.trim().length >= 2 || !!photo;
  const make = () => {
    if (!canMake || photoBusy) return;
    const said = [idea.trim(), photo?.note ?? ''].filter(Boolean).join('\n').slice(0, CREATOR_IDEA_MAX);
    void run({ idea: said, locale, ...genderOpt }, (d) => (keptUrl ? { ...d, imageUrl: keptUrl } : d));
  };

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

        {step === 'pick' && creatorOps.aiWriter ? <InterviewCard onPress={() => router.push(`/studio-interview?mode=${mode}`)} /> : null}

        {step === 'pick' && cards.length > 1 ? (
          <View testID="studio-create-mode" style={{ marginTop: 18 }}>
            <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: W.bold, marginBottom: 8, textAlign: ta }}>{c.modePick}</Text>
            <View style={{ gap: 8 }}>
              {cards.map((t) => {
                const on = t.key === pickedKey;
                const icon = t.icon;
                return (
                  <Pressable key={t.key} testID={`studio-mode-${t.key}`} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setPicked(t.key)}
                    style={({ pressed }) => [styles.modeCard, { borderColor: on ? colors.primary : colors.glassLine, backgroundColor: on ? colors.primarySoft : colors.card, transform: [{ scale: pressed ? 0.99 : 1 }] }]}>
                    <CardArt kind={t.key} on={on} />
                    <View style={[row, { alignItems: 'center', gap: 12 }]}>
                      <View style={[styles.modeIcon, { backgroundColor: on ? colors.primary : colors.glass }]}>
                        <Ionicons name={icon} size={20} color={on ? colors.primaryForeground : colors.accent} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: W.bold, textAlign: ta }}>{t.label}</Text>
                        <Text style={{ color: colors.secondaryForeground, fontSize: 12.5, marginTop: 2, textAlign: ta }}>{t.sub}</Text>
                        <RatioBar ai={t.ai} testID={`studio-ratio-${t.key}`} />
                      </View>
                      <View style={[row, { gap: 3 }]}>
                        {[0, 1, 2].map((d) => <View key={d} style={[styles.dot, { backgroundColor: d < t.level ? colors.accent : colors.glassLine }]} />)}
                      </View>
                      <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={on ? colors.primary : colors.mutedForeground} />
                    </View>
                    <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 8, textAlign: ta }}>
                      <Text style={{ color: colors.accent, fontWeight: W.semibold }}>{c.modeForLabel} · </Text>{t.forWho}
                    </Text>
                    {on ? (
                      <View testID="studio-create-mode-has" style={[styles.modeHas, { borderColor: colors.glassLine }]}>
                        <Text style={{ color: colors.foreground, fontSize: 12, fontWeight: W.bold, marginBottom: 4, textAlign: ta }}>{c.modeHasLabel}</Text>
                        {t.has.split(' · ').map((item) => (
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
            <Button testID="studio-mode-next" label={`${f.next} · ${pickedCard?.label ?? c.modes[mode]}`} icon={isRTL ? 'arrow-back' : 'arrow-forward'}
              onPress={() => { setError(null); setStep('make'); }} style={{ marginTop: 14 }} />
          </View>
        ) : null}

        {step === 'make' && cards.length > 1 ? (
          <View testID="studio-make-mode" style={[row, styles.modeBar, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
            <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{f.step(2)}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: W.bold, textAlign: ta }}>{c.modes[mode]}</Text>
              <RatioBar ai={mode === 'beginner' ? 9 : mode === 'advanced' ? 5 : 2} testID={`studio-ratio-${mode}`} />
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
            {photo || photoBusy === 'check' ? (
              <View testID="studio-idea-photo" style={[row, styles.photoRow, { borderColor: colors.glassLine, backgroundColor: colors.glass }]}>
                {photo ? <Image source={{ uri: photo.data }} contentFit="cover" style={styles.photoThumb} /> : <View style={[styles.photoThumb, { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card }]}><ActivityIndicator color={colors.accent} /></View>}
                <View style={{ flex: 1, gap: 6 }}>
                  <Text numberOfLines={3} style={{ color: colors.secondaryForeground, fontSize: 12.5, lineHeight: 17, textAlign: ta }}>{photo ? photo.summary : ph.checking}</Text>
                  {photo?.character ? (
                    <Pressable testID="studio-idea-photo-keep" accessibilityRole="button" disabled={!!keptUrl || !!photoBusy} onPress={() => void keepPhoto()}
                      style={[row, styles.keepPill, { backgroundColor: keptUrl ? colors.primary : colors.primarySoft }]}>
                      <Ionicons name={keptUrl ? 'checkmark-circle' : 'person-circle-outline'} size={14} color={keptUrl ? colors.primaryForeground : colors.accent} />
                      <Text style={{ color: keptUrl ? colors.primaryForeground : colors.accent, fontSize: 11.5, fontWeight: W.semibold }}>{photoBusy === 'keep' ? ph.keeping : keptUrl ? ph.kept : ph.keep}</Text>
                    </Pressable>
                  ) : null}
                </View>
                {photo ? (
                  <Pressable testID="studio-idea-photo-remove" accessibilityRole="button" accessibilityLabel="remove" onPress={removePhoto} hitSlop={8}>
                    <Ionicons name="close-circle" size={20} color={colors.mutedForeground} />
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <Pressable testID="studio-idea-photo-add" accessibilityRole="button" onPress={() => void addPhoto()} disabled={busy}
                style={({ pressed }) => [row, styles.photoAdd, { borderColor: colors.glassLine, backgroundColor: pressed ? colors.primarySoft : 'transparent' }]}>
                <Ionicons name="image-outline" size={18} color={colors.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: W.semibold, textAlign: ta }}>{ph.add}</Text>
                  <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 1, textAlign: ta }}>{STUDIO_COPY_X[locale].welcome.photoTip}</Text>
                </View>
              </Pressable>
            )}
            <Text style={{ color: colors.mutedForeground, fontSize: 10.5, lineHeight: 15, marginTop: 5, textAlign: ta }}>{ph.rule}</Text>
            <Choice label={c.gender} value={gender} onChange={setGender} testID="studio-idea-gender"
              options={[{ value: 'any', label: c.any }, { value: 'FEMALE', label: c.female }, { value: 'MALE', label: c.male }]} />
            {busy ? (
              <View style={{ marginTop: 16 }}>
                <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: W.bold, textAlign: ta }}>{c.making}</Text>
                <Text style={{ color: colors.mutedForeground, fontSize: 12.5, marginTop: 3, textAlign: ta }}>{c.makingSub}</Text>
              </View>
            ) : null}
            <Button testID="studio-ai-make" label={busy ? c.making : c.aiMake} icon="sparkles" busy={busy} disabled={!canMake || !!photoBusy} onPress={() => void make()} style={{ marginTop: 16 }} />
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
          {mode !== 'professional' ? <OptionCard testID="studio-way-manual" icon="create-outline" title={c.manual} sub={c.manualSub} onPress={() => { setStudioDraft({ mode }); router.push(`/studio-edit?draft=1&mode=${mode}`); }} /> : null}
          {creatorOps.aiWriter && cards.length <= 1 ? <OptionCard testID="studio-way-interview" icon="chatbubbles-outline" title={f.interview.label} sub={f.interview.sub} onPress={() => router.push(`/studio-interview?mode=${mode}`)} /> : null}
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
  interview: { marginTop: 18, borderRadius: 20, padding: 16, overflow: 'hidden', minHeight: 150 },
  interviewCta: { alignSelf: 'flex-start', alignItems: 'center', gap: 4, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, marginTop: 12 },
  miniChat: { position: 'absolute', top: 18, width: 120, height: 120, opacity: 0.9 },
  miniBubble: { position: 'absolute', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 8 },
  typing: { position: 'absolute', left: 0, flexDirection: 'row', gap: 4, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 7 },
  typingDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.8)' },
  modeCard: { borderWidth: 1.5, borderRadius: 18, padding: 14, overflow: 'hidden' },
  modeIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  modeHas: { borderTopWidth: 1, marginTop: 10, paddingTop: 10, gap: 3 },
  modeBar: { marginTop: 16, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, alignItems: 'center', gap: 10 },
  split: { flex: 1, borderRadius: 12, padding: 10 },
  num: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  ratioTrack: { height: 7, borderRadius: 3, flexDirection: 'row', overflow: 'hidden', marginTop: 5, maxWidth: 180 },
  photoAdd: { alignItems: 'center', gap: 10, borderWidth: 1, borderStyle: 'dashed', borderRadius: 12, padding: 10, marginTop: 12 },
  photoRow: { alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, padding: 8, marginTop: 12 },
  photoThumb: { width: 56, height: 56, borderRadius: 10 },
  keepPill: { alignSelf: 'flex-start', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  idea: { minHeight: 84, fontSize: 16, lineHeight: 23, textAlignVertical: 'top' },
  importBox: { borderWidth: 1, borderRadius: 12, minHeight: 120, padding: 10, fontSize: 12.5, textAlignVertical: 'top', fontFamily: Platform.OS === 'web' ? 'monospace' : undefined },
});

/** 모드 카드 배경: 은은한 색 번짐 + 큰 그림 몇 개를 희미하게 (글 읽기를 방해하지 않게 오른쪽 아래에) */
const CARD_ART: Record<CreatorMode, { tint: string; icons: { name: keyof typeof Ionicons.glyphMap; size: number; right: number; bottom: number; rotate: string }[] }> = {
  beginner: { tint: '#5cc8ff', icons: [{ name: 'sparkles', size: 124, right: -16, bottom: -24, rotate: '8deg' }, { name: 'star', size: 40, right: 108, bottom: 30, rotate: '-14deg' }, { name: 'star', size: 24, right: 84, bottom: 96, rotate: '18deg' }] },
  advanced: { tint: '#ffb547', icons: [{ name: 'color-palette', size: 118, right: -20, bottom: -26, rotate: '-10deg' }, { name: 'brush', size: 50, right: 104, bottom: 20, rotate: '24deg' }, { name: 'pencil', size: 30, right: 76, bottom: 92, rotate: '-20deg' }] },
  professional: { tint: '#f2547f', icons: [{ name: 'git-network', size: 122, right: -18, bottom: -24, rotate: '6deg' }, { name: 'game-controller', size: 52, right: 106, bottom: 22, rotate: '-12deg' }, { name: 'layers', size: 30, right: 78, bottom: 94, rotate: '14deg' }] },
};
function CardArt({ kind, on }: { kind: CreatorMode; on: boolean }) {
  const art = CARD_ART[kind];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={[`${art.tint}${on ? '33' : '1f'}`, `${art.tint}00`]} start={{ x: 1, y: 1 }} end={{ x: 0.35, y: 0 }} style={StyleSheet.absoluteFill} />
      {art.icons.map((ic, i) => (
        <Ionicons key={i} name={ic.name} size={ic.size} color={art.tint}
          style={{ position: 'absolute', right: ic.right, bottom: ic.bottom, opacity: (on ? 0.2 : 0.12) - i * 0.02, transform: [{ rotate: ic.rotate }] }} />
      ))}
    </View>
  );
}

/**
 * AI 작가와 대화하며 만들기: 모드와 다른 방식이라 따로 된 카드 (보라→분홍 그라데이션 + 오른쪽에 말풍선이 오가는 그림).
 * 누르면 바로 대화가 시작된다.
 */
function InterviewCard({ onPress }: { onPress: () => void }) {
  const colors = useColors();
  const { ta, row, isRTL } = useDir();
  const { locale } = useLocale();
  const t = STUDIO_COPY_X[locale].flow.interview;
  const bubble = (side: 'l' | 'r', w: number, lines: number[], top: number) => (
    <View style={[styles.miniBubble, side === 'l'
      ? { left: 0, backgroundColor: 'rgba(255,255,255,0.16)', borderBottomLeftRadius: 4 }
      : { right: 0, backgroundColor: 'rgba(255,255,255,0.34)', borderBottomRightRadius: 4 }, { top, width: w }]}>
      {lines.map((l, i) => <View key={i} style={{ height: 4, borderRadius: 2, width: `${l}%`, backgroundColor: 'rgba(255,255,255,0.75)', marginTop: i ? 4 : 0 }} />)}
    </View>
  );
  return (
    <Pressable testID="studio-way-interview" accessibilityRole="button" accessibilityLabel={`${t.label}. ${t.sub}`} onPress={onPress}
      style={({ pressed }) => [styles.interview, { transform: [{ scale: pressed ? 0.99 : 1 }] }]}>
      <LinearGradient colors={['#7c3aed', '#c026d3', '#f2547f']} locations={[0, 0.6, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[styles.miniChat, isRTL ? { left: 14 } : { right: 14 }]}>
        {bubble('l', 92, [90, 60], 0)}
        {bubble('r', 70, [80], 34)}
        {bubble('l', 84, [85, 45], 58)}
        <View style={[styles.typing, { top: 96 }]}>
          {[0, 1, 2].map((d) => <View key={d} style={styles.typingDot} />)}
        </View>
      </View>
      <View style={{ maxWidth: '62%' }}>
        <View style={[row, { alignItems: 'center', gap: 6 }]}>
          <Ionicons name="chatbubbles" size={16} color="#fff" />
          <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11.5, fontWeight: W.bold, letterSpacing: 0.4 }}>AI WRITER</Text>
        </View>
        <Text style={{ color: '#fff', fontSize: 18, fontWeight: W.bold, marginTop: 6, textAlign: ta }}>{t.label}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.86)', fontSize: 12.5, lineHeight: 18, marginTop: 4, textAlign: ta }}>{t.sub}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 11.5, marginTop: 6, textAlign: ta }}>{t.for}</Text>
        <View style={[row, styles.interviewCta]}>
          <Text style={{ color: '#7c3aed', fontSize: 13, fontWeight: W.bold }}>{t.start}</Text>
          <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={14} color="#7c3aed" />
        </View>
      </View>
    </Pressable>
  );
}

/** AI 와 내가 만드는 비율 (간편 90:10 · 상세 50:50 · 전문가 20:80). AI 는 하늘색, 나는 주황색으로 확실히 구분 */
const AI_COLOR = '#5cc8ff';
const ME_COLOR = '#ffb547';
function RatioBar({ ai, testID }: { ai: number; testID?: string }) {
  const colors = useColors();
  const { row } = useDir();
  const { locale } = useLocale();
  const f = STUDIO_COPY_X[locale].flow;
  const dot = (color: string, label: string, pct: number) => (
    <View style={[row, { alignItems: 'center', gap: 4 }]}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text style={{ color: colors.secondaryForeground, fontSize: 11, fontWeight: W.semibold }}>{label} {pct}%</Text>
    </View>
  );
  return (
    <View testID={testID}>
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
