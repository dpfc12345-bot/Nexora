import React, { useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { AiCharacter } from '@nexora/shared';
import { useAuth } from '@/contexts/AuthContext';
import { useChat } from '@/contexts/ChatContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { useDiscoveryQuery } from '@/lib/api-hooks';
import { Avatar, Chip, StatePanel, W } from '@/components/NexoraUI';

const ALL = '__all__';

export default function DiscoverScreen() {
  const { user, status } = useAuth();
  // Keyed by user so search and filters reset on account change.
  return <DiscoverInner key={user?.id ?? 'none'} enabled={status === 'signed-in'} />;
}

function DiscoverInner({ enabled }: { enabled: boolean }) {
  const discovery = useDiscoveryQuery(enabled);
  const chat = useChat();
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<string>(ALL);
  const ar = locale === 'ar';
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  const copy = ar ? {
    title: 'اكتشف', sub: 'شخصيات خيالية مُنشأة بالذكاء الاصطناعي', search: 'ابحث بالاسم أو الوصف أو الاهتمام', all: 'الكل',
    continue: 'تابع المحادثة', chat: 'محادثة', profile: 'الملف', loading: 'جارٍ العثور على الشخصيات',
    error: 'تعذّر تحميل الاكتشاف', retry: 'إعادة المحاولة', empty: 'لا توجد شخصيات جديدة الآن', emptyBody: 'الشخصيات التي اخترتها بإعجاب أو تخطٍّ لا تظهر هنا مجددًا. محادثاتك متاحة في المحادثات.',
    noMatch: 'لا توجد نتائج', noMatchBody: 'جرّب كلمة أخرى أو امسح عوامل التصفية.', clear: 'مسح البحث', chats: 'المحادثات', clearSearch: 'مسح',
    count: (n: number, t: number) => (n === t ? `${t} شخصيات` : `${n} من ${t}`),
  } : {
    title: 'Discover', sub: 'Fictional, AI-generated characters', search: 'Search name, description or interest', all: 'All',
    continue: 'Continue chatting', chat: 'Chat', profile: 'Profile', loading: 'Finding characters',
    error: 'Discovery could not load', retry: 'Try again', empty: 'No new characters right now', emptyBody: 'Characters you’ve liked or passed don’t reappear here. Your conversations stay in Chats.',
    noMatch: 'No matches', noMatchBody: 'Try another word or clear the filters.', clear: 'Clear search', chats: 'Open Chats', clearSearch: 'Clear',
    count: (n: number, t: number) => (n === t ? `${t} ${t === 1 ? 'character' : 'characters'}` : `${n} of ${t}`),
  };

  const characters = useMemo(() => discovery.data ?? [], [discovery.data]);
  const facets = useMemo(() => {
    const counts = new Map<string, number>();
    characters.forEach((c) => c.interests.forEach((i) => counts.set(i, (counts.get(i) ?? 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);
  }, [characters]);
  const activeFilter = filter !== ALL && facets.includes(filter) ? filter : ALL;
  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return characters.filter((c) => {
      if (activeFilter !== ALL && !c.interests.includes(activeFilter)) return false;
      if (!q) return true;
      return [c.name, c.bio, c.occupation, ...c.interests].some((f) => f.toLocaleLowerCase().includes(q));
    });
  }, [characters, query, activeFilter]);

  const header = (
    <View>
      <View style={[styles.titleRow, row]}>
        <Text style={[styles.title, { color: colors.foreground }]}>{copy.title}</Text>
        {!!characters.length && <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>{copy.count(visible.length, characters.length)}</Text>}
      </View>
      <Text style={[styles.sub, { color: colors.mutedForeground, textAlign: ta }]}>{copy.sub}</Text>

      {chat.threads.length > 0 && (
        <View style={{ marginBottom: 14 }}>
          <Text style={[styles.section, { color: colors.foreground, textAlign: ta }]}>{copy.continue}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.recentRow, row]}>
            {chat.threads.map((t) => {
              const last = t.turns[t.turns.length - 1];
              return (
                <Pressable key={t.character.id} testID={`recent-chat-${t.character.id}`} accessibilityRole="button" accessibilityLabel={`${copy.continue}, ${t.character.name}`} onPress={() => router.push(`/chat/${t.character.id}`)} style={({ pressed }) => [styles.recentCard, { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.8 : 1 }, row]}>
                  <Avatar portrait={t.character.portrait} name={t.character.name} size={36} />
                  <View style={{ width: 150 }}>
                    <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 14, textAlign: ta }}>{t.character.name}</Text>
                    <Text numberOfLines={1} style={{ color: colors.mutedForeground, fontSize: 12, textAlign: ta }}>{last?.content}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      <View style={[styles.search, { backgroundColor: colors.card, borderColor: colors.border }, row]}>
        <Ionicons name="search" size={18} color={colors.mutedForeground} />
        <TextInput testID="discover-search" value={query} onChangeText={setQuery} placeholder={copy.search} placeholderTextColor={colors.mutedForeground} accessibilityLabel={copy.search} autoCorrect={false} returnKeyType="search" style={[styles.searchInput, { color: colors.foreground, textAlign: ta }]} />
        {query.length > 0 && (
          <Pressable testID="discover-search-clear" accessibilityRole="button" accessibilityLabel={copy.clearSearch} onPress={() => setQuery('')} hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={colors.mutedForeground} />
          </Pressable>
        )}
      </View>
      {facets.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, row]}>
          <Chip testID="filter-all" label={copy.all} selected={activeFilter === ALL} onPress={() => setFilter(ALL)} />
          {facets.map((f) => <Chip key={f} testID={`filter-${f}`} label={f} selected={activeFilter === f} onPress={() => setFilter(activeFilter === f ? ALL : f)} />)}
        </ScrollView>
      )}
    </View>
  );

  let body: React.ReactNode = null;
  if (discovery.isPending) {
    body = (
      <View accessibilityLabel={copy.loading}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, row]}>
            <View style={[styles.skelAvatar, { backgroundColor: colors.muted }]} />
            <View style={{ flex: 1, gap: 8 }}>
              <View style={[styles.skelLine, { backgroundColor: colors.muted, width: '45%' }]} />
              <View style={[styles.skelLine, { backgroundColor: colors.muted, width: '90%' }]} />
              <View style={[styles.skelLine, { backgroundColor: colors.muted, width: '70%' }]} />
            </View>
          </View>
        ))}
      </View>
    );
  } else if (discovery.isError) {
    body = <StatePanel icon={<Ionicons name="cloud-offline-outline" size={22} color={colors.primary} />} title={copy.error} body={(discovery.error as Error)?.message || copy.retry} action={copy.retry} onAction={() => void discovery.refetch()} testID="discovery-retry" />;
  } else if (characters.length === 0) {
    body = <StatePanel icon={<Ionicons name="compass-outline" size={22} color={colors.primary} />} title={copy.empty} body={copy.emptyBody} action={chat.threads.length ? copy.chats : copy.retry} onAction={() => (chat.threads.length ? router.navigate('/chats') : void discovery.refetch())} testID="discovery-empty-action" />;
  } else if (visible.length === 0) {
    body = <StatePanel icon={<Ionicons name="search-outline" size={22} color={colors.primary} />} title={copy.noMatch} body={copy.noMatchBody} action={copy.clear} onAction={() => { setQuery(''); setFilter(ALL); }} testID="discover-clear" />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="dark" />
      <FlatList
        data={body ? [] : visible}
        keyExtractor={(c) => c.id}
        ListHeaderComponent={header}
        ListEmptyComponent={body ? <View>{body}</View> : undefined}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <CharacterCard
            character={item}
            hasChat={!!chat.getThread(item.id)?.turns.length}
            highlight={activeFilter}
            onProfile={() => router.push(`/profile/${item.id}`)}
            onChat={() => router.push(`/chat/${item.id}`)}
            labels={{ chat: copy.chat, profile: copy.profile, resume: copy.continue }}
          />
        )}
      />
    </View>
  );
}

function CharacterCard({ character: c, hasChat, highlight, onProfile, onChat, labels }: {
  character: AiCharacter; hasChat: boolean; highlight: string; onProfile: () => void; onChat: () => void; labels: { chat: string; profile: string; resume: string };
}) {
  const colors = useColors();
  const { isRTL } = useLocale();
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  const tags = [...c.interests].sort((a, b) => (a === highlight ? -1 : b === highlight ? 1 : 0)).slice(0, 3);
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, row]}>
      <Pressable testID={`open-profile-${c.id}`} accessibilityRole="button" accessibilityLabel={`${labels.profile}, ${c.name}`} onPress={onProfile}>
        <Avatar portrait={c.portrait} name={c.name} size={76} radius={18} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Pressable onPress={onProfile} accessibilityRole="button" accessibilityLabel={`${labels.profile}, ${c.name}`}>
          <View style={[row, { alignItems: 'baseline', gap: 6 }]}>
            <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.bold, fontSize: 17, flexShrink: 1 }}>{c.name}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>{c.age}</Text>
          </View>
          <Text numberOfLines={1} style={{ color: colors.primary, fontWeight: W.medium, fontSize: 13, marginTop: 1, textAlign: ta }}>{c.occupation} · {c.city}</Text>
          <Text numberOfLines={2} style={{ color: colors.secondaryForeground, fontSize: 14, lineHeight: 20, marginTop: 5, textAlign: ta }}>{c.bio}</Text>
        </Pressable>
        <View style={[styles.tagRow, row]}>{tags.map((t) => <Chip key={t} label={t} />)}</View>
        <View style={[styles.actions, row]}>
          <Pressable testID={`chat-${c.id}`} accessibilityRole="button" accessibilityLabel={`${hasChat ? labels.resume : labels.chat}, ${c.name}`} onPress={onChat} style={({ pressed }) => [styles.chatBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }, row]}>
            <Ionicons name="chatbubble-ellipses" size={15} color={colors.primaryForeground} />
            <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold, fontSize: 14 }}>{hasChat ? labels.resume : labels.chat}</Text>
          </Pressable>
          <Pressable testID={`profile-${c.id}`} accessibilityRole="button" accessibilityLabel={`${labels.profile}, ${c.name}`} onPress={onProfile} style={({ pressed }) => [styles.ghostBtn, { borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}>
            <Text style={{ color: colors.primary, fontWeight: W.semibold, fontSize: 14 }}>{labels.profile}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  list: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, width: '100%', maxWidth: 640, alignSelf: 'center' },
  titleRow: { alignItems: 'baseline', justifyContent: 'space-between' },
  title: { fontSize: 30, fontWeight: W.bold, letterSpacing: -0.6 },
  sub: { fontSize: 13, marginTop: 2, marginBottom: 14 },
  section: { fontSize: 13, fontWeight: W.semibold, marginBottom: 8 },
  recentRow: { gap: 8 },
  recentCard: { alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 10 },
  search: { height: 46, borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, alignItems: 'center', gap: 9 },
  searchInput: { flex: 1, fontSize: 15, height: '100%' },
  chips: { gap: 7, paddingVertical: 12 },
  card: { borderWidth: 1, borderRadius: 18, padding: 12, gap: 13, marginBottom: 10 },
  tagRow: { flexWrap: 'wrap', gap: 5, marginTop: 8 },
  actions: { gap: 8, marginTop: 11, alignItems: 'center' },
  chatBtn: { height: 38, borderRadius: 19, paddingHorizontal: 16, alignItems: 'center', gap: 6 },
  ghostBtn: { height: 38, borderRadius: 19, paddingHorizontal: 14, borderWidth: 1, justifyContent: 'center' },
  skelAvatar: { width: 76, height: 76, borderRadius: 18 },
  skelLine: { height: 11, borderRadius: 6 },
});
