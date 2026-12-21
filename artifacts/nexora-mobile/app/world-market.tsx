import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { UserWorldListResponse } from '@nexora/shared';
import { AUTHOR_COPY } from '@/components/author-copy';
import { WORLD_COPY } from '@/components/world-copy';
import { UserWorldCover } from '@/components/UserWorldArt';
import { Chip, Skeleton, StatePanel, W } from '@/components/NexoraUI';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { apiRequest } from '@/lib/query-client';

/** 세계관 마켓: 공개된 사용자 세계관을 검색·장르·정렬로 둘러본다. (가격은 아직 없다 — 누르면 상세로) */
export default function WorldMarketScreen() {
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  const c = pick(locale, WORLD_COPY);
  const ac = pick(locale, AUTHOR_COPY);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [genre, setGenre] = useState<string | null>(null);
  const [sort, setSort] = useState<'new' | 'popular'>('new');
  // 입력이 잠깐 멈추면 검색한다
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 300); return () => clearTimeout(t); }, [text]);
  const qs = new URLSearchParams({ ...(q ? { q } : {}), ...(genre ? { genre } : {}), ...(sort === 'popular' ? { sort } : {}) }).toString();
  const query = useQuery<UserWorldListResponse>({ queryKey: ['world-market', q, genre ?? '', sort], queryFn: () => apiRequest<UserWorldListResponse>(`/v1/worlds/public${qs ? `?${qs}` : ''}`), staleTime: 30_000, placeholderData: (old) => old });
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/studio'));
  const wrapW = Math.min(width, 960);
  const cols = wrapW >= 820 ? 4 : wrapW >= 560 ? 3 : 2;
  const cardW = Math.floor((wrapW - 32 - (cols - 1) * 10) / cols);
  const worlds = query.data?.worlds ?? [];
  const filtering = !!q || !!genre;

  return (
    <View testID="world-market" style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style="light" />
      <View style={[styles.header, row, { paddingTop: topInset + 6, borderColor: colors.border }]}>
        <Pressable testID="market-back" accessibilityRole="button" accessibilityLabel={c.back} onPress={goBack} style={styles.iconBtn}>
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.foreground} />
        </Pressable>
        <Text style={{ flex: 1, color: colors.foreground, fontSize: 16, fontWeight: W.semibold, textAlign: ta }}>{c.market}</Text>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 32 + insets.bottom, alignItems: 'center' }}>
        <View style={{ width: wrapW, paddingHorizontal: 16 }}>
          <Text style={{ color: colors.mutedForeground, fontSize: 13, lineHeight: 19, marginTop: 12, textAlign: ta }}>{c.marketSub}</Text>
          <View style={[styles.search, row, { borderColor: colors.glassLine, backgroundColor: colors.glass }]}>
            <Ionicons name="search" size={17} color={colors.mutedForeground} />
            <TextInput testID="market-search" value={text} onChangeText={setText} maxLength={40} placeholder={c.searchPh} placeholderTextColor={colors.mutedForeground} returnKeyType="search"
              style={{ flex: 1, color: colors.foreground, fontSize: 15, paddingVertical: 10, textAlign: ta }} />
            {text ? <Pressable accessibilityRole="button" accessibilityLabel={c.remove} hitSlop={8} onPress={() => setText('')}><Ionicons name="close-circle" size={18} color={colors.mutedForeground} /></Pressable> : null}
          </View>
          {query.data?.genres?.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[row, { gap: 8, paddingVertical: 2 }]} style={{ marginTop: 10 }}>
              <Chip testID="market-genre-all" label={c.allGenres} selected={!genre} onPress={() => setGenre(null)} />
              {query.data.genres.map((g) => <Chip key={g} testID={`market-genre-${g}`} label={g} selected={genre === g} onPress={() => setGenre(genre === g ? null : g)} />)}
            </ScrollView>
          ) : null}
          <View style={[row, { gap: 8, marginTop: 10, marginBottom: 12 }]}>
            {(['new', 'popular'] as const).map((k) => (
              <Pressable key={k} testID={`market-sort-${k}`} accessibilityRole="button" accessibilityState={{ selected: sort === k }} onPress={() => setSort(k)}>
                <Text style={{ color: sort === k ? colors.primary : colors.mutedForeground, fontSize: 13, fontWeight: sort === k ? W.bold : W.medium }}>{k === 'new' ? c.sortNew : c.sortPopular}</Text>
              </Pressable>
            ))}
          </View>

          {query.isPending ? (
            <View style={[row, { flexWrap: 'wrap', gap: 10 }]}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} style={{ width: cardW, height: 140, borderRadius: 16 }} />)}</View>
          ) : query.isError ? (
            <StatePanel title={c.fail} body={c.fail} action={c.back} onAction={() => void query.refetch()} testID="market-retry" />
          ) : worlds.length === 0 ? (
            <Text testID="market-empty" style={{ color: colors.mutedForeground, fontSize: 14, lineHeight: 20, marginTop: 24, textAlign: 'center' }}>{filtering ? c.noResults : c.marketEmpty}</Text>
          ) : (
            <View style={[row, { flexWrap: 'wrap', gap: 10 }]}>
              {worlds.map((w) => (
                <Pressable key={w.id} testID={`market-world-${w.id}`} accessibilityRole="button" accessibilityLabel={w.name} onPress={() => router.push({ pathname: '/uworld/[id]', params: { id: w.id } })}
                  style={({ pressed }) => [styles.card, { width: cardW, borderColor: colors.glassLine, backgroundColor: colors.card, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
                  <UserWorldCover id={w.id} url={w.coverUrl} />
                  <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 11.5, fontWeight: W.semibold, textAlign: ta }}>{w.genre}</Text>
                  <Text numberOfLines={2} style={{ color: colors.onImage, fontSize: 15.5, fontWeight: W.bold, marginTop: 3, textAlign: ta }}>{w.name}</Text>
                  {w.tagline ? <Text numberOfLines={2} style={{ color: colors.onImageMuted, fontSize: 12.5, lineHeight: 17, marginTop: 4, textAlign: ta }}>{w.tagline}</Text> : null}
                  {w.author ? <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 11.5, textAlign: ta }}>{ac.by(w.author.name)}</Text> : null}
                  <Text style={{ color: colors.onImageMuted, fontSize: 11.5, marginTop: 2, textAlign: ta }}>{c.usedBy(w.characters)}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  search: { alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, marginTop: 12 },
  card: { height: 178, borderWidth: 1, borderRadius: 16, padding: 12, overflow: 'hidden', justifyContent: 'flex-end' },
});
