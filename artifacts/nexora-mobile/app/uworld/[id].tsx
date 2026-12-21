import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { WORLD_COPY } from '@/components/world-copy';
import { WORLD_EDIT_COPY } from '@/components/world-edit-copy';
import { UserWorldCover } from '@/components/UserWorldArt';
import { ReportSheet } from '@/components/ShortsFeed';
import { Skeleton, StatePanel, W } from '@/components/NexoraUI';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { usePublicWorldQuery } from '@/lib/api-hooks';

/** 사용자가 만든 공개 세계관 상세: 설정집 내용, 작가, 신고. */
export default function UserWorldScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  const c = pick(locale, WORLD_COPY);
  const e = pick(locale, WORLD_EDIT_COPY);
  const query = usePublicWorldQuery(id);
  const [reporting, setReporting] = useState(false);
  const w = query.data?.world;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/studio'));

  const section = (label: string, body: React.ReactNode) => (
    <View style={[styles.block, { borderColor: colors.border }]}>
      <Text style={[styles.label, { color: colors.mutedForeground, textAlign: ta }]}>{label}</Text>
      {typeof body === 'string' ? <Text style={{ color: colors.secondaryForeground, fontSize: 15, lineHeight: 22, textAlign: ta }}>{body}</Text> : body}
    </View>
  );

  const pairs = (list: { title: string; body: string }[]) => (
    <View style={{ gap: 8 }}>
      {list.map((g, i) => (
        <View key={`${g.title}-${i}`}>
          <Text style={{ color: colors.foreground, fontSize: 14.5, fontWeight: W.semibold, textAlign: ta }}>{g.title}</Text>
          <Text style={{ color: colors.secondaryForeground, fontSize: 14, lineHeight: 20, textAlign: ta }}>{g.body}</Text>
        </View>
      ))}
    </View>
  );
  const numbered = (list: string[]) => (
    <View>
      {list.map((r, i) => (
        <View key={`${r}-${i}`} style={[row, { gap: 10, marginTop: i ? 8 : 0 }]}>
          <Text style={{ color: colors.primary, fontWeight: W.semibold, fontSize: 13, width: 16 }}>{i + 1}</Text>
          <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 15, lineHeight: 22, textAlign: ta }}>{r}</Text>
        </View>
      ))}
    </View>
  );

  return (
    <View testID={w ? `uworld-screen-${w.id}` : 'uworld-screen'} style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style="light" />
      <View style={[styles.header, row, { paddingTop: topInset + 6, borderColor: colors.border }]}>
        <Pressable testID="uworld-back" accessibilityRole="button" accessibilityLabel={c.back} onPress={goBack} style={styles.iconBtn}>
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.foreground} />
        </Pressable>
        <Text numberOfLines={1} style={{ flex: 1, color: colors.foreground, fontSize: 16, fontWeight: W.semibold, textAlign: ta }}>{w?.name ?? ''}</Text>
        {w ? (w.mine ? (
          <Pressable testID="uworld-edit" accessibilityRole="button" accessibilityLabel={c.edit} onPress={() => router.push(`/world-edit?id=${encodeURIComponent(w.id)}`)} style={styles.iconBtn}><Ionicons name="pencil" size={19} color={colors.primary} /></Pressable>
        ) : (
          <Pressable testID="uworld-report" accessibilityRole="button" accessibilityLabel={c.report} onPress={() => setReporting(true)} style={styles.iconBtn}><Ionicons name="flag-outline" size={19} color={colors.mutedForeground} /></Pressable>
        )) : null}
      </View>
      {!w ? (query.isPending ? (
        <View style={{ padding: 16, gap: 12 }}><Skeleton style={{ height: 110, borderRadius: 18 }} /><Skeleton style={{ height: 160, borderRadius: 16 }} /></View>
      ) : (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <StatePanel icon={<Ionicons name="planet-outline" size={22} color={colors.primary} />} title={c.notFound} body={c.notFoundBody} action={c.home} onAction={() => router.replace('/')} testID="uworld-not-found" />
        </View>
      )) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 + insets.bottom, alignItems: 'center' }}>
          <View style={{ width: '100%', maxWidth: 720 }}>
            <View style={[styles.hero, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
              <UserWorldCover id={w.id} url={w.coverUrl} scrim={0.86} />
              <Text style={{ color: colors.accent, fontSize: 12.5, fontWeight: W.semibold, textAlign: ta }}>{w.genre}</Text>
              <Text testID="uworld-name" style={{ color: colors.onImage, fontSize: 24, fontWeight: W.bold, letterSpacing: -0.4, marginTop: 4, textAlign: ta }}>{w.name}</Text>
              {w.tagline ? <Text style={{ color: colors.onImageMuted, fontSize: 14.5, marginTop: 4, textAlign: ta }}>{w.tagline}</Text> : null}
              <View style={[row, { alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' }]}>
                {w.author ? (
                  <Pressable testID="uworld-author" accessibilityRole="link" onPress={() => router.push(`/author/${w.author!.id}`)} style={[styles.chip, row, { borderColor: colors.glassLine, backgroundColor: colors.glass }]}>
                    <Ionicons name="person-circle-outline" size={14} color={colors.accent} />
                    <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 12, fontWeight: W.semibold }}>{c.by(w.author.name)}</Text>
                  </Pressable>
                ) : null}
                <Text style={{ color: colors.onImageMuted, fontSize: 12 }}>{c.usedBy(w.characters)}</Text>
              </View>
            </View>
            {w.data.tone ? section(e.tone, w.data.tone) : null}
            {w.data.era ? section(c.era, w.data.era) : null}
            {section(c.place, w.data.place)}
            {w.data.places?.length ? section(e.places, pairs(w.data.places.map((p) => ({ title: p.name, body: p.about })))) : null}
            {w.data.history ? section(e.history, w.data.history) : null}
            {w.data.powers ? section(e.powers, w.data.powers) : null}
            {w.data.society ? section(e.society, w.data.society) : null}
            {w.data.groups?.length ? section(c.groups, pairs(w.data.groups.map((g) => ({ title: g.name, body: g.about })))) : null}
            {w.data.premise ? section(c.premise, w.data.premise) : null}
            {w.data.hooks?.length ? section(e.hooks, numbered(w.data.hooks)) : null}
            {w.data.rules?.length ? section(c.rules, numbered(w.data.rules)) : null}
            {w.data.avoid?.length ? section(e.avoid, w.data.avoid.join(' · ')) : null}
            {w.data.terms?.length ? section(e.terms, pairs(w.data.terms.map((t) => ({ title: t.word, body: t.meaning })))) : null}
            {w.data.narration ? section(c.narration, w.data.narration) : null}
          </View>
        </ScrollView>
      )}
      <ReportSheet endpoint={reporting && w ? `/v1/worlds/public/${encodeURIComponent(w.id)}/report` : null} alreadyText={c.reportAlready} onClose={() => setReporting(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  hero: { borderWidth: 1, borderRadius: 18, padding: 16, minHeight: 230, overflow: 'hidden', justifyContent: 'flex-end' },
  chip: { alignItems: 'center', gap: 4, maxWidth: 220, borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  block: { marginTop: 18, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth },
  label: { fontSize: 12.5, fontWeight: W.semibold, letterSpacing: 0.3, marginBottom: 6 },
});
