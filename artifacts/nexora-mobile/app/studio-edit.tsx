import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { mediaUri } from '@/lib/media';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  CREATOR_TRAITS,
  customCharacterSchema,
  worldCopy,
  nextStoryId,
  type CreatorBranch,
  type CreatorCast,
  type CreatorCharacterVersion,
  type CreatorEpisodeEnd,
  type CreatorEvent,
  type CreatorLore,
  type CreatorMode,
  type CreatorScenario,
  type CreatorVariable,
  type CustomCharacter,
} from '@nexora/shared';
import { useAuth } from '@/contexts/AuthContext';
import { useMyWorldsQuery, usePublicWorldsQuery } from '@/lib/api-hooks';
import { useContent } from '@/contexts/ContentContext';
import { FeatureOffScreen } from '@/components/FeatureOff';
import { useMyCharacters } from '@/contexts/MyCharactersContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Chip, W } from '@/components/NexoraUI';
import { AiLookMaker } from '@/components/AiLookMaker';
import { STUDIO_COPY, type StudioCopy } from '@/components/studio-copy';
import { Button, Choice, Field, Label, Levels, ListField, Section, useDir } from '@/components/studio-ui';
import { StudioBlocked, aiEdit, aiPlot, allowedMode, exportCard, takeStudioDraft, type SheetDraft } from '@/lib/studio';
import { PublishPanel } from '@/components/studio-publish';
import { PreviewChat } from '@/components/studio-preview';
import { STUDIO_COPY_X, type StudioCopyX } from '@/components/studio-copy-x';

/**
 * Creator Studio 편집기. 간편(Beginner)·상세(Advanced)·전문가(Professional)는 같은 캐릭터 시트를 편집하는 다른 화면이다.
 * 모드를 바꿔도 값은 그대로이고, 보이지 않는 고급 항목도 지워지지 않는다.
 *   /studio-edit?id=my-…       저장된 캐릭터 편집
 *   /studio-edit?draft=1       AI 생성·가져오기·직접 만들기 초안 (lib/studio setStudioDraft)
 */
export default function StudioEditScreen() {
  const { features } = useContent();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const mine = useMyCharacters();
  const colors = useColors();
  if (!features.studio) return <FeatureOffScreen testID="studio-edit-off" />;
  // 저장된 캐릭터를 열 때는 기기 사본을 읽은 뒤에 편집기를 만든다 (처음 값이 비어 버리지 않게)
  if (id && !mine.ready) return <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={colors.primary} /></View>;
  return <Editor />;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
const uniqueId = (base: string, taken: string[]) => { let id = slug(base) || 'item'; let i = 2; while (taken.includes(id)) id = `${slug(base).slice(0, 20) || 'item'}-${i++}`; return id; };

/** 빈 값 정리: 빈 글·빈 목록은 빼고, 목록 안의 빈 줄도 뺀다 */
function cleanSheet(d: SheetDraft): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(d)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'string') { if (v.trim()) out[k] = v.trim(); continue; }
    if (Array.isArray(v)) {
      const items = v.filter((x) => (typeof x === 'string' ? x.trim() : x));
      if (k === 'scenarios') { const s = (items as CreatorScenario[]).filter((x) => x.title.trim()).map(({ endWhen, coverPrompt, ...x }) => ({ ...x, ...(coverPrompt?.trim() ? { coverPrompt: coverPrompt.trim() } : {}), ...(endWhen && !(endWhen.kind === 'keyword' && !endWhen.keyword.trim()) ? { endWhen } : {}) })); if (s.length) out[k] = s; continue; }
      if (k === 'cast') { const s = (items as CreatorCast[]).filter((x) => x.name.trim() || x.role.trim() || x.personality.trim()).map(({ speechStyle, ...x }) => ({ ...x, ...(speechStyle?.trim() ? { speechStyle } : {}) })); if (s.length) out[k] = s; continue; }
      if (k === 'keywordBook') { const s = (items as CreatorLore[]).map((x) => ({ ...x, keys: x.keys.map((y) => y.trim()).filter(Boolean) })).filter((x) => x.keys.length && x.content.trim()); if (s.length) out[k] = s; continue; }
      if (k === 'variables') { const s = (items as CreatorVariable[]).filter((x) => x.key && x.label.trim()).map((x) => ({ ...x, ...(x.rules ? { rules: x.rules.map((r) => ({ ...r, keywords: r.keywords.filter((w) => w.trim()) })).filter((r) => r.keywords.length) } : {}) })); if (s.length) out[k] = s; continue; }
      if (k === 'events') { const s = (items as CreatorEvent[]).filter((x) => x.then.trim() && (x.when.kind === 'variable' ? x.when.key : x.when.keyword.trim())); if (s.length) out[k] = s; continue; }
      if (items.length) out[k] = items.map((x) => (typeof x === 'string' ? x.trim() : x));
      continue;
    }
    out[k] = v;
  }
  // 직업·소개는 비워 둬도 된다 (스키마상 빈 글 허용): 빈 칸 때문에 저장이 막히지 않게
  if (out.occupation === undefined) out.occupation = '';
  if (out.bio === undefined) out.bio = '';
  return out;
}

function Editor() {
  const params = useLocalSearchParams<{ id?: string; draft?: string; mode?: string }>();
  const router = useRouter();
  const colors = useColors();
  const { locale } = useLocale();
  const { ta, row, isRTL } = useDir();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const c = STUDIO_COPY[locale];
  const mine = useMyCharacters();
  const { worlds, creator: creatorOps } = useContent();
  // 고를 수 있는 세계관: 운영팀 기본 세계관 + 내 세계관(반려 제외) + 공개된 크리에이터 세계관
  const { user: authUser } = useAuth();
  const myWorlds = useMyWorldsQuery(!!authUser);
  const publicWorlds = usePublicWorldsQuery();
  const worldChoices = useMemo(() => {
    const mineList = (myWorlds.data?.worlds ?? []).filter((w) => w.status !== 'REJECTED').map((w) => ({ id: w.id, name: w.data.name }));
    const seen = new Set(mineList.map((w) => w.id));
    return [
      ...worlds.map((w) => ({ id: w.id, name: worldCopy(w, locale).name })),
      ...mineList,
      ...(publicWorlds.data?.worlds ?? []).filter((w) => !seen.has(w.id)).slice(0, 30).map((w) => ({ id: w.id, name: w.name })),
    ];
  }, [worlds, locale, myWorlds.data, publicWorlds.data]);
  const editing = mine.get(params.id);

  const initial = useMemo<SheetDraft>(() => {
    if (params.draft) return takeStudioDraft() ?? {};
    if (editing) { const { id: _i, createdAt: _c, updatedAt: _u, status: _s, version: _v, reviewNote: _r, dirty: _d, publishing: _p, remixOf: _x, ...sheet } = editing; return sheet; }
    return {};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [sheet, setSheet] = useState<SheetDraft>({ gender: 'FEMALE', ...initial });
  const [ageText, setAgeText] = useState(initial.age ? String(initial.age) : '');
  const [wantMode, setMode] = useState<CreatorMode>((params.mode as CreatorMode) || initial.mode || 'beginner');
  // 어드민이 끈 모드는 보이지 않는다 (그 모드에서 쓴 값은 그대로 남는다)
  const mode = allowedMode(creatorOps.modes, wantMode);
  const [savedId, setSavedId] = useState<string | undefined>(editing?.id);
  const [dirty, setDirty] = useState(!!params.draft);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const x = STUDIO_COPY_X[locale];
  const [error, setError] = useState<string | null>(null);
  const noteRef = useRef<string | undefined>(params.draft ? 'AI' : undefined);

  const set = <K extends keyof CustomCharacter>(k: K, v: CustomCharacter[K] | undefined) => { setSheet((p) => ({ ...p, [k]: v })); setDirty(true); };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/studio'));

  const validate = (): CustomCharacter | null => {
    const parsed = customCharacterSchema.safeParse(cleanSheet({ ...sheet, mode, age: Number(ageText) }));
    if (!parsed.success) {
      const path = parsed.error.issues[0]?.path.join('.') ?? '';
      setError(`${c.need}${path && !['name', 'age', 'personality'].includes(path) ? ` (${path})` : ''}`);
      return null;
    }
    return parsed.data;
  };

  const save = async (): Promise<string | undefined> => {
    const data = validate();
    if (!data) return undefined;
    setSaving(true);
    setError(null);
    try {
      const saved = await mine.save(data, savedId, { ...(noteRef.current ? { note: noteRef.current } : {}) });
      noteRef.current = undefined;
      // 초안(?draft=1)을 처음 저장하면 주소를 ?id= 로 바꾼다 (새로 고쳐도 같은 캐릭터를 연다)
      if (!savedId) router.setParams({ id: saved.id, draft: undefined, mode: undefined });
      setSavedId(saved.id);
      setDirty(false);
      setNotice(c.saved);
      return saved.id;
    } catch {
      setError(c.errors.network);
      return undefined;
    } finally { setSaving(false); }
  };

  /** 저장 버튼: 저장한 뒤 스튜디오 '내가 만든 캐릭터'로 가서 저장됐다고 알려 준다 (계속 수정·대화하기는 거기서) */
  const saveAndLeave = async () => {
    const id = await save();
    if (id) router.dismissTo(`/studio?saved=${encodeURIComponent(id)}`);
  };

  const previewSheet = () => { const r = customCharacterSchema.safeParse(cleanSheet({ ...sheet, mode, age: Number(ageText) })); return r.success ? r.data : null; };

  const testChat = async () => {
    const id = dirty || !savedId ? await save() : savedId;
    if (id) router.push(`/chat/${id}`);
  };

  const onDelete = () => {
    if (!savedId) return goBack();
    const run = () => { void mine.remove(savedId).then(() => router.replace('/studio')); };
    if (Platform.OS === 'web') { if (globalThis.confirm?.(c.delQ)) run(); return; }
    Alert.alert(c.delQ, undefined, [{ text: c.cancel, style: 'cancel' }, { text: c.del, style: 'destructive', onPress: run }]);
  };

  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(null), 2500); return () => clearTimeout(t); }, [notice]);

  const tabs = (['beginner', 'advanced', 'professional'] as const).filter((k) => creatorOps.modes[k]).map((k) => ({ key: k, label: c.modes[k], sub: c.modeSub[k] }));

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      <View style={[row, styles.header]}>
        <Pressable testID="studio-edit-back" accessibilityRole="button" accessibilityLabel={c.back} onPress={goBack} hitSlop={8} style={styles.iconBtn}>
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={26} color={colors.foreground} />
        </Pressable>
        <Text numberOfLines={1} style={{ flex: 1, color: colors.foreground, fontSize: 17, fontWeight: W.bold, textAlign: 'center' }}>{sheet.name || c.editTitle}</Text>
        <Pressable testID="studio-edit-delete" accessibilityRole="button" accessibilityLabel={c.del} onPress={onDelete} hitSlop={8} style={styles.iconBtn}>
          <Ionicons name="trash-outline" size={21} color={colors.destructive} />
        </Pressable>
      </View>
      <KeyboardAwareScrollViewCompat bottomOffset={90} contentContainerStyle={[styles.wrap, { paddingBottom: insets.bottom + 120 }]}>
        {tabs.length > 1 ? <ModeBadge c={c} x={x} tabs={tabs} value={mode} onChange={(m) => { setMode(m); setDirty(true); }} /> : null}

        {mode === 'beginner' ? (
          <BeginnerPane aiWriter={creatorOps.aiWriter} c={c} sheet={sheet} setSheet={(s, note) => { setSheet(s); setDirty(true); noteRef.current = note; }} set={set} ageText={ageText} setAgeText={(v) => { setAgeText(v); setDirty(true); }}
            worlds={worldChoices} locale={locale} ta={ta} row={row} />
        ) : null}
        {mode === 'advanced' || mode === 'professional' ? <AdvancedPane aiWriter={creatorOps.aiWriter} pro={mode === 'professional'} c={c} x={x} sheet={sheet} set={set} ageText={ageText} setAgeText={(v) => { setAgeText(v); setDirty(true); }} worlds={worldChoices} /> : null}
        {mode === 'professional' ? <ProPane x={x} c={c} sheet={sheet} set={set} savedId={savedId} validate={validate} onRestored={(d) => { setSheet(d); setAgeText(String(d.age)); setDirty(false); }} /> : null}

        {error ? <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 13, marginTop: 14, textAlign: ta }}>{error}</Text> : null}
        <View style={{ marginTop: 12 }}>
          <PublishPanel character={mine.get(savedId)} dirty={dirty} />
        </View>
      </KeyboardAwareScrollViewCompat>
      <View style={[row, styles.bar, { paddingBottom: insets.bottom + 10, backgroundColor: colors.background, borderColor: colors.glassLine }]}>
        <Button testID="studio-preview-open" kind="ghost" icon="chatbubble-ellipses-outline" label={x.preview.open} onPress={() => setPreviewOpen(true)} disabled={saving} style={{ flex: 1 }} />
        <Button testID="studio-save" icon={notice ? 'checkmark' : undefined} label={saving ? c.saving : notice ?? c.save} busy={saving} disabled={!dirty && !!savedId} onPress={() => void saveAndLeave()} style={{ flex: 1 }} />
      </View>
      <PreviewChat open={previewOpen} onClose={() => setPreviewOpen(false)} sheet={previewSheet} onOpenChat={() => { setPreviewOpen(false); void testChat(); }} />
    </View>
  );
}

type PaneProps = {
  c: StudioCopy;
  sheet: SheetDraft;
  set: <K extends keyof CustomCharacter>(k: K, v: CustomCharacter[K] | undefined) => void;
};

function BasicFields({ c, sheet, set, ageText, setAgeText, worlds }: PaneProps & { ageText: string; setAgeText: (v: string) => void; worlds: { id: string; name: string }[] }) {
  const { row } = useDir();
  return (
    <>
      <Choice label={c.gender} value={sheet.gender} onChange={(v) => set('gender', v)} testID="studio-gender" options={[{ value: 'FEMALE', label: c.female }, { value: 'MALE', label: c.male }]} />
      <Field label={c.name} value={sheet.name ?? ''} onChange={(v) => set('name', v)} max={30} testID="studio-name" />
      <View style={[row, { gap: 10 }]}>
        <View style={{ width: 90 }}><Field label={c.age} value={ageText} onChange={(v) => setAgeText(v.replace(/[^0-9]/g, ''))} max={2} numeric testID="studio-age" /></View>
        <View style={{ flex: 1 }}><Field label={c.job} value={sheet.occupation ?? ''} onChange={(v) => set('occupation', v)} max={40} testID="studio-job" /></View>
      </View>
      <Field label={c.personality} value={sheet.personality ?? ''} onChange={(v) => set('personality', v)} max={300} multiline testID="studio-personality" />
      <Field label={c.bio} value={sheet.bio ?? ''} onChange={(v) => set('bio', v)} max={500} multiline testID="studio-bio" />
      <Field label={c.opening} hint={c.openingHint} value={sheet.openingLine ?? ''} onChange={(v) => set('openingLine', v)} max={400} multiline testID="studio-opening" />
      <Label>{c.world}</Label>
      <View style={[row, { flexWrap: 'wrap', gap: 8 }]}>
        <Chip testID="studio-world-none" label={c.none} selected={!sheet.worldId} onPress={() => set('worldId', undefined)} />
        {worlds.map((w) => <Chip key={w.id} testID={`studio-world-${w.id}`} label={w.name} selected={sheet.worldId === w.id} onPress={() => set('worldId', w.id)} />)}
      </View>
    </>
  );
}

const MODE_ICON: Record<CreatorMode, keyof typeof Ionicons.glyphMap> = { beginner: 'sparkles', advanced: 'options', professional: 'git-network' };

/** 지금 편집 모드 (위쪽 탭 대신 작은 배지). 누르면 모드를 바꿀 수 있다 — 내용은 그대로 */
function ModeBadge({ c, x, tabs, value, onChange }: { c: StudioCopy; x: StudioCopyX; tabs: { key: CreatorMode; label: string; sub: string }[]; value: CreatorMode; onChange: (m: CreatorMode) => void }) {
  const colors = useColors();
  const { row, ta } = useDir();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable testID="studio-mode-badge" accessibilityRole="button" accessibilityLabel={`${c.modes[value]} · ${x.flow.modeChange}`} onPress={() => setOpen(true)}
        style={[row, styles.badge, { borderColor: colors.glassLine, backgroundColor: colors.glass }]}>
        <Ionicons name={MODE_ICON[value]} size={13} color={colors.accent} />
        <Text style={{ color: colors.secondaryForeground, fontSize: 12, fontWeight: W.semibold }}>{c.modes[value]}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>· {x.flow.modeChange}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.modeBackdrop} onPress={() => setOpen(false)}>
          <Pressable style={[styles.modeSheet, { backgroundColor: colors.card, borderColor: colors.glassLine }]} onPress={() => undefined}>
            <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: W.bold, textAlign: ta }}>{x.flow.modeChange}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 12, marginBottom: 4, textAlign: ta }}>{c.syncedNote}</Text>
            {tabs.map((t) => {
              const on = t.key === value;
              return (
                <Pressable key={t.key} testID={`studio-mode-switch-${t.key}`} accessibilityRole="radio" accessibilityState={{ checked: on }}
                  onPress={() => { onChange(t.key); setOpen(false); }}
                  style={[row, styles.modeRow, { borderColor: on ? colors.primary : colors.glassLine, backgroundColor: on ? colors.primarySoft : colors.glass }]}>
                  <Ionicons name={MODE_ICON[t.key]} size={18} color={colors.accent} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: W.bold, textAlign: ta }}>{t.label}</Text>
                    <Text style={{ color: colors.mutedForeground, fontSize: 12, textAlign: ta }}>{t.sub}</Text>
                  </View>
                  {on ? <Ionicons name="checkmark-circle" size={20} color={colors.primary} /> : null}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

/** 캐릭터 카드: 외모 이미지가 있으면 배경으로, 없으면 그라데이션 + 이름 첫 글자 */
function HeroCard({ sheet, ageText }: { sheet: SheetDraft; ageText: string }) {
  const { ta, row } = useDir();
  const opening = sheet.tagline || sheet.openingLine;
  return (
    <View testID="studio-hero-card" style={styles.hero}>
      {sheet.imageUrl ? (
        <Image source={{ uri: mediaUri(sheet.imageUrl) }} contentFit="cover" contentPosition="top" style={StyleSheet.absoluteFill} />
      ) : (
        <>
          <LinearGradient colors={['#7c3aed', '#c026d3', '#f2547f']} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <Text style={styles.heroInitial}>{(sheet.name ?? '').slice(0, 1)}</Text>
        </>
      )}
      <LinearGradient colors={['rgba(10,6,14,0)', 'rgba(10,6,14,0.55)', 'rgba(10,6,14,0.92)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
      <View style={{ padding: 16 }}>
        <Text style={{ color: '#fff', fontSize: 22, fontWeight: W.bold, textAlign: ta }}>{sheet.name}{ageText ? <Text style={{ fontSize: 16, color: 'rgba(255,255,255,0.75)' }}>  {ageText}</Text> : null}</Text>
        {sheet.occupation ? <Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 13, marginTop: 2, textAlign: ta }}>{sheet.occupation}</Text> : null}
        {opening ? <View style={styles.heroQuote}><Text numberOfLines={3} style={{ color: '#fff', fontSize: 13.5, lineHeight: 19 }}>{opening}</Text></View> : null}
        {sheet.tags?.length ? (
          <View style={[row, { flexWrap: 'wrap', gap: 5, marginTop: 10 }]}>
            {sheet.tags.map((t) => <View key={t} style={styles.heroTag}><Text style={{ color: '#fff', fontSize: 11.5, fontWeight: W.semibold }}>#{t}</Text></View>)}
          </View>
        ) : null}
        {sheet.scenarios?.length ? (
          <View style={[row, { alignItems: 'center', gap: 5, marginTop: 10 }]}>
            <Ionicons name="book-outline" size={13} color="rgba(255,255,255,0.7)" />
            <Text numberOfLines={1} style={{ flex: 1, color: 'rgba(255,255,255,0.7)', fontSize: 12, textAlign: ta }}>{sheet.scenarios.map((s) => s.title).filter(Boolean).join(' · ')}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function BeginnerPane(props: PaneProps & { aiWriter: boolean; setSheet: (s: SheetDraft, note: string) => void; ageText: string; setAgeText: (v: string) => void; worlds: { id: string; name: string }[]; locale: string; ta: 'left' | 'right'; row: object }) {
  const { c, sheet, set, setSheet, ageText, locale, ta } = props;
  const colors = useColors();
  const { row } = useDir();
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ text: string; look: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runEdit = async (text: string) => {
    const parsed = customCharacterSchema.safeParse(cleanSheet({ ...sheet, age: Number(ageText) }));
    if (!parsed.success || busy) { setError(c.need); return; }
    setBusy(true); setError(null); setResult(null);
    try {
      const out = await aiEdit(parsed.data, text, locale);
      setSheet({ ...out.data }, `AI: ${text}`.slice(0, 80));
      setResult({ text: out.summary || c.aiEditDone, look: out.lookChanged && !!sheet.imageUrl });
      setRequest('');
    } catch (e) {
      setError(c.errors[e instanceof StudioBlocked ? e.reason : 'failed']);
    } finally { setBusy(false); }
  };

  return (
    <View style={{ gap: 12, marginTop: 14 }}>
      {sheet.name ? <HeroCard sheet={sheet} ageText={ageText} /> : null}


      <Section title={c.look} defaultOpen={!sheet.imageUrl} testID="studio-sec-look" icon="color-palette" tint="#ff8fb0">
        <AiLookMaker gender={sheet.gender ?? 'FEMALE'} prompt={sheet.lookPrompt ?? ''} onPromptChange={(v) => set('lookPrompt', v)} imageUrl={sheet.imageUrl} onImage={(u) => set('imageUrl', u)} />
      </Section>
      <Section title={c.basics} defaultOpen={!sheet.name} testID="studio-sec-basics" icon="person" tint="#5cc8ff">
        <BasicFields {...props} />
      </Section>

      {props.aiWriter ? <View testID="studio-ai-edit-card" style={[styles.preview, styles.aiCard, { backgroundColor: colors.card, borderColor: colors.primaryLine }]}>
        <LinearGradient pointerEvents="none" colors={['rgba(124,58,237,0.22)', 'rgba(242,84,127,0.06)', 'rgba(0,0,0,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <Ionicons pointerEvents="none" name="color-wand" size={110} color="#c084fc" style={styles.aiCardArt} />
        <View style={[row, { alignItems: 'center', gap: 10 }]}>
          <LinearGradient colors={['#7c3aed', '#f2547f']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.aiCardIcon}>
            <Ionicons name="sparkles" size={17} color="#fff" />
          </LinearGradient>
          <Text style={{ flex: 1, color: colors.foreground, fontSize: 15, fontWeight: W.bold, textAlign: ta }}>{c.aiEdit}</Text>
        </View>
        <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 17, marginTop: 6, textAlign: ta }}>{c.aiEditSub}</Text>
        <Field value={request} onChange={setRequest} max={200} placeholder={c.aiEditPh} testID="studio-ai-edit" />
        <View style={[row, { alignItems: 'center', gap: 5, marginTop: 8 }]}>
          <Ionicons name="bulb-outline" size={14} color={colors.accent} />
          <Text style={{ color: colors.accent, fontSize: 12, fontWeight: W.semibold }}>{c.exampleLabel}</Text>
        </View>
        <View style={[row, { flexWrap: 'wrap', gap: 6, marginTop: 6 }]}>
          {c.aiEditExamples.map((ex, i) => <Chip key={i} testID={`studio-ai-edit-example-${i}`} label={ex} onPress={() => setRequest(ex)} />)}
        </View>
        <Button testID="studio-ai-edit-run" icon="sparkles" label={busy ? c.aiEditing : c.aiEditRun} busy={busy} disabled={request.trim().length < 2} onPress={() => void runEdit(request.trim())} style={{ marginTop: 12 }} />
        {result ? <Text style={{ color: colors.accent, fontSize: 13, marginTop: 10, textAlign: ta }}>✓ {result.text}</Text> : null}
        {result?.look ? <Text style={{ color: colors.destructive, fontSize: 12.5, marginTop: 4, textAlign: ta }}>{c.lookChanged}</Text> : null}
        {error ? <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 13, marginTop: 8, textAlign: ta }}>{error}</Text> : null}
      </View> : null}
    </View>
  );
}

/** AI로 에피소드 플롯 짜기: 흐름 한 줄 + 화 수 → 1화~N화 이야기·끝나는 조건·갈래·상태 값 (캐릭터 설정은 그대로) */
function PlotCard({ x, c, sheet, ageText, apply }: { x: StudioCopyX; c: StudioCopy; sheet: SheetDraft; ageText: string; apply: (d: CustomCharacter) => void }) {
  const colors = useColors();
  const { ta, row } = useDir();
  const { locale } = useLocale();
  const t = x.plot;
  const [request, setRequest] = useState('');
  const [episodes, setEpisodes] = useState(3);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    const parsed = customCharacterSchema.safeParse(cleanSheet({ ...sheet, age: Number(ageText) }));
    if (!parsed.success) { setError(c.need); return; }
    if (busy || request.trim().length < 2) return;
    setBusy(true); setError(null); setDone(null);
    try {
      const out = await aiPlot(parsed.data, request.trim(), episodes, locale);
      apply(out.data);
      setDone(out.summary ? `${out.summary} · ${t.done}` : t.done);
    } catch (e) {
      setError(c.errors[e instanceof StudioBlocked ? e.reason : 'failed']);
    } finally { setBusy(false); }
  };
  return (
    <View testID="studio-plot-card" style={[styles.plotCard, { borderColor: colors.primaryLine, backgroundColor: colors.card }]}>
      <LinearGradient pointerEvents="none" colors={['rgba(192,132,252,0.2)', 'rgba(192,132,252,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Ionicons pointerEvents="none" name="git-network-outline" size={96} color="#c084fc" style={styles.plotArt} />
      <View style={[row, { alignItems: 'center', gap: 8 }]}>
        <LinearGradient colors={['#7c3aed', '#c084fc']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.aiCardIcon}>
          <Ionicons name="git-branch" size={16} color="#fff" />
        </LinearGradient>
        <Text style={{ flex: 1, color: colors.foreground, fontSize: 14.5, fontWeight: W.bold, textAlign: ta }}>{t.title}</Text>
      </View>
      <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 17, marginTop: 6, textAlign: ta }}>{t.sub}</Text>
      <Field value={request} onChange={setRequest} max={300} multiline placeholder={t.ph} testID="studio-plot-request" />
      <Choice label={t.episodes} value={String(episodes)} onChange={(v) => setEpisodes(Number(v))} testID="studio-plot-episodes"
        options={[2, 3, 4, 5].map((n) => ({ value: String(n), label: x.ep.episode(n) }))} />
      {(sheet.scenarios?.length ?? 0) > 0 ? <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 6, textAlign: ta }}>{t.replace}</Text> : null}
      <Button testID="studio-plot-run" icon="git-branch" label={busy ? t.running : t.run} busy={busy} disabled={request.trim().length < 2} onPress={() => void run()} style={{ marginTop: 10 }} />
      {done ? <Text testID="studio-plot-done" style={{ color: colors.accent, fontSize: 12.5, marginTop: 8, textAlign: ta }}>✓ {done}</Text> : null}
      {error ? <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 12.5, marginTop: 8, textAlign: ta }}>{error}</Text> : null}
    </View>
  );
}

function AdvancedPane(props: PaneProps & { aiWriter?: boolean; pro?: boolean; x: StudioCopyX; ageText: string; setAgeText: (v: string) => void; worlds: { id: string; name: string }[] }) {
  const { c, x, sheet, set } = props;
  const colors = useColors();
  const { ta } = useDir();
  const f = c.f;
  const text = (k: keyof CustomCharacter, label: string, max: number, multiline = false, hint?: string) => (
    <Field label={label} hint={hint} value={(sheet[k] as string | undefined) ?? ''} onChange={(v) => set(k, v as never)} max={max} multiline={multiline} testID={`studio-${k}`} />
  );
  const style = sheet.style ?? {};
  const setStyle = (patch: Partial<NonNullable<CustomCharacter['style']>>) => set('style', { ...style, ...patch });
  const traits = sheet.traits ?? {};
  const scenarios = sheet.scenarios ?? [];
  const setScenario = (i: number, patch: Partial<CreatorScenario>) => set('scenarios', scenarios.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const moveScenario = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= scenarios.length) return; const n = [...scenarios]; [n[i], n[j]] = [n[j]!, n[i]!]; set('scenarios', n); };
  const cast = sheet.cast ?? [];
  const setCast = (i: number, patch: Partial<CreatorCast>) => set('cast', cast.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  const moveCast = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= cast.length) return; const n = [...cast]; [n[i], n[j]] = [n[j]!, n[i]!]; set('cast', n); };
  const vars = sheet.variables ?? [];

  return (
    <View style={{ gap: 12, marginTop: 14 }}>
      <Section title={c.sections.identity} defaultOpen testID="studio-sec-identity" icon="id-card" tint="#5cc8ff">
        <BasicFields {...props} />
        {text('nickname', f.nickname, 30)}
        {text('nationality', f.nationality, 30)}
      </Section>
      <Section title={c.sections.looks} testID="studio-sec-looks" icon="shirt" tint="#ff8fb0">
        <AiLookMaker gender={sheet.gender ?? 'FEMALE'} prompt={sheet.lookPrompt ?? ''} onPromptChange={(v) => set('lookPrompt', v)} imageUrl={sheet.imageUrl} onImage={(u) => set('imageUrl', u)} />
        {text('outfit', f.outfit, 200, true)}
      </Section>
      <Section title={c.sections.character} defaultOpen={props.pro} testID="studio-sec-character" icon="heart" tint="#f472b6">
        {text('likes', f.likes, 200, true)}
        {text('dislikes', f.dislikes, 200, true)}
        {text('habits', f.habits, 200, true)}
        {text('values', f.values, 200, true)}
      </Section>
      <Section title={c.sections.past} testID="studio-sec-past" icon="time" tint="#a78bfa">
        {text('backstory', f.backstory, 600, true)}
        {text('secret', f.secret, 300, true, f.secretHint)}
      </Section>
      <Section title={c.sections.voice} defaultOpen={props.pro} testID="studio-sec-voice" icon="mic" tint="#34d399">
        {text('relationship', f.relationship, 200, true)}
        {text('speechStyle', f.speechStyle, 200, true)}
        <ListField label={f.sampleLines} items={sheet.sampleLines ?? []} onChange={(v) => set('sampleLines', v)} count={5} max={150} addLabel={c.addLine} testID="studio-samples" />
        <ListField label={f.neverDo} items={sheet.neverDo ?? []} onChange={(v) => set('neverDo', v)} count={5} max={120} addLabel={c.addLine} testID="studio-never" />
      </Section>
      <Section title={x.cast.title} sub={x.cast.sub} testID="studio-sec-cast" icon="people" tint="#fbbf24">
        {cast.map((m, i) => (
          <View key={m.id} style={[styles.item, { borderColor: colors.glassLine }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ flex: 1, color: colors.foreground, fontWeight: W.bold, fontSize: 14, textAlign: ta }}>{i + 1}. {m.name || x.cast.name}</Text>
              <Reorder i={i} n={cast.length} move={moveCast} up={x.cast.up} down={x.cast.down} testID={`studio-cast-${i}`} />
              <Pressable accessibilityRole="button" accessibilityLabel={x.cast.remove} testID={`studio-cast-remove-${i}`} onPress={() => set('cast', cast.filter((_, j) => j !== i))} hitSlop={6}><Ionicons name="trash-outline" size={17} color={colors.mutedForeground} /></Pressable>
            </View>
            <Choice label={c.gender} value={m.gender} onChange={(v) => setCast(i, { gender: v })} options={[{ value: 'FEMALE', label: c.female }, { value: 'MALE', label: c.male }]} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Field label={x.cast.name} value={m.name} onChange={(v) => setCast(i, { name: v })} max={30} testID={`studio-cast-name-${i}`} /></View>
              <View style={{ width: 90 }}><Field label={c.age} value={m.age ? String(m.age) : ''} onChange={(v) => setCast(i, { age: Number(v.replace(/[^0-9]/g, '')) || 0 })} max={3} numeric testID={`studio-cast-age-${i}`} /></View>
            </View>
            <Field label={x.cast.role} placeholder={x.cast.rolePh} value={m.role} onChange={(v) => setCast(i, { role: v })} max={120} testID={`studio-cast-role-${i}`} />
            <Field label={x.cast.personality} value={m.personality} onChange={(v) => setCast(i, { personality: v })} max={200} multiline testID={`studio-cast-personality-${i}`} />
            <Field label={x.cast.speech} value={m.speechStyle ?? ''} onChange={(v) => setCast(i, { speechStyle: v })} max={120} />
          </View>
        ))}
        {cast.length < 3 ? <Button kind="ghost" icon="person-add-outline" label={x.cast.add} testID="studio-cast-add" onPress={() => set('cast', [...cast, { id: uniqueId(`cast-${cast.length + 1}`, cast.map((m) => m.id)), name: '', gender: 'FEMALE', age: 0, role: '', personality: '' }])} style={{ marginTop: 10 }} /> : null}
      </Section>
      <Section title={c.sections.tendency} sub={c.traitNote} testID="studio-sec-tendency" icon="pulse" tint="#f87171">
        {CREATOR_TRAITS.map((k) => <Levels key={k} labels={c.traits[k]} value={traits[k]} onChange={(v) => set('traits', { ...traits, [k]: v })} testID={`studio-trait-${k}`} />)}
      </Section>
      <Section title={c.sections.output} testID="studio-sec-output" icon="text" tint="#60a5fa">
        <Choice label={c.style.narration} value={style.narration ?? 'story'} onChange={(v) => setStyle({ narration: v })} testID="studio-style-narration" options={[{ value: 'story', label: c.style.story }, { value: 'chat', label: c.style.chat }]} />
        <Choice label={c.style.speech} value={style.speech ?? 'auto'} onChange={(v) => setStyle({ speech: v })} testID="studio-style-speech" options={[{ value: 'auto', label: c.style.auto }, { value: 'formal', label: c.style.formal }, { value: 'casual', label: c.style.casual }]} />
        <Choice label={c.style.length} value={style.length ?? 'medium'} onChange={(v) => setStyle({ length: v })} testID="studio-style-length" options={[{ value: 'short', label: c.style.short }, { value: 'medium', label: c.style.medium }, { value: 'long', label: c.style.long }]} />
        {(style.narration ?? 'story') === 'story' ? <Choice label={c.style.pov} value={style.pov ?? 'third'} onChange={(v) => setStyle({ pov: v })} testID="studio-style-pov" options={[{ value: 'third', label: c.style.third }, { value: 'first', label: c.style.first }]} /> : null}
        <Choice label={c.style.emoji} value={style.emoji ?? false} onChange={(v) => setStyle({ emoji: v })} testID="studio-style-emoji" options={[{ value: true, label: c.style.on }, { value: false, label: c.style.off }]} />
        <Choice label={x.choices.label} value={style.choices ?? false} onChange={(v) => setStyle({ choices: v || undefined })} testID="studio-style-choices" options={[{ value: false, label: c.style.off }, { value: true, label: c.style.on }]} />
        <Text style={{ color: colors.mutedForeground, fontSize: 11.5, marginTop: 4, textAlign: ta }}>{x.choices.hint}</Text>
      </Section>
      <Section title={c.sections.stories} sub={c.story.hint} defaultOpen={props.pro} testID="studio-sec-stories" icon="book" tint="#c084fc">
        {props.aiWriter ? <PlotCard x={x} c={c} sheet={sheet} ageText={props.ageText} apply={(d) => { set('variables', d.variables); set('scenarios', d.scenarios); set('episodic', true); }} /> : null}
        <Choice label={x.ep.mode} value={sheet.episodic ?? false} onChange={(v) => set('episodic', v || undefined)} testID="studio-episodic"
          options={[{ value: false, label: c.style.off }, { value: true, label: c.style.on }]} />
        <Text style={{ color: colors.mutedForeground, fontSize: 11.5, lineHeight: 16, marginTop: 4, textAlign: ta }}>{x.ep.modeHint}</Text>
        {sheet.episodic && scenarios.length > 1 ? <StoryFlow x={x} stories={scenarios} vars={vars} /> : null}
        {scenarios.map((s, i) => (
          <View key={s.id} style={[styles.item, { borderColor: colors.glassLine }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ flex: 1, color: colors.foreground, fontWeight: W.bold, fontSize: 14, textAlign: ta }}>{sheet.episodic ? x.ep.episode(i + 1) : `${i + 1}.`} {s.title || c.story.title}</Text>
              <Reorder i={i} n={scenarios.length} move={moveScenario} up={x.order.up} down={x.order.down} testID={`studio-story-${i}`} />
              <Pressable accessibilityRole="button" accessibilityLabel={c.remove} onPress={() => set('scenarios', scenarios.filter((_, j) => j !== i))} hitSlop={6}><Ionicons name="trash-outline" size={17} color={colors.mutedForeground} /></Pressable>
            </View>
            <Field label={c.story.title} value={s.title} onChange={(v) => setScenario(i, { title: v })} max={40} />
            <Field label={c.story.genre} value={s.genre ?? ''} onChange={(v) => setScenario(i, { genre: v })} max={40} />
            <Field label={c.story.setting} value={s.setting} onChange={(v) => setScenario(i, { setting: v })} max={400} multiline />
            <Field label={c.story.userRole} value={s.userRole ?? ''} onChange={(v) => setScenario(i, { userRole: v })} max={120} />
            <Field label={c.story.opening} hint={c.openingHint} value={s.opening ?? ''} onChange={(v) => setScenario(i, { opening: v })} max={400} multiline />
            <Field label={c.story.ending} value={s.ending ?? ''} onChange={(v) => setScenario(i, { ending: v })} max={160} />
            {sheet.episodic ? <EndWhenEditor x={x} vars={vars} value={s.endWhen} onChange={(v) => setScenario(i, { endWhen: v })} testID={`studio-story-end-${i}`} /> : null}
            {sheet.episodic && scenarios.length > 1 && i < scenarios.length - 1 ? <>
              <Choice label={x.ep.final} value={s.final ?? false} onChange={(v) => setScenario(i, { final: v || undefined, ...(v ? { branches: undefined } : {}) })} testID={`studio-story-final-${i}`}
                options={[{ value: false, label: c.style.off }, { value: true, label: c.style.on }]} />
              <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 3, textAlign: ta }}>{x.ep.finalHint}</Text>
            </> : null}
            {sheet.episodic && scenarios.length > 1 && !s.final ? <BranchEditor x={x} vars={vars} stories={scenarios} self={s.id} value={s.branches ?? []} onChange={(v) => setScenario(i, { branches: v.length ? v : undefined })} testID={`studio-story-branch-${i}`} /> : null}
            <Label>{x.cover.title}</Label>
            <AiLookMaker gender={sheet.gender ?? 'FEMALE'} imageOnly testPrefix={`studio-cover-${i}`} placeholder={x.cover.ph} prompt={s.coverPrompt ?? ''} onPromptChange={(v) => setScenario(i, { coverPrompt: v })} imageUrl={s.coverUrl} onImage={(u) => setScenario(i, { coverUrl: u })} />
          </View>
        ))}
        {scenarios.length < 5 ? <Button kind="ghost" icon="add" label={c.story.add} testID="studio-story-add" onPress={() => set('scenarios', [...scenarios, { id: uniqueId(`story-${scenarios.length + 1}`, scenarios.map((s) => s.id)), title: '', setting: '' }])} style={{ marginTop: 10 }} /> : null}
      </Section>
      <Section title={c.sections.listing} testID="studio-sec-listing" icon="pricetags" tint="#fbbf24">
        {text('tagline', f.tagline, 80)}
        <ListField label={f.tags} items={sheet.tags ?? []} onChange={(v) => set('tags', v)} count={8} max={20} addLabel={c.addLine} testID="studio-tags" />
      </Section>
    </View>
  );
}

function Reorder({ i, n, move, up, down, testID }: { i: number; n: number; move: (i: number, d: -1 | 1) => void; up: string; down: string; testID: string }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      <Pressable testID={`${testID}-up`} accessibilityRole="button" accessibilityLabel={up} disabled={i === 0} onPress={() => move(i, -1)} hitSlop={4} style={{ padding: 4, opacity: i === 0 ? 0.3 : 1 }}><Ionicons name="arrow-up" size={16} color={colors.foreground} /></Pressable>
      <Pressable testID={`${testID}-down`} accessibilityRole="button" accessibilityLabel={down} disabled={i === n - 1} onPress={() => move(i, 1)} hitSlop={4} style={{ padding: 4, opacity: i === n - 1 ? 0.3 : 1 }}><Ionicons name="arrow-down" size={16} color={colors.foreground} /></Pressable>
    </View>
  );
}

/** 에피소드 종료 조건: 없음 / 내 메시지 수 / 변수 값 / 키워드 */
function EndWhenEditor({ x, vars, value, onChange, testID }: { x: StudioCopyX; vars: CreatorVariable[]; value?: CreatorEpisodeEnd; onChange: (v: CreatorEpisodeEnd | undefined) => void; testID: string }) {
  const colors = useColors();
  const { row, ta } = useDir();
  const num = (v: string, lo: number, hi: number) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo; };
  const kind = value?.kind ?? 'none';
  return (
    <View testID={testID}>
      <Choice label={x.ep.end} value={kind} testID={`${testID}-kind`}
        onChange={(k) => onChange(k === 'none' ? undefined : k === 'turns' ? { kind: 'turns', count: 10 } : k === 'variable' ? (vars[0] ? { kind: 'variable', key: vars[0].key, op: 'gte', value: 50 } : undefined) : { kind: 'keyword', keyword: '' })}
        options={[{ value: 'none', label: x.ep.none }, { value: 'turns', label: x.ep.turns }, { value: 'variable', label: x.ep.variable }, { value: 'keyword', label: x.ep.keyword }]} />
      {value?.kind === 'turns' ? <Field label={x.ep.count} value={String(value.count)} onChange={(v) => onChange({ kind: 'turns', count: num(v, 1, 200) })} max={3} numeric /> : null}
      {value?.kind === 'keyword' ? <Field label={x.ep.keyword} value={value.keyword} onChange={(v) => onChange({ kind: 'keyword', keyword: v })} max={30} /> : null}
      {kind === 'variable' && !vars.length ? <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 6, textAlign: ta }}>{x.ep.noVars}</Text> : null}
      {value?.kind === 'variable' ? (
        <>
          <View style={[row, { flexWrap: 'wrap', gap: 6, marginTop: 8 }]}>
            {vars.map((v) => <Chip key={v.key} label={v.label || v.key} selected={value.key === v.key} onPress={() => onChange({ ...value, key: v.key })} />)}
          </View>
          <View style={[row, { gap: 8, alignItems: 'flex-end' }]}>
            <View style={{ flex: 1 }}><Choice label="" value={value.op} onChange={(op) => onChange({ ...value, op })} options={[{ value: 'gte', label: '≥' }, { value: 'lte', label: '≤' }]} /></View>
            <View style={{ flex: 1 }}><Field value={String(value.value)} onChange={(v) => onChange({ ...value, value: num(v, -9999, 9999) })} max={5} numeric /></View>
          </View>
        </>
      ) : null}
    </View>
  );
}

/** 이야기 흐름(노드): 각 화에서 어느 화로 가는지 한눈에 */
function StoryFlow({ x, stories, vars }: { x: StudioCopyX; stories: CreatorScenario[]; vars: CreatorVariable[] }) {
  const colors = useColors();
  const { row, ta } = useDir();
  const label = (id: string) => { const i = stories.findIndex((s) => s.id === id); return i < 0 ? '?' : `${x.ep.episode(i + 1)} ${stories[i]!.title || ''}`.trim(); };
  const cond = (b: CreatorBranch) => (b.when ? `${vars.find((v) => v.key === b.when!.key)?.label || b.when.key} ${b.when.op === 'gte' ? '≥' : '≤'} ${b.when.value}` : x.ep.always);
  return (
    <View testID="studio-story-flow" style={[styles.item, { borderColor: colors.primaryLine, gap: 8 }]}>
      <Text style={{ color: colors.foreground, fontSize: 13.5, fontWeight: W.bold, textAlign: ta }}>{x.ep.flow}</Text>
      {stories.map((s, i) => {
        const branches = s.branches ?? [];
        const linear = nextStoryId(stories, s.id, {});
        return (
          <View key={s.id} style={{ gap: 3 }}>
            <View style={[row, { alignItems: 'center', gap: 6 }]}>
              <View style={[styles.node, { backgroundColor: colors.primary }]}><Text style={{ color: colors.primaryForeground, fontSize: 11, fontWeight: W.bold }}>{i + 1}</Text></View>
              <Text numberOfLines={1} style={{ flex: 1, color: colors.foreground, fontSize: 13, fontWeight: W.semibold, textAlign: ta }}>{s.title || x.ep.episode(i + 1)}</Text>
            </View>
            {s.final ? <Text style={{ color: colors.mutedForeground, fontSize: 12, marginStart: 28, textAlign: ta }}>↳ 🏁 {x.ep.ending}</Text> : branches.length ? branches.map((b, j) => (
              <Text key={j} style={{ color: colors.secondaryForeground, fontSize: 12, marginStart: 28, textAlign: ta }}>↳ {cond(b)} → {label(b.to)}</Text>
            )) : (
              <Text style={{ color: colors.mutedForeground, fontSize: 12, marginStart: 28, textAlign: ta }}>↳ {linear ? `${x.ep.linear} → ${label(linear)}` : `🏁 ${x.ep.ending}`}</Text>
            )}
            {!s.final && branches.length && !branches.some((b) => !b.when) ? <Text style={{ color: colors.mutedForeground, fontSize: 12, marginStart: 28, textAlign: ta }}>↳ {x.ep.always} → 🏁 {x.ep.ending}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

/** 다음 화 갈래: [조건: 그 외 | 변수 ≥/≤ 값] → [다음 화] (최대 3개) */
function BranchEditor({ x, vars, stories, self, value, onChange, testID }: { x: StudioCopyX; vars: CreatorVariable[]; stories: CreatorScenario[]; self: string; value: CreatorBranch[]; onChange: (v: CreatorBranch[]) => void; testID: string }) {
  const colors = useColors();
  const { row, ta } = useDir();
  const num = (v: string) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.max(-9999, Math.min(9999, n)) : 0; };
  const targets = stories.filter((s) => s.id !== self);
  const set = (i: number, b: CreatorBranch) => onChange(value.map((y, j) => (j === i ? b : y)));
  return (
    <View testID={testID} style={{ marginTop: 10 }}>
      <Label>{x.ep.branches}</Label>
      <Text style={{ color: colors.mutedForeground, fontSize: 11.5, lineHeight: 16, textAlign: ta }}>{x.ep.branchHint}</Text>
      {value.map((b, i) => (
        <View key={i} style={[styles.branch, { borderColor: colors.glassLine }]}>
          <View style={[row, { flexWrap: 'wrap', gap: 6 }]}>
            <Chip label={x.ep.always} selected={!b.when} onPress={() => set(i, { to: b.to })} />
            {vars.map((v) => <Chip key={v.key} label={v.label || v.key} selected={b.when?.key === v.key} onPress={() => set(i, { ...b, when: { key: v.key, op: b.when?.op ?? 'gte', value: b.when?.value ?? 50 } })} />)}
          </View>
          {b.when ? (
            <View style={[row, { gap: 8, alignItems: 'flex-end' }]}>
              <View style={{ flex: 1 }}><Choice label="" value={b.when.op} onChange={(op) => set(i, { ...b, when: { ...b.when!, op } })} options={[{ value: 'gte', label: '≥' }, { value: 'lte', label: '≤' }]} /></View>
              <View style={{ flex: 1 }}><Field value={String(b.when.value)} onChange={(v) => set(i, { ...b, when: { ...b.when!, value: num(v) } })} max={5} numeric /></View>
            </View>
          ) : null}
          <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 8, textAlign: ta }}>→ {x.ep.to}</Text>
          <View style={[row, { flexWrap: 'wrap', gap: 6, marginTop: 4 }]}>
            {targets.map((t) => <Chip key={t.id} label={`${x.ep.episode(stories.indexOf(t) + 1)} ${t.title}`.trim()} selected={b.to === t.id} onPress={() => set(i, { ...b, to: t.id })} />)}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={x.cast.remove} onPress={() => onChange(value.filter((_, j) => j !== i))} hitSlop={6} style={{ alignSelf: 'flex-end', marginTop: 6 }}>
            <Ionicons name="trash-outline" size={16} color={colors.mutedForeground} />
          </Pressable>
        </View>
      ))}
      {value.length < 3 && targets.length ? <Button kind="ghost" icon="git-branch-outline" label={x.ep.addBranch} testID={`${testID}-add`} onPress={() => onChange([...value, { to: targets[0]!.id }])} style={{ marginTop: 8, height: 38 }} /> : null}
    </View>
  );
}

function ProPane({ x, c, sheet, set, savedId, validate, onRestored }: PaneProps & { x: StudioCopyX; savedId?: string; validate: () => CustomCharacter | null; onRestored: (d: CustomCharacter) => void }) {
  const colors = useColors();
  const { ta, row } = useDir();
  const p = c.pro;
  const lore = sheet.keywordBook ?? [];
  const vars = sheet.variables ?? [];
  const events = sheet.events ?? [];
  const [copied, setCopied] = useState(false);
  const setLore = (i: number, patch: Partial<CreatorLore>) => set('keywordBook', lore.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setVar = (i: number, patch: Partial<CreatorVariable>) => set('variables', vars.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setEvent = (i: number, patch: Partial<CreatorEvent>) => set('events', events.map((x, j) => (j === i ? { ...x, ...patch } as CreatorEvent : x)));
  const num = (v: string) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.max(-9999, Math.min(9999, n)) : 0; };

  const doExport = async () => {
    const data = validate();
    if (!data) return;
    const json = exportCard(data);
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) await navigator.clipboard.writeText(json).catch(() => undefined);
    else await Share.share({ message: json }).catch(() => undefined);
    setCopied(true);
  };

  return (
    <View style={{ gap: 12, marginTop: 14 }}>
      <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 17, textAlign: ta }}>{p.limits}</Text>
      <Section title={p.lore} sub={p.loreHint} defaultOpen testID="studio-sec-lore" icon="library" tint="#a78bfa">
        {lore.map((e, i) => (
          <View key={i} style={[styles.item, { borderColor: colors.glassLine }]}>
            <Field label={p.keys} placeholder={p.keysPh} value={e.keys.join(', ')} onChange={(v) => setLore(i, { keys: v.split(/[,，、]/).map((k) => k.trimStart()).slice(0, 5) })} max={160} testID={`studio-lore-keys-${i}`} />
            <Field label={p.content} value={e.content} onChange={(v) => setLore(i, { content: v })} max={400} multiline testID={`studio-lore-content-${i}`} />
            <Button kind="danger" label={c.remove} onPress={() => set('keywordBook', lore.filter((_, j) => j !== i))} style={{ marginTop: 8, height: 38 }} />
          </View>
        ))}
        {lore.length < 20 ? <Button kind="ghost" icon="add" label={p.addLore} testID="studio-lore-add" onPress={() => set('keywordBook', [...lore, { keys: [], content: '' }])} style={{ marginTop: 10 }} /> : null}
      </Section>

      <Section title={p.vars} sub={p.varsHint} defaultOpen testID="studio-sec-vars" icon="stats-chart" tint="#34d399">
        {vars.map((v, i) => (
          <View key={i} style={[styles.item, { borderColor: colors.glassLine }]}>
            <View style={[row, { gap: 8 }]}>
              <Field compact label={p.varLabel} value={v.label} onChange={(x) => setVar(i, { label: x, ...(v.key ? {} : { key: uniqueId(x.normalize('NFKD').replace(/[^\x00-\x7f]/g, '') || `var-${i + 1}`, vars.map((y) => y.key)) }) })} max={20} testID={`studio-var-label-${i}`} />
              <Field compact label={p.varKey} value={v.key} onChange={(x) => setVar(i, { key: slug(x) })} max={24} testID={`studio-var-key-${i}`} />
            </View>
            <View style={[row, { gap: 8 }]}>
              <Field compact label={p.init} value={String(v.initial)} onChange={(x) => setVar(i, { initial: num(x) })} max={5} numeric />
              <Field compact label={p.min} value={String(v.min)} onChange={(x) => setVar(i, { min: num(x) })} max={5} numeric />
              <Field compact label={p.max} value={String(v.max)} onChange={(x) => setVar(i, { max: num(x) })} max={5} numeric />
            </View>
            {(v.rules ?? []).map((r, ri) => (
              <View key={ri} style={[row, { gap: 8, alignItems: 'flex-end' }]}>
                <View style={{ flex: 3 }}><Field label={p.rule} placeholder={p.rulePh} value={r.keywords.join(', ')} onChange={(x) => setVar(i, { rules: (v.rules ?? []).map((y, k) => (k === ri ? { ...y, keywords: x.split(/[,，、]/).map((w) => w.trimStart()).slice(0, 6) } : y)) })} max={180} /></View>
                <View style={{ flex: 1 }}><Field label={p.delta} value={String(r.delta)} onChange={(x) => setVar(i, { rules: (v.rules ?? []).map((y, k) => (k === ri ? { ...y, delta: Math.max(-100, Math.min(100, num(x))) } : y)) })} max={4} numeric /></View>
              </View>
            ))}
            <View style={[row, { gap: 8, marginTop: 8 }]}>
              {(v.rules ?? []).length < 6 ? <Button kind="ghost" icon="add" label={p.addRule} onPress={() => setVar(i, { rules: [...(v.rules ?? []), { keywords: [], delta: 5 }] })} style={{ flex: 1, height: 38 }} /> : null}
              <Button kind="danger" label={c.remove} onPress={() => set('variables', vars.filter((_, j) => j !== i))} style={{ flex: 1, height: 38 }} />
            </View>
            <Choice label={p.hidden} value={v.hidden ?? false} onChange={(x) => setVar(i, { hidden: x })} options={[{ value: false, label: c.style.off }, { value: true, label: c.style.on }]} />
          </View>
        ))}
        {vars.length < 8 ? <Button kind="ghost" icon="add" label={p.addVar} testID="studio-var-add" onPress={() => set('variables', [...vars, { key: uniqueId(`var-${vars.length + 1}`, vars.map((v) => v.key)), label: '', initial: 0, min: 0, max: 100 }])} style={{ marginTop: 10 }} /> : null}
      </Section>

      <Section title={p.events} sub={p.eventsHint} defaultOpen testID="studio-sec-events" icon="flash" tint="#fbbf24">
        {events.map((e, i) => (
          <View key={e.id} style={[styles.item, { borderColor: colors.glassLine }]}>
            <Choice label={p.when} value={e.when.kind} onChange={(k) => setEvent(i, { when: k === 'variable' ? { kind: 'variable', key: vars[0]?.key ?? '', op: 'gte', value: 50 } : { kind: 'keyword', keyword: '' } })}
              options={[{ value: 'variable', label: p.whenVar }, { value: 'keyword', label: p.whenKeyword }]} />
            {e.when.kind === 'variable' ? (
              <>
                <View style={[row, { flexWrap: 'wrap', gap: 6, marginTop: 8 }]}>
                  {vars.map((v) => <Chip key={v.key} label={v.label || v.key} selected={e.when.kind === 'variable' && e.when.key === v.key} onPress={() => setEvent(i, { when: { ...(e.when as Extract<CreatorEvent['when'], { kind: 'variable' }>), key: v.key } })} />)}
                </View>
                <View style={[row, { gap: 8, alignItems: 'flex-end' }]}>
                  <View style={{ flex: 1 }}><Choice label="" value={e.when.op} onChange={(op) => setEvent(i, { when: { ...(e.when as Extract<CreatorEvent['when'], { kind: 'variable' }>), op } })} options={[{ value: 'gte', label: '≥' }, { value: 'lte', label: '≤' }]} /></View>
                  <View style={{ flex: 1 }}><Field value={String(e.when.value)} onChange={(x) => setEvent(i, { when: { ...(e.when as Extract<CreatorEvent['when'], { kind: 'variable' }>), value: num(x) } })} max={5} numeric /></View>
                </View>
              </>
            ) : (
              <Field value={e.when.keyword} onChange={(x) => setEvent(i, { when: { kind: 'keyword', keyword: x } })} max={30} placeholder={p.whenKeyword} />
            )}
            <Field label={p.then} placeholder={p.thenPh} value={e.then} onChange={(x) => setEvent(i, { then: x })} max={300} multiline />
            <View style={[row, { gap: 8, marginTop: 8, alignItems: 'flex-end' }]}>
              <View style={{ flex: 1 }}><Choice label={p.once} value={e.once ?? true} onChange={(x) => setEvent(i, { once: x })} options={[{ value: true, label: c.style.on }, { value: false, label: c.style.off }]} /></View>
              <Button kind="danger" label={c.remove} onPress={() => set('events', events.filter((_, j) => j !== i))} style={{ height: 38 }} />
            </View>
          </View>
        ))}
        {events.length < 20 ? <Button kind="ghost" icon="add" label={p.addEvent} testID="studio-event-add" onPress={() => set('events', [...events, { id: uniqueId(`event-${events.length + 1}`, events.map((e) => e.id)), when: vars[0] ? { kind: 'variable', key: vars[0].key, op: 'gte', value: 50 } : { kind: 'keyword', keyword: '' }, then: '', once: true }])} style={{ marginTop: 10 }} /> : null}
      </Section>

      <Section title={x.model.title} sub={x.model.hint} defaultOpen testID="studio-sec-model" icon="hardware-chip" tint="#60a5fa">
        <Choice label={x.model.creativity} value={sheet.model?.creativity ?? 'normal'} testID="studio-creativity"
          onChange={(v) => set('model', v === 'normal' ? undefined : { creativity: v })}
          options={[{ value: 'low', label: x.model.low }, { value: 'normal', label: x.model.normal }, { value: 'high', label: x.model.high }]} />
      </Section>
      <Section title={p.history} testID="studio-sec-history" icon="git-commit" tint="#a094a2">
        {savedId ? <History id={savedId} c={c} onRestored={onRestored} /> : <Text style={{ color: colors.mutedForeground, fontSize: 13, textAlign: ta }}>{p.historyEmpty}</Text>}
      </Section>
      <Button kind="ghost" icon={copied ? 'checkmark' : 'share-outline'} label={copied ? p.exportDone : p.export} testID="studio-export" onPress={() => void doExport()} />
    </View>
  );
}

function History({ id, c, onRestored }: { id: string; c: StudioCopy; onRestored: (d: CustomCharacter) => void }) {
  const mine = useMyCharacters();
  const colors = useColors();
  const { ta, row } = useDir();
  const { locale } = useLocale();
  const [items, setItems] = useState<CreatorCharacterVersion[] | null>(null);
  useEffect(() => { void mine.versions(id).then(setItems).catch(() => setItems([])); }, [id, mine]);
  if (!items) return <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>…</Text>;
  if (!items.length) return <Text style={{ color: colors.mutedForeground, fontSize: 13, textAlign: ta }}>{c.pro.historyEmpty}</Text>;
  return (
    <View style={{ gap: 8 }}>
      {items.map((v, i) => (
        <View key={v.version} style={[row, styles.version, { borderColor: colors.glassLine }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.foreground, fontSize: 13.5, fontWeight: W.semibold, textAlign: ta }}>v{v.version}{v.note ? ` · ${v.note}` : ''}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 11.5, textAlign: ta }}>{new Date(v.createdAt).toLocaleString(locale)}</Text>
          </View>
          {i > 0 ? (
            <Pressable accessibilityRole="button" testID={`studio-restore-${v.version}`} onPress={() => void mine.restore(id, v.version).then((r) => { if (r) { onRestored(v.data); void mine.versions(id).then(setItems); } })} hitSlop={6}>
              <Text style={{ color: colors.primary, fontSize: 13, fontWeight: W.semibold }}>{c.pro.restore}</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  plotCard: { borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12, overflow: 'hidden' },
  plotArt: { position: 'absolute', right: -14, top: -12, opacity: 0.1 },
  header: { paddingHorizontal: 8, height: 48, alignItems: 'center', width: '100%', maxWidth: 560, alignSelf: 'center' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  wrap: { paddingHorizontal: 16, paddingTop: 6, width: '100%', maxWidth: 560, alignSelf: 'center' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: 1, paddingHorizontal: 16, paddingTop: 10, gap: 10, maxWidth: 560, width: '100%', marginHorizontal: 'auto' },
  preview: { borderWidth: 1, borderRadius: 18, padding: 14 },
  aiCard: { overflow: 'hidden' },
  aiCardArt: { position: 'absolute', right: -14, top: -12, opacity: 0.1, transform: [{ rotate: '-14deg' }] },
  aiCardIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  hero: { borderRadius: 22, overflow: 'hidden', minHeight: 210, justifyContent: 'flex-end' },
  heroInitial: { position: 'absolute', right: -10, top: -34, fontSize: 190, fontWeight: '900', color: 'rgba(255,255,255,0.1)' },
  heroQuote: { alignSelf: 'flex-start', marginTop: 10, borderRadius: 14, borderBottomLeftRadius: 4, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: 'rgba(255,255,255,0.14)', maxWidth: '92%' },
  heroTag: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: 'rgba(0,0,0,0.32)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  badge: { alignSelf: 'center', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginTop: 4 },
  modeBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  modeSheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, padding: 18, gap: 8, width: '100%', maxWidth: 560, alignSelf: 'center' },
  modeRow: { alignItems: 'center', gap: 12, borderWidth: 1.5, borderRadius: 14, padding: 12 },
  item: { borderWidth: 1, borderRadius: 14, padding: 12, marginTop: 10 },
  node: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  branch: { borderWidth: 1, borderRadius: 12, padding: 10, marginTop: 8 },
  version: { borderWidth: 1, borderRadius: 12, padding: 10, alignItems: 'center', gap: 10 },
});
