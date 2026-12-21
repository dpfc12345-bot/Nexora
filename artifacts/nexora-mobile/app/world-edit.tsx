import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { USER_WORLD_COVERS, USER_WORLD_LIMITS, type MyUserWorld, type UserWorld, type UserWorldCoverKey, type UserWorldSaveResponse } from '@nexora/shared';
import { USER_WORLD_ART, userWorldCoverKey } from '@/components/UserWorldArt';
import { WORLD_COPY } from '@/components/world-copy';
import { StatePanel, W } from '@/components/NexoraUI';
import { useAuth } from '@/contexts/AuthContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { useMyWorldsQuery } from '@/lib/api-hooks';
import { ApiError, apiRequest, queryClient } from '@/lib/query-client';

type Draft = { cover?: UserWorldCoverKey; name: string; genre: string; tagline: string; era: string; place: string; premise: string; narration: string; groups: { name: string; about: string }[]; rules: string[] };
const EMPTY: Draft = { name: '', genre: '', tagline: '', era: '', place: '', premise: '', narration: '', groups: [], rules: [] };
const toDraft = (w: UserWorld): Draft => ({ ...(w.cover ? { cover: w.cover } : {}), name: w.name, genre: w.genre, tagline: w.tagline ?? '', era: w.era ?? '', place: w.place, premise: w.premise ?? '', narration: w.narration ?? '', groups: w.groups ?? [], rules: w.rules ?? [] });
const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();
const toData = (d: Draft): UserWorld => {
  const groups = d.groups.map((g) => ({ name: oneLine(g.name), about: oneLine(g.about) })).filter((g) => g.name && g.about);
  const rules = d.rules.map(oneLine).filter(Boolean);
  return {
    name: oneLine(d.name), genre: oneLine(d.genre), place: d.place.trim(), ...(d.cover ? { cover: d.cover } : {}),
    ...(oneLine(d.tagline) ? { tagline: oneLine(d.tagline) } : {}), ...(oneLine(d.era) ? { era: oneLine(d.era) } : {}),
    ...(groups.length ? { groups } : {}), ...(d.premise.trim() ? { premise: d.premise.trim() } : {}), ...(rules.length ? { rules } : {}), ...(d.narration.trim() ? { narration: d.narration.trim() } : {}),
  };
};
const newWorldId = () => `uw-${Array.from({ length: 18 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`;

/** 내 세계관 만들기·고치기 (?id=uw-…). 저장 → 공개 신청 → 운영팀 심사. */
export default function WorldEditScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  const c = pick(locale, WORLD_COPY);
  const mine = useMyWorldsQuery(!!user);
  const [id] = useState(() => (typeof params.id === 'string' && params.id ? params.id : newWorldId()));
  const existing = mine.data?.worlds.find((w) => w.id === id);
  const [saved, setSaved] = useState<MyUserWorld | undefined>();
  const current = saved ?? existing;
  const [d, setD] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState<'save' | 'status' | 'delete' | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [askDelete, setAskDelete] = useState(false);
  useEffect(() => { if (existing) setD(toDraft(existing.data)); }, [existing?.id, existing?.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((old) => ({ ...old, [k]: v }));
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/studio'));
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['/v1/worlds/mine'] }), queryClient.invalidateQueries({ queryKey: ['/v1/worlds/public'] })]);
  const errorText = (e: unknown) => {
    const code = e instanceof ApiError ? e.code : undefined;
    return code === 'WORLD_REAL_PERSON_BLOCKED' ? c.blockedReal : code === 'WORLD_MINOR_BLOCKED' ? c.blockedMinor : code === 'WORLD_LIMIT' ? c.limit : code === 'INVALID_WORLD' ? c.required : code === 'MEMBER_REQUIRED' ? c.memberOnly : c.fail;
  };

  const save = async (): Promise<MyUserWorld | null> => {
    const data = toData(d);
    if ([...data.name].length < 2 || !data.genre || [...data.place].length < 2) { setNote({ text: c.required, bad: true }); return null; }
    setBusy('save'); setNote(null);
    try {
      const res = await apiRequest<UserWorldSaveResponse>(`/v1/worlds/${id}`, { method: 'PUT', body: JSON.stringify({ data }) });
      setSaved(res.world); await refresh(); setNote({ text: c.saved });
      return res.world;
    } catch (e) { setNote({ text: errorText(e), bad: true }); return null; } finally { setBusy(null); }
  };
  const changeStatus = async (action: 'submit' | 'unpublish') => {
    // 공개 신청은 지금 화면의 내용을 먼저 저장한 뒤에
    if (action === 'submit' && !(await save())) return;
    setBusy('status');
    try {
      const res = await apiRequest<UserWorldSaveResponse>(`/v1/worlds/${id}/${action}`, { method: 'POST' });
      setSaved(res.world); await refresh(); setNote(null);
    } catch (e) { setNote({ text: errorText(e), bad: true }); } finally { setBusy(null); }
  };
  const remove = async () => {
    setBusy('delete');
    try { await apiRequest(`/v1/worlds/${id}`, { method: 'DELETE' }); await refresh(); goBack(); } catch (e) { setNote({ text: errorText(e), bad: true }); setBusy(null); }
  };

  const input = (key: 'name' | 'genre' | 'tagline' | 'era' | 'place' | 'premise' | 'narration', label: string, ph: string, max: number, multiline = false) => (
    <View>
      <Text style={[styles.label, { color: colors.foreground, textAlign: ta }]}>{label}</Text>
      <TextInput testID={`world-${key}`} value={d[key]} onChangeText={(v) => set(key, v)} maxLength={max} multiline={multiline} placeholder={ph} placeholderTextColor={colors.mutedForeground}
        style={[styles.input, multiline ? { minHeight: 84, textAlignVertical: 'top' } : null, { color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.glass, textAlign: ta }]} />
    </View>
  );
  const tone = current?.status === 'PUBLISHED' ? colors.primary : current?.status === 'REJECTED' ? colors.destructive : colors.accent;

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
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 40 + insets.bottom, alignItems: 'center' }}>
          <View style={{ width: '100%', maxWidth: 640 }}>
            <Text style={{ color: colors.mutedForeground, fontSize: 13, lineHeight: 19, textAlign: ta }}>{c.editSub}</Text>
            {current?.status === 'REJECTED' && current.reviewNote ? <Text testID="world-rejected" style={[styles.notice, { color: colors.destructive, borderColor: colors.destructive, textAlign: ta }]}>{c.rejectedWhy(current.reviewNote)}</Text> : null}
            {current?.status === 'PENDING' ? <Text style={[styles.notice, { color: colors.secondaryForeground, borderColor: colors.glassLine, textAlign: ta }]}>{c.pendingNote}</Text> : null}
            {current?.status === 'PUBLISHED' ? <Text style={[styles.notice, { color: colors.secondaryForeground, borderColor: colors.glassLine, textAlign: ta }]}>{c.publicEditNote}</Text> : null}

            <Text style={[styles.label, { color: colors.foreground, textAlign: ta }]}>{c.cover}</Text>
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

            {input('name', c.name, c.namePh, 30)}
            {input('genre', c.genre, c.genrePh, 30)}
            {input('tagline', c.tagline, c.taglinePh, 80)}
            {input('era', c.era, c.eraPh, 120)}
            {input('place', c.place, c.placePh, 300, true)}

            <Text style={[styles.label, { color: colors.foreground, textAlign: ta }]}>{c.groups}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 12, marginBottom: 6, textAlign: ta }}>{c.groupsSub}</Text>
            {d.groups.map((g, i) => (
              <View key={i} style={[styles.group, { borderColor: colors.glassLine, backgroundColor: colors.card }]}>
                <View style={[row, { gap: 8, alignItems: 'center' }]}>
                  <TextInput testID={`world-group-name-${i}`} value={g.name} onChangeText={(v) => set('groups', d.groups.map((x, j) => (j === i ? { ...x, name: v } : x)))} maxLength={30} placeholder={c.groupName} placeholderTextColor={colors.mutedForeground}
                    style={[styles.input, { flex: 1, color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.glass, textAlign: ta }]} />
                  <Pressable accessibilityRole="button" accessibilityLabel={c.remove} hitSlop={8} onPress={() => set('groups', d.groups.filter((_x, j) => j !== i))}><Ionicons name="close-circle-outline" size={22} color={colors.mutedForeground} /></Pressable>
                </View>
                <TextInput testID={`world-group-about-${i}`} value={g.about} onChangeText={(v) => set('groups', d.groups.map((x, j) => (j === i ? { ...x, about: v } : x)))} maxLength={160} placeholder={c.groupAbout} placeholderTextColor={colors.mutedForeground}
                  style={[styles.input, { marginTop: 6, color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.glass, textAlign: ta }]} />
              </View>
            ))}
            {d.groups.length < USER_WORLD_LIMITS.groups ? (
              <Pressable testID="world-add-group" accessibilityRole="button" onPress={() => set('groups', [...d.groups, { name: '', about: '' }])} style={[styles.add, row, { borderColor: colors.primaryLine }]}>
                <Ionicons name="add" size={16} color={colors.primary} /><Text style={{ color: colors.primary, fontSize: 13, fontWeight: W.semibold }}>{c.addGroup}</Text>
              </Pressable>
            ) : null}

            {input('premise', c.premise, c.premisePh, 600, true)}

            <Text style={[styles.label, { color: colors.foreground, textAlign: ta }]}>{c.rules}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 12, marginBottom: 6, textAlign: ta }}>{c.rulesSub}</Text>
            {d.rules.map((r, i) => (
              <View key={i} style={[row, { gap: 8, alignItems: 'center', marginBottom: 6 }]}>
                <TextInput testID={`world-rule-${i}`} value={r} onChangeText={(v) => set('rules', d.rules.map((x, j) => (j === i ? v : x)))} maxLength={120} placeholder={c.rulePh} placeholderTextColor={colors.mutedForeground}
                  style={[styles.input, { flex: 1, color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.glass, textAlign: ta }]} />
                <Pressable accessibilityRole="button" accessibilityLabel={c.remove} hitSlop={8} onPress={() => set('rules', d.rules.filter((_x, j) => j !== i))}><Ionicons name="close-circle-outline" size={22} color={colors.mutedForeground} /></Pressable>
              </View>
            ))}
            {d.rules.length < USER_WORLD_LIMITS.rules ? (
              <Pressable testID="world-add-rule" accessibilityRole="button" onPress={() => set('rules', [...d.rules, ''])} style={[styles.add, row, { borderColor: colors.primaryLine }]}>
                <Ionicons name="add" size={16} color={colors.primary} /><Text style={{ color: colors.primary, fontSize: 13, fontWeight: W.semibold }}>{c.addRule}</Text>
              </Pressable>
            ) : null}

            {input('narration', c.narration, c.narrationPh, 300, true)}

            {note ? <Text testID="world-note" accessibilityLiveRegion="polite" style={{ color: note.bad ? colors.destructive : colors.mutedForeground, fontSize: 13, marginTop: 12, textAlign: ta }}>{note.text}</Text> : null}
            <View style={[row, { gap: 8, marginTop: 16, flexWrap: 'wrap' }]}>
              <Pressable testID="world-save" accessibilityRole="button" disabled={!!busy} onPress={() => void save()} style={[styles.btn, row, { backgroundColor: colors.primary, borderColor: colors.primary, opacity: busy ? 0.7 : 1 }]}>
                {busy === 'save' ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : null}
                <Text style={{ color: colors.primaryForeground, fontSize: 14.5, fontWeight: W.bold }}>{busy === 'save' ? c.saving : c.save}</Text>
              </Pressable>
              {!current || current.status === 'PRIVATE' || current.status === 'REJECTED' ? (
                <Pressable testID="world-submit" accessibilityRole="button" disabled={!!busy} onPress={() => void changeStatus('submit')} style={[styles.btn, row, { borderColor: colors.primaryLine, backgroundColor: colors.primarySoft }]}>
                  <Ionicons name="earth-outline" size={15} color={colors.primary} /><Text style={{ color: colors.primary, fontSize: 14, fontWeight: W.bold }}>{c.submit}</Text>
                </Pressable>
              ) : (
                <Pressable testID="world-unpublish" accessibilityRole="button" disabled={!!busy} onPress={() => void changeStatus('unpublish')} style={[styles.btn, row, { borderColor: colors.glassLine, backgroundColor: colors.glass }]}>
                  <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: W.semibold }}>{c.unpublish}</Text>
                </Pressable>
              )}
            </View>
            {current ? (askDelete ? (
              <View style={{ marginTop: 18, gap: 8 }}>
                <Text style={{ color: colors.secondaryForeground, fontSize: 13, lineHeight: 19, textAlign: ta }}>{c.delAsk}</Text>
                <View style={[row, { gap: 14 }]}>
                  <Pressable testID="world-delete-go" accessibilityRole="button" disabled={!!busy} onPress={() => void remove()}><Text style={{ color: colors.destructive, fontSize: 14, fontWeight: W.bold }}>{c.del}</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={() => setAskDelete(false)}><Text style={{ color: colors.mutedForeground, fontSize: 14 }}>{c.cancel}</Text></Pressable>
                </View>
              </View>
            ) : (
              <Pressable testID="world-delete" accessibilityRole="button" onPress={() => setAskDelete(true)} style={{ marginTop: 18, alignSelf: isRTL ? 'flex-end' : 'flex-start' }}>
                <Text style={{ color: colors.destructive, fontSize: 13.5 }}>{c.del}</Text>
              </Pressable>
            )) : null}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  pill: { alignItems: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, marginRight: 8 },
  label: { fontSize: 14, fontWeight: W.semibold, marginTop: 18, marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15 },
  notice: { borderWidth: 1, borderRadius: 12, padding: 10, fontSize: 12.5, lineHeight: 18, marginTop: 12 },
  group: { borderWidth: 1, borderRadius: 14, padding: 10, marginBottom: 8 },
  add: { alignSelf: 'flex-start', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginTop: 2 },
  btn: { alignItems: 'center', justifyContent: 'center', gap: 6, height: 46, paddingHorizontal: 20, borderRadius: 23, borderWidth: 1 },
});
