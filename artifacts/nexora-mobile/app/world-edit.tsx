import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import {
  USER_WORLD_COVERS, USER_WORLD_LIMITS,
  type MyUserWorld, type UserWorld, type UserWorldCoverKey, type UserWorldDraftResponse, type UserWorldSaveResponse,
} from '@nexora/shared';
import { USER_WORLD_ART, userWorldCoverKey } from '@/components/UserWorldArt';
import { WORLD_COPY } from '@/components/world-copy';
import { WORLD_EDIT_COPY, WORLD_SECTIONS, type WorldSection } from '@/components/world-edit-copy';
import { StatePanel, W } from '@/components/NexoraUI';
import { useAuth } from '@/contexts/AuthContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { useMyWorldsQuery } from '@/lib/api-hooks';
import { ApiError, apiRequest, queryClient } from '@/lib/query-client';

type Pair = { name: string; about: string };
type Term = { word: string; meaning: string };
type Draft = {
  cover?: UserWorldCoverKey; name: string; genre: string; tagline: string; tone: string; era: string; place: string;
  history: string; powers: string; society: string; premise: string; narration: string;
  places: Pair[]; groups: Pair[]; terms: Term[]; hooks: string[]; rules: string[]; avoid: string[];
};
type TextKey = 'name' | 'genre' | 'tagline' | 'tone' | 'era' | 'place' | 'history' | 'powers' | 'society' | 'premise' | 'narration';
type PairKey = 'places' | 'groups';
type LineKey = 'hooks' | 'rules' | 'avoid';
type FieldKey = keyof Omit<Draft, 'cover'>;

const EMPTY: Draft = {
  name: '', genre: '', tagline: '', tone: '', era: '', place: '', history: '', powers: '', society: '', premise: '', narration: '',
  places: [], groups: [], terms: [], hooks: [], rules: [], avoid: [],
};
const toDraft = (w: UserWorld): Draft => ({
  ...(w.cover ? { cover: w.cover } : {}),
  name: w.name, genre: w.genre, tagline: w.tagline ?? '', tone: w.tone ?? '', era: w.era ?? '', place: w.place,
  history: w.history ?? '', powers: w.powers ?? '', society: w.society ?? '', premise: w.premise ?? '', narration: w.narration ?? '',
  places: w.places ?? [], groups: w.groups ?? [], terms: w.terms ?? [], hooks: w.hooks ?? [], rules: w.rules ?? [], avoid: w.avoid ?? [],
});
const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();
/** 채운 칸만 (빈 칸·덜 쓴 줄은 뺀다). 저장할 때와 AI 에 '이미 쓴 칸'으로 보낼 때 같이 쓴다 */
const toPartial = (d: Draft): Partial<UserWorld> => {
  const pairs = (list: Pair[]) => list.map((g) => ({ name: oneLine(g.name), about: oneLine(g.about) })).filter((g) => g.name && g.about);
  const lines = (list: string[]) => list.map(oneLine).filter(Boolean);
  const terms = d.terms.map((t) => ({ word: oneLine(t.word), meaning: oneLine(t.meaning) })).filter((t) => t.word && t.meaning);
  const out: Partial<UserWorld> = { ...(d.cover ? { cover: d.cover } : {}) };
  for (const k of ['name', 'genre', 'tagline', 'tone', 'era'] as const) { const v = oneLine(d[k]); if (v) out[k] = v; }
  for (const k of ['place', 'history', 'powers', 'society', 'premise', 'narration'] as const) { const v = d[k].trim(); if (v) out[k] = v; }
  if ([...(out.name ?? '')].length < 2) delete out.name;
  if ([...(out.place ?? '')].length < 2) delete out.place;
  const places = pairs(d.places); if (places.length) out.places = places;
  const groups = pairs(d.groups); if (groups.length) out.groups = groups;
  if (terms.length) out.terms = terms;
  for (const k of ['hooks', 'rules', 'avoid'] as const) { const v = lines(d[k]); if (v.length) out[k] = v; }
  return out;
};
const newWorldId = () => `uw-${Array.from({ length: 18 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`;

/** 섹션마다 채워졌는지 (완성도) */
const DONE: Record<WorldSection, (d: Draft) => boolean> = {
  basic: (d) => !!d.name.trim() && !!d.genre.trim(),
  stage: (d) => !!d.place.trim(),
  history: (d) => !!d.history.trim(),
  powers: (d) => !!d.powers.trim(),
  society: (d) => !!d.society.trim(),
  groups: (d) => d.groups.some((g) => g.name.trim() && g.about.trim()),
  terms: (d) => d.terms.some((t) => t.word.trim() && t.meaning.trim()),
  story: (d) => !!d.premise.trim() || d.hooks.some((h) => h.trim()),
  rules: (d) => d.rules.some((r) => r.trim()),
  voice: (d) => !!d.narration.trim(),
};
const ICON: Record<WorldSection, keyof typeof Ionicons.glyphMap> = {
  basic: 'sparkles-outline', stage: 'map-outline', history: 'hourglass-outline', powers: 'flash-outline', society: 'people-outline',
  groups: 'flag-outline', terms: 'book-outline', story: 'compass-outline', rules: 'shield-checkmark-outline', voice: 'chatbubble-ellipses-outline',
};

/** 내 세계관 만들기·고치기 (?id=uw-…). 섹션별 설정집 + AI 빈 칸 채우기. 저장 → 공개 신청 → 운영팀 심사. */
export default function WorldEditScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  const c = pick(locale, WORLD_COPY);
  const e = pick(locale, WORLD_EDIT_COPY);
  const mine = useMyWorldsQuery(!!user);
  const [id] = useState(() => (typeof params.id === 'string' && params.id ? params.id : newWorldId()));
  const existing = mine.data?.worlds.find((w) => w.id === id);
  const [saved, setSaved] = useState<MyUserWorld | undefined>();
  const current = saved ?? existing;
  const [d, setD] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState<'save' | 'status' | 'delete' | 'ai' | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [aiNote, setAiNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [idea, setIdea] = useState('');
  const [aiFilled, setAiFilled] = useState<Set<string>>(new Set());
  const [askDelete, setAskDelete] = useState(false);
  const [open, setOpen] = useState<Set<WorldSection>>(new Set(['basic']));
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const bodyY = useRef(0);
  const sectionY = useRef<Partial<Record<WorldSection, number>>>({});
  useEffect(() => { if (existing) setD(toDraft(existing.data)); }, [existing?.id, existing?.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((old) => ({ ...old, [k]: v }));
    if (aiFilled.has(k as string)) setAiFilled((s) => { const n = new Set(s); n.delete(k as string); return n; });
  };
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/studio'));
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['/v1/worlds/mine'] }), queryClient.invalidateQueries({ queryKey: ['/v1/worlds/public'] })]);
  const errorText = (err: unknown) => {
    const code = err instanceof ApiError ? err.code : undefined;
    return code === 'WORLD_REAL_PERSON_BLOCKED' ? c.blockedReal : code === 'WORLD_MINOR_BLOCKED' ? c.blockedMinor : code === 'WORLD_LIMIT' ? c.limit : code === 'INVALID_WORLD' ? c.required : code === 'MEMBER_REQUIRED' ? c.memberOnly : c.fail;
  };
  const doneCount = WORLD_SECTIONS.filter((s) => DONE[s](d)).length;

  const save = async (): Promise<MyUserWorld | null> => {
    const data = toPartial(d);
    if (!data.name || !data.genre || !data.place) {
      setNote({ text: c.required, bad: true });
      setOpen((o) => new Set([...o, data.name && data.genre ? 'stage' : 'basic']));
      return null;
    }
    setBusy('save'); setNote(null);
    try {
      const res = await apiRequest<UserWorldSaveResponse>(`/v1/worlds/${id}`, { method: 'PUT', body: JSON.stringify({ data }) });
      setSaved(res.world); await refresh(); setNote({ text: c.saved }); setAiFilled(new Set());
      return res.world;
    } catch (err) { setNote({ text: errorText(err), bad: true }); return null; } finally { setBusy(null); }
  };
  const changeStatus = async (action: 'submit' | 'unpublish') => {
    // 공개 신청은 지금 화면의 내용을 먼저 저장한 뒤에
    if (action === 'submit' && !(await save())) return;
    setBusy('status');
    try {
      const res = await apiRequest<UserWorldSaveResponse>(`/v1/worlds/${id}/${action}`, { method: 'POST' });
      setSaved(res.world); await refresh(); setNote(null);
    } catch (err) { setNote({ text: errorText(err), bad: true }); } finally { setBusy(null); }
  };
  const remove = async () => {
    setBusy('delete');
    try { await apiRequest(`/v1/worlds/${id}`, { method: 'DELETE' }); await refresh(); goBack(); } catch (err) { setNote({ text: errorText(err), bad: true }); setBusy(null); }
  };

  /** AI 빈 칸 채우기: 이미 쓴 칸은 보내서 그대로 두고, 돌아온 칸 중 지금도 비어 있는 칸만 채운다 */
  const fillWithAi = async () => {
    const text = idea.trim() || [d.name, d.genre, d.tagline].map((s) => s.trim()).filter(Boolean).join(' — ');
    if ([...text].length < 2) { setAiNote({ text: e.aiNeedIdea, bad: true }); return; }
    setBusy('ai'); setAiNote(null);
    try {
      const keep = toPartial(d);
      delete keep.cover;
      const res = await apiRequest<UserWorldDraftResponse>('/v1/worlds/draft', { method: 'POST', body: JSON.stringify({ idea: text.slice(0, 500), locale, ...(Object.keys(keep).length ? { keep } : {}) }) });
      if ('blocked' in res) { setAiNote({ text: res.blocked === 'minor' ? e.aiBlockedMinor : res.blocked === 'real_person' ? e.aiBlockedReal : e.aiFail, bad: true }); return; }
      const next = toDraft(res.data);
      const isEmpty = (v: Draft[FieldKey]) => (Array.isArray(v) ? !v.length : !v.trim());
      // AI 가 쓴 칸 중, 기다리는 동안 사용자가 직접 쓰지 않은 칸만 채운다
      const filled = (Object.keys(EMPTY) as FieldKey[]).filter((k) => isEmpty(d[k]) && !isEmpty(next[k]));
      setD((old) => {
        const merged: Record<string, unknown> = { ...old };
        for (const k of filled) if (isEmpty(old[k])) merged[k] = next[k];
        return merged as Draft;
      });
      setAiFilled(new Set(filled));
      setAiNote({ text: filled.length ? e.aiDone(filled.length) : e.aiNone });
      if (filled.length) setOpen(new Set(WORLD_SECTIONS));
    } catch {
      setAiNote({ text: e.aiFail, bad: true });
    } finally { setBusy(null); }
  };

  const jump = (s: WorldSection) => {
    setOpen((o) => new Set([...o, s]));
    const y = sectionY.current[s];
    if (y !== undefined) setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, bodyY.current + y - 8), animated: true }), 50);
  };
  const toggle = (s: WorldSection) => setOpen((o) => { const n = new Set(o); if (n.has(s)) n.delete(s); else n.add(s); return n; });
  const allOpen = open.size === WORLD_SECTIONS.length;

  // ── 입력 조각 ──
  const inputStyle = [styles.input, { color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.glass, textAlign: ta }];
  const aiBadge = (k: string) => (aiFilled.has(k) ? (
    <View style={[styles.aiBadge, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}><Text style={{ color: colors.primary, fontSize: 10.5, fontWeight: W.bold }}>{e.aiTag}</Text></View>
  ) : null);
  const label = (k: string, text: string, extra?: { required?: boolean; sub?: string; count?: string }) => (
    <View style={{ marginTop: 14, marginBottom: 6 }}>
      <View style={[row, { alignItems: 'center', gap: 6 }]}>
        <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: W.semibold, textAlign: ta }}>{text}</Text>
        {extra?.required ? <Text style={{ color: colors.accent, fontSize: 11, fontWeight: W.semibold }}>{e.requiredTag}</Text> : null}
        {aiBadge(k)}
        <View style={{ flex: 1 }} />
        {extra?.count ? <Text style={{ color: colors.mutedForeground, fontSize: 11.5 }}>{extra.count}</Text> : null}
      </View>
      {extra?.sub ? <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 2, textAlign: ta }}>{extra.sub}</Text> : null}
    </View>
  );
  const field = (k: TextKey, text: string, ph: string, max: number, opts?: { multiline?: number; required?: boolean }) => (
    <View>
      {label(k, text, { ...(opts?.required ? { required: true } : {}), ...(opts?.multiline ? { count: e.count([...d[k]].length, max) } : {}) })}
      <TextInput testID={`world-${k}`} value={d[k]} onChangeText={(v) => set(k, v)} maxLength={max} multiline={!!opts?.multiline} placeholder={ph} placeholderTextColor={colors.mutedForeground}
        style={[...inputStyle, opts?.multiline ? { minHeight: opts.multiline, textAlignVertical: 'top' as const } : null]} />
    </View>
  );
  const removeBtn = (onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={c.remove} hitSlop={8} onPress={onPress}><Ionicons name="close-circle-outline" size={22} color={colors.mutedForeground} /></Pressable>
  );
  const addBtn = (testID: string, text: string, onPress: () => void) => (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={[styles.add, row, { borderColor: colors.primaryLine }]}>
      <Ionicons name="add" size={16} color={colors.primary} /><Text style={{ color: colors.primary, fontSize: 13, fontWeight: W.semibold }}>{text}</Text>
    </Pressable>
  );
  const pairList = (k: PairKey, text: string, sub: string, max: number, namePh: string, aboutPh: string, aboutMax: number, addText: string) => (
    <View>
      {label(k, text, { sub, count: e.count(d[k].length, max) })}
      {d[k].map((g, i) => (
        <View key={i} style={[styles.group, { borderColor: colors.glassLine, backgroundColor: colors.card }]}>
          <View style={[row, { gap: 8, alignItems: 'center' }]}>
            <TextInput testID={`world-${k}-name-${i}`} value={g.name} onChangeText={(v) => set(k, d[k].map((x, j) => (j === i ? { ...x, name: v } : x)))} maxLength={30} placeholder={namePh} placeholderTextColor={colors.mutedForeground} style={[...inputStyle, { flex: 1 }]} />
            {removeBtn(() => set(k, d[k].filter((_x, j) => j !== i)))}
          </View>
          <TextInput testID={`world-${k}-about-${i}`} value={g.about} onChangeText={(v) => set(k, d[k].map((x, j) => (j === i ? { ...x, about: v } : x)))} maxLength={aboutMax} multiline placeholder={aboutPh} placeholderTextColor={colors.mutedForeground}
            style={[...inputStyle, { marginTop: 6, minHeight: 44, textAlignVertical: 'top' as const }]} />
        </View>
      ))}
      {d[k].length < max ? addBtn(`world-add-${k}`, addText, () => set(k, [...d[k], { name: '', about: '' }])) : null}
    </View>
  );
  const lineList = (k: LineKey, text: string, sub: string, max: number, ph: string, lineMax: number, addText: string) => (
    <View>
      {label(k, text, { sub, count: e.count(d[k].length, max) })}
      {d[k].map((r, i) => (
        <View key={i} style={[row, { gap: 8, alignItems: 'center', marginBottom: 6 }]}>
          <Text style={{ color: colors.primary, fontSize: 13, fontWeight: W.semibold, width: 16, textAlign: 'center' }}>{i + 1}</Text>
          <TextInput testID={`world-${k}-${i}`} value={r} onChangeText={(v) => set(k, d[k].map((x, j) => (j === i ? v : x)))} maxLength={lineMax} placeholder={ph} placeholderTextColor={colors.mutedForeground} style={[...inputStyle, { flex: 1 }]} />
          {removeBtn(() => set(k, d[k].filter((_x, j) => j !== i)))}
        </View>
      ))}
      {d[k].length < max ? addBtn(`world-add-${k}`, addText, () => set(k, [...d[k], ''])) : null}
    </View>
  );
  const termList = () => (
    <View>
      {label('terms', e.terms, { sub: e.termsSub, count: e.count(d.terms.length, USER_WORLD_LIMITS.terms) })}
      {d.terms.map((t, i) => (
        <View key={i} style={[row, { gap: 8, alignItems: 'flex-start', marginBottom: 6 }]}>
          <TextInput testID={`world-term-word-${i}`} value={t.word} onChangeText={(v) => set('terms', d.terms.map((x, j) => (j === i ? { ...x, word: v } : x)))} maxLength={30} placeholder={e.termWord} placeholderTextColor={colors.mutedForeground} style={[...inputStyle, { width: wide ? 160 : 110 }]} />
          <TextInput testID={`world-term-meaning-${i}`} value={t.meaning} onChangeText={(v) => set('terms', d.terms.map((x, j) => (j === i ? { ...x, meaning: v } : x)))} maxLength={200} multiline placeholder={e.termMeaning} placeholderTextColor={colors.mutedForeground} style={[...inputStyle, { flex: 1, minHeight: 44, textAlignVertical: 'top' as const }]} />
          <View style={{ paddingTop: 10 }}>{removeBtn(() => set('terms', d.terms.filter((_x, j) => j !== i)))}</View>
        </View>
      ))}
      {d.terms.length < USER_WORLD_LIMITS.terms ? addBtn('world-add-term', e.addTerm, () => set('terms', [...d.terms, { word: '', meaning: '' }])) : null}
    </View>
  );

  const body: Record<WorldSection, React.ReactNode> = {
    basic: (
      <>
        {label('cover', c.cover)}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[row, { gap: 8 }]}>
          {USER_WORLD_COVERS.map((k) => {
            const on = userWorldCoverKey(id, d.cover) === k;
            return (
              <Pressable key={k} testID={`world-cover-${k}`} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${c.cover} ${k}`} onPress={() => set('cover', k)}
                style={{ width: 112, height: 70, borderRadius: 12, overflow: 'hidden', borderWidth: 2, borderColor: on ? colors.primary : 'transparent' }}>
                <Image source={USER_WORLD_ART[k]} style={StyleSheet.absoluteFill} contentFit="cover" />
                {on ? <View style={{ position: 'absolute', right: 5, top: 5, backgroundColor: colors.primary, borderRadius: 10, padding: 2 }}><Ionicons name="checkmark" size={13} color={colors.primaryForeground} /></View> : null}
              </Pressable>
            );
          })}
        </ScrollView>
        {field('name', c.name, c.namePh, 30, { required: true })}
        {field('genre', c.genre, c.genrePh, 30, { required: true })}
        {field('tagline', c.tagline, c.taglinePh, 80)}
        {field('tone', e.tone, e.tonePh, 80)}
      </>
    ),
    stage: (
      <>
        {field('era', c.era, c.eraPh, 120)}
        {field('place', c.place, c.placePh, 300, { multiline: 96, required: true })}
        {pairList('places', e.places, e.placesSub, USER_WORLD_LIMITS.places, e.placeName, e.placeAbout, 200, e.addPlace)}
      </>
    ),
    history: field('history', e.history, e.historyPh, 800, { multiline: 140 }),
    powers: field('powers', e.powers, e.powersPh, 600, { multiline: 120 }),
    society: field('society', e.society, e.societyPh, 600, { multiline: 120 }),
    groups: pairList('groups', c.groups, c.groupsSub.replace(/8/, String(USER_WORLD_LIMITS.groups)), USER_WORLD_LIMITS.groups, c.groupName, c.groupAbout, 160, c.addGroup),
    terms: termList(),
    story: (
      <>
        {field('premise', c.premise, c.premisePh, 600, { multiline: 110 })}
        {lineList('hooks', e.hooks, e.hooksSub, USER_WORLD_LIMITS.hooks, e.hookPh, 160, e.addHook)}
      </>
    ),
    rules: (
      <>
        {lineList('rules', c.rules, c.rulesSub.replace(/8/, String(USER_WORLD_LIMITS.rules)), USER_WORLD_LIMITS.rules, c.rulePh, 120, c.addRule)}
        {lineList('avoid', e.avoid, e.avoidSub, USER_WORLD_LIMITS.avoid, e.avoidPh, 80, e.addAvoid)}
      </>
    ),
    voice: field('narration', c.narration, c.narrationPh, 300, { multiline: 90 }),
  };

  const tone = current?.status === 'PUBLISHED' ? colors.primary : current?.status === 'REJECTED' ? colors.destructive : colors.accent;
  const index = (
    <View testID="world-index" style={{ gap: 2 }}>
      {WORLD_SECTIONS.map((s, i) => {
        const done = DONE[s](d);
        return (
          <Pressable key={s} testID={`world-index-${s}`} accessibilityRole="button" onPress={() => jump(s)}
            style={({ pressed }) => [styles.indexItem, row, { backgroundColor: pressed ? colors.glass : 'transparent' }]}>
            <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={done ? colors.primary : colors.mutedForeground} />
            <Text numberOfLines={1} style={{ flex: 1, color: done ? colors.foreground : colors.secondaryForeground, fontSize: 13.5, textAlign: ta }}>{i + 1}. {e.sections[s].title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
  const progress = (
    <View testID="world-progress" style={{ marginTop: 14 }}>
      <View style={[row, { alignItems: 'center', justifyContent: 'space-between' }]}>
        <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: W.semibold }}>{e.progress(doneCount, WORLD_SECTIONS.length)}</Text>
        <Pressable testID="world-toggle-all" accessibilityRole="button" hitSlop={8} onPress={() => setOpen(allOpen ? new Set() : new Set(WORLD_SECTIONS))}>
          <Text style={{ color: colors.primary, fontSize: 12.5, fontWeight: W.semibold }}>{allOpen ? e.collapseAll : e.expandAll}</Text>
        </Pressable>
      </View>
      <View style={[styles.bar, { backgroundColor: colors.glass }]}>
        <View style={{ width: `${(doneCount / WORLD_SECTIONS.length) * 100}%`, height: '100%', borderRadius: 3, backgroundColor: colors.primary }} />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style="light" />
      <View style={[styles.header, row, { paddingTop: topInset + 6, borderColor: colors.border }]}>
        <Pressable testID="world-edit-back" accessibilityRole="button" accessibilityLabel={c.back} onPress={goBack} style={styles.iconBtn}>
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.foreground} />
        </Pressable>
        <Text numberOfLines={1} style={{ flex: 1, color: colors.foreground, fontSize: 16, fontWeight: W.semibold, textAlign: ta }}>{current ? current.data.name : c.editTitle}</Text>
        {current ? (
          <View testID="world-status" style={[styles.pill, row, { borderColor: tone }]}>
            <Text style={{ color: tone, fontSize: 11.5, fontWeight: W.bold }}>{c.status[current.status]}</Text>
          </View>
        ) : null}
      </View>
      {!user ? (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <StatePanel icon={<Ionicons name="planet-outline" size={22} color={colors.primary} />} title={c.editTitle} body={c.memberOnly} action={c.signIn} onAction={() => router.push('/auth?mode=login')} testID="world-edit-signin" />
        </View>
      ) : (
        <>
          <View style={[{ flex: 1 }, wide ? [row, { justifyContent: 'center', gap: 20, paddingHorizontal: 16 }] : null]}>
            {wide ? (
              <View style={{ width: 230, paddingTop: 20 }}>
                <Text style={{ color: colors.mutedForeground, fontSize: 12, fontWeight: W.semibold, letterSpacing: 0.4, marginBottom: 6, paddingHorizontal: 10 }}>{e.contents}</Text>
                {index}
                <View style={{ paddingHorizontal: 10 }}>{progress}</View>
              </View>
            ) : null}
            <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" style={wide ? { flex: 1, maxWidth: 760 } : null}
              contentContainerStyle={{ padding: 16, paddingBottom: 24, alignItems: 'center' }}>
              <View style={{ width: '100%', maxWidth: 720 }} onLayout={(ev) => { bodyY.current = ev.nativeEvent.layout.y; }}>
                <Text style={{ color: colors.mutedForeground, fontSize: 13, lineHeight: 19, textAlign: ta }}>{c.editSub}</Text>
                {current?.status === 'REJECTED' && current.reviewNote ? <Text testID="world-rejected" style={[styles.notice, { color: colors.destructive, borderColor: colors.destructive, textAlign: ta }]}>{c.rejectedWhy(current.reviewNote)}</Text> : null}
                {current?.status === 'PENDING' ? <Text style={[styles.notice, { color: colors.secondaryForeground, borderColor: colors.glassLine, textAlign: ta }]}>{c.pendingNote}</Text> : null}
                {current?.status === 'PUBLISHED' ? <Text style={[styles.notice, { color: colors.secondaryForeground, borderColor: colors.glassLine, textAlign: ta }]}>{c.publicEditNote}</Text> : null}

                {/* AI 빈 칸 채우기 */}
                <View testID="world-ai" style={[styles.aiCard, { borderColor: colors.primaryLine, backgroundColor: colors.primarySoft }]}>
                  <View style={[row, { alignItems: 'center', gap: 6 }]}>
                    <Ionicons name="sparkles" size={16} color={colors.primary} />
                    <Text style={{ color: colors.foreground, fontSize: 14.5, fontWeight: W.bold, textAlign: ta }}>{e.aiTitle}</Text>
                  </View>
                  <Text style={{ color: colors.secondaryForeground, fontSize: 12.5, lineHeight: 18, marginTop: 4, textAlign: ta }}>{e.aiSub}</Text>
                  <TextInput testID="world-ai-idea" value={idea} onChangeText={setIdea} maxLength={500} multiline placeholder={e.aiPh} placeholderTextColor={colors.mutedForeground}
                    style={[...inputStyle, { marginTop: 10, minHeight: 64, textAlignVertical: 'top' as const, backgroundColor: colors.background }]} />
                  <View style={[row, { alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' }]}>
                    <Pressable testID="world-ai-go" accessibilityRole="button" disabled={!!busy} onPress={() => void fillWithAi()} style={[styles.smallBtn, row, { backgroundColor: colors.primary, opacity: busy ? 0.7 : 1 }]}>
                      {busy === 'ai' ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : <Ionicons name="color-wand-outline" size={15} color={colors.primaryForeground} />}
                      <Text style={{ color: colors.primaryForeground, fontSize: 13.5, fontWeight: W.bold }}>{busy === 'ai' ? e.aiBusy : e.aiGo}</Text>
                    </Pressable>
                  </View>
                  {aiNote ? <Text testID="world-ai-note" accessibilityLiveRegion="polite" style={{ color: aiNote.bad ? colors.destructive : colors.foreground, fontSize: 12.5, lineHeight: 18, marginTop: 8, textAlign: ta }}>{aiNote.text}</Text> : null}
                </View>

                {wide ? null : (
                  <>
                    {progress}
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }} contentContainerStyle={[row, { gap: 6 }]}>
                      {WORLD_SECTIONS.map((s, i) => {
                        const done = DONE[s](d);
                        return (
                          <Pressable key={s} testID={`world-chip-${s}`} accessibilityRole="button" onPress={() => jump(s)}
                            style={[styles.chip, row, { borderColor: done ? colors.primaryLine : colors.glassLine, backgroundColor: done ? colors.primarySoft : colors.glass }]}>
                            {done ? <Ionicons name="checkmark" size={12} color={colors.primary} /> : null}
                            <Text style={{ color: done ? colors.primary : colors.secondaryForeground, fontSize: 12, fontWeight: W.semibold }}>{i + 1}. {e.sections[s].title}</Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </>
                )}

                {WORLD_SECTIONS.map((s, i) => {
                  const isOpen = open.has(s);
                  const done = DONE[s](d);
                  return (
                    <View key={s} testID={`world-section-${s}`} onLayout={(ev) => { sectionY.current[s] = ev.nativeEvent.layout.y; }}
                      style={[styles.section, { borderColor: isOpen ? colors.primaryLine : colors.glassLine, backgroundColor: colors.card }]}>
                      <Pressable testID={`world-section-head-${s}`} accessibilityRole="button" accessibilityState={{ expanded: isOpen }} onPress={() => toggle(s)} style={[row, { alignItems: 'center', gap: 10 }]}>
                        <View style={[styles.sectionIcon, { backgroundColor: done ? colors.primarySoft : colors.glass }]}>
                          <Ionicons name={ICON[s]} size={17} color={done ? colors.primary : colors.secondaryForeground} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: W.bold, textAlign: ta }}>{i + 1}. {e.sections[s].title}</Text>
                          {!isOpen ? <Text numberOfLines={1} style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 2, textAlign: ta }}>{e.sections[s].guide}</Text> : null}
                        </View>
                        {done ? <Ionicons name="checkmark-circle" size={18} color={colors.primary} /> : null}
                        <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.mutedForeground} />
                      </Pressable>
                      {isOpen ? (
                        <View style={{ marginTop: 8 }}>
                          <Text style={[styles.guide, { color: colors.secondaryForeground, backgroundColor: colors.glass, textAlign: ta }]}>{e.sections[s].guide}</Text>
                          {body[s]}
                        </View>
                      ) : null}
                    </View>
                  );
                })}

                {current ? (askDelete ? (
                  <View style={{ marginTop: 22, gap: 8 }}>
                    <Text style={{ color: colors.secondaryForeground, fontSize: 13, lineHeight: 19, textAlign: ta }}>{c.delAsk}</Text>
                    <View style={[row, { gap: 14 }]}>
                      <Pressable testID="world-delete-go" accessibilityRole="button" disabled={!!busy} onPress={() => void remove()}><Text style={{ color: colors.destructive, fontSize: 14, fontWeight: W.bold }}>{c.del}</Text></Pressable>
                      <Pressable accessibilityRole="button" onPress={() => setAskDelete(false)}><Text style={{ color: colors.mutedForeground, fontSize: 14 }}>{c.cancel}</Text></Pressable>
                    </View>
                  </View>
                ) : (
                  <Pressable testID="world-delete" accessibilityRole="button" onPress={() => setAskDelete(true)} style={{ marginTop: 22, alignSelf: isRTL ? 'flex-end' : 'flex-start' }}>
                    <Text style={{ color: colors.destructive, fontSize: 13.5 }}>{c.del}</Text>
                  </Pressable>
                )) : null}
              </View>
            </ScrollView>
          </View>

          {/* 저장·공개 신청은 항상 아래에 */}
          <View style={[styles.footer, { paddingBottom: 10 + insets.bottom, borderColor: colors.border, backgroundColor: colors.background }]}>
            <View style={{ width: '100%', maxWidth: 720, alignSelf: 'center' }}>
              {note ? <Text testID="world-note" accessibilityLiveRegion="polite" style={{ color: note.bad ? colors.destructive : colors.mutedForeground, fontSize: 12.5, marginBottom: 8, textAlign: ta }}>{note.text}</Text> : null}
              <View style={[row, { gap: 8 }]}>
                <Pressable testID="world-save" accessibilityRole="button" disabled={!!busy} onPress={() => void save()} style={[styles.btn, row, { flex: 1, backgroundColor: colors.primary, borderColor: colors.primary, opacity: busy ? 0.7 : 1 }]}>
                  {busy === 'save' ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : null}
                  <Text style={{ color: colors.primaryForeground, fontSize: 14.5, fontWeight: W.bold }}>{busy === 'save' ? c.saving : c.save}</Text>
                </Pressable>
                {!current || current.status === 'PRIVATE' || current.status === 'REJECTED' ? (
                  <Pressable testID="world-submit" accessibilityRole="button" disabled={!!busy} onPress={() => void changeStatus('submit')} style={[styles.btn, row, { flex: 1, borderColor: colors.primaryLine, backgroundColor: colors.primarySoft }]}>
                    <Ionicons name="earth-outline" size={15} color={colors.primary} /><Text style={{ color: colors.primary, fontSize: 14, fontWeight: W.bold }}>{c.submit}</Text>
                  </Pressable>
                ) : (
                  <Pressable testID="world-unpublish" accessibilityRole="button" disabled={!!busy} onPress={() => void changeStatus('unpublish')} style={[styles.btn, row, { flex: 1, borderColor: colors.glassLine, backgroundColor: colors.glass }]}>
                    <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: W.semibold }}>{c.unpublish}</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  pill: { alignItems: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, marginRight: 8 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14.5 },
  notice: { borderWidth: 1, borderRadius: 12, padding: 10, fontSize: 12.5, lineHeight: 18, marginTop: 12 },
  aiCard: { borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 14 },
  aiBadge: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  smallBtn: { alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 19 },
  bar: { height: 6, borderRadius: 3, marginTop: 6, overflow: 'hidden' },
  chip: { alignItems: 'center', gap: 3, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  indexItem: { alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },
  section: { borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 12 },
  sectionIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  guide: { fontSize: 12.5, lineHeight: 18, borderRadius: 10, padding: 10 },
  group: { borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8 },
  add: { alignSelf: 'flex-start', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginTop: 2 },
  btn: { alignItems: 'center', justifyContent: 'center', gap: 6, height: 46, paddingHorizontal: 16, borderRadius: 23, borderWidth: 1 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingTop: 10 },
});
