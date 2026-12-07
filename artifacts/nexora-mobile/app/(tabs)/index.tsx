import React, { useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn } from 'react-native-reanimated';
import { characterWorlds, findCharacterWorld, rankCharactersForAudience, type AiCharacter } from '@nexora/shared';
import { useAudience } from '@/contexts/AudienceContext';
import { AudienceToggle } from '@/components/AudienceToggle';
import { WORLD_COVERS } from '@/components/WorldArt';
import { useAuth } from '@/contexts/AuthContext';
import { useChat } from '@/contexts/ChatContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { useDiscoveryQuery } from '@/lib/api-hooks';
import { Avatar, Brand, Chip, Portrait, Shade, Skeleton, StatePanel, W, nightArt } from '@/components/NexoraUI';

const ALL = '__all__';
const GAP = 12;
const PAD = 16;
const MAX = 640;

const tap = () => { if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined); };

export default function DiscoverScreen() {
  const { user } = useAuth();
  // Keyed by user so search and filters reset on account change. Guests see the public catalog.
  return <DiscoverInner key={user?.id ?? 'guest'} enabled />;
}

function DiscoverInner({ enabled }: { enabled: boolean }) {
  const discovery = useDiscoveryQuery(enabled);
  const audience = useAudience();
  const chat = useChat();
  const { user } = useAuth();
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<string>(ALL);
  const [gender, setGenderFilter] = useState<'ALL' | 'FEMALE' | 'MALE'>('ALL');
  const [style, setStyle] = useState<'ALL' | 'REALISTIC' | 'ILLUSTRATED'>('ALL');
  const [worldF, setWorldF] = useState<string>(ALL);
  const [focused, setFocused] = useState(false);
  const ar = locale === 'ar';
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  const cardW = (Math.min(width, MAX) - PAD * 2 - GAP) / 2;
  const copy = ar ? {
    eyebrow: 'الليلة في JUSTU', hero: 'محادثة جديدة.\nإحساس بالألفة.', heroBody: 'اقرأ ملفاتهم، ثم ابدأ محادثة. كل الشخصيات خيالية ومُنشأة بالذكاء الاصطناعي.',
    search: 'ابحث بالاسم أو المهنة أو الاهتمام', all: 'الكل', gAll: 'الكل', gF: 'نساء', gM: 'رجال', gLabel: 'تصفية حسب جنس الشخصية', continue: 'تابع المحادثة', chat: 'محادثة', profile: 'الملف',
    loading: 'جارٍ العثور على الشخصيات', error: 'تعذّر تحميل الاكتشاف', retry: 'إعادة المحاولة',
    empty: 'لا توجد شخصيات جديدة الآن', emptyBody: 'الشخصيات التي اخترتها بإعجاب أو تخطٍّ لا تظهر هنا مجددًا. محادثاتك متاحة في المحادثات.',
    noMatch: 'لا توجد نتائج', noMatchBody: 'جرّب كلمة أخرى أو امسح عوامل التصفية.', clear: 'مسح البحث', chats: 'افتح المحادثات', clearSearch: 'مسح',
    section: (f: string | null, g: string) => (f ? `اهتمام: ${f}` : g === 'FEMALE' ? 'نساء' : g === 'MALE' ? 'رجال' : 'كل الشخصيات'),
    signin: 'تسجيل الدخول', welcome: 'جرّب بدون تسجيل', welcomeBody: 'جرّب محادثة شخصية خيالية بالذكاء الاصطناعي الآن، وسجّل لاحقًا.', count: (n: number) => `${n}`,
  } : {
    eyebrow: 'Tonight on JUSTU', hero: 'A new conversation.\nA familiar feeling.', heroBody: 'Read who they are, then say hello. Every character is fictional and AI-generated.',
    search: 'Search name, work or interest', all: 'All', gAll: 'All', gF: 'Women', gM: 'Men', gLabel: 'Filter by character gender', continue: 'Continue', chat: 'Chat', profile: 'Profile',
    loading: 'Finding characters', error: 'Discovery could not load', retry: 'Try again',
    empty: 'No new characters right now', emptyBody: 'Characters you’ve liked or passed don’t reappear here. Your conversations stay in Chats.',
    noMatch: 'No matches', noMatchBody: 'Try another word or clear the filters.', clear: 'Clear search', chats: 'Open Chats', clearSearch: 'Clear',
    section: (f: string | null, g: string) => (f ? f : g === 'FEMALE' ? 'Women' : g === 'MALE' ? 'Men' : 'All characters'),
    signin: 'Sign in', welcome: 'Try it without signing up', welcomeBody: 'Try a fictional AI character now. Sign up later.', count: (n: number) => `${n}`,
  };

  const characters = useMemo(() => rankCharactersForAudience(discovery.data ?? [], audience.mode), [discovery.data, audience.mode]);
  const facets = useMemo(() => {
    const counts = new Map<string, number>();
    characters.forEach((c) => c.interests.forEach((i) => counts.set(i, (counts.get(i) ?? 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);
  }, [characters]);
  const activeFilter = filter !== ALL && facets.includes(filter) ? filter : ALL;
  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return characters.filter((c) => {
      if (gender !== 'ALL' && c.gender !== gender) return false;
      if (activeFilter !== ALL && !c.interests.includes(activeFilter)) return false;
      if (style !== 'ALL' && (c.visualStyle ?? 'REALISTIC') !== style) return false;
      if (worldF !== ALL && c.worldId !== worldF) return false;
      if (!q) return true;
      const w = findCharacterWorld(c.worldId);
      const wf = w ? [w.name, w.genre, w.ar.name, w.ar.genre] : [];
      return [c.name, c.bio, c.occupation, c.city, ...c.interests, ...wf].some((f) => f.toLocaleLowerCase().includes(q));
    });
  }, [characters, query, activeFilter, gender, style, worldF]);
  const filtersActive = !!query || activeFilter !== ALL || gender !== 'ALL' || style !== 'ALL' || worldF !== ALL;
  const resetAll = () => { setQuery(''); setFilter(ALL); setGenderFilter('ALL'); setStyle('ALL'); setWorldF(ALL); };
  const worldCount = (id: string) => characters.filter((c) => c.worldId === id).length;

  const header = (
    <View>
      <View style={[styles.topRow, row]}>
        <Brand compact={width < 380} />
        <AudienceToggle compact={width < 360} />
        {!user && (
          <Pressable testID="guest-sign-in" accessibilityRole="button" accessibilityLabel={copy.signin} onPress={() => router.push('/auth?mode=login&next=discover')} hitSlop={8} style={({ pressed }) => [styles.signin, width < 360 && { paddingHorizontal: 10 }, { borderColor: colors.glassLine, opacity: pressed ? 0.7 : 1 }]}>
            <Text style={{ color: colors.secondaryForeground, fontWeight: W.semibold, fontSize: 13 }}>{copy.signin}</Text>
          </Pressable>
        )}
      </View>
      {(audience.error || audience.saving) && (
        <Animated.View entering={FadeIn.duration(200)} style={[styles.audienceNote, row, { borderColor: audience.error ? colors.destructive : colors.primaryLine }]}>
          <Text accessibilityRole={audience.error ? 'alert' : undefined} accessibilityLiveRegion="polite" style={{ flex: 1, color: audience.error ? colors.destructive : colors.mutedForeground, fontSize: 12, textAlign: ta }}>
            {audience.saving ? (ar ? 'جارٍ حفظ وضع المحتوى…' : 'Saving content mode…') : audience.error}
          </Text>
          {audience.error && !audience.saving && (
            <Pressable testID="audience-retry" accessibilityRole="button" accessibilityLabel={ar ? 'إعادة محاولة وضع المحتوى' : 'Retry content mode'} disabled={audience.loading} onPress={() => { audience.retry().catch(() => undefined); }} hitSlop={8}>
              <Text style={{ color: colors.primary, fontWeight: W.semibold, fontSize: 12 }}>{copy.retry}</Text>
            </Pressable>
          )}
        </Animated.View>
      )}

      <View style={[styles.hero, { backgroundColor: colors.card }]}>
        <Image source={nightArt} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ left: '82%', top: '45%' }} transition={250} />
        <LinearGradient
          pointerEvents="none"
          colors={[colors.scrim, colors.scrimMid, colors.scrimClear]}
          locations={[0, 0.55, 1]}
          start={{ x: isRTL ? 1 : 0, y: 0.5 }}
          end={{ x: isRTL ? 0 : 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.heroBody} testID={!user ? 'guest-welcome' : undefined}>
          <Text style={{ color: colors.primary, fontWeight: W.semibold, fontSize: 12, textAlign: ta }}>{user ? copy.eyebrow : copy.welcome}</Text>
          <Text numberOfLines={2} style={[styles.heroTitle, { color: colors.onImage, textAlign: ta }]}>{copy.hero.replace('\n', ' ')}</Text>
          <Text numberOfLines={2} style={{ color: colors.onImageMuted, fontSize: 12.5, lineHeight: 17, marginTop: 4, maxWidth: 260, textAlign: ta, alignSelf: isRTL ? 'flex-end' : 'flex-start' }}>{user ? copy.heroBody : copy.welcomeBody}</Text>
        </View>
      </View>

      {chat.threads.length > 0 && (
        <View style={{ marginTop: 14 }}>
          <Text style={[styles.section, { color: colors.foreground, textAlign: ta }]}>{copy.continue}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.recentRow, row]}>
            {chat.threads.map((t) => {
              const last = t.turns[t.turns.length - 1];
              const pending = t.status === 'pending';
              return (
                <Pressable key={t.character.id} testID={`recent-chat-${t.character.id}`} accessibilityRole="button" accessibilityLabel={`${copy.continue}, ${t.character.name}`} onPress={() => router.push(`/chat/${t.character.id}`)} style={({ pressed }) => [styles.recentCard, { backgroundColor: colors.card, borderColor: colors.glassLine, transform: [{ scale: pressed ? 0.97 : 1 }] }, row]}>
                  <Avatar portrait={t.character.portrait} name={t.character.name} size={40} ring={pending} />
                  <View style={{ width: 148 }}>
                    <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 14, textAlign: ta }}>{t.character.name}</Text>
                    <Text numberOfLines={1} style={{ color: colors.mutedForeground, fontSize: 12.5, marginTop: 1, textAlign: ta }}>{last?.content}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      <View style={[styles.search, { backgroundColor: colors.glass, borderColor: focused ? colors.primaryLine : colors.glassLine }, row]}>
        <Ionicons name="search" size={17} color={focused ? colors.primary : colors.mutedForeground} />
        <TextInput testID="discover-search" value={query} onChangeText={setQuery} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} placeholder={copy.search} placeholderTextColor={colors.mutedForeground} accessibilityLabel={copy.search} autoCorrect={false} returnKeyType="search" selectionColor={colors.primary} style={[styles.searchInput, { color: colors.foreground, textAlign: ta }]} />
        {query.length > 0 && (
          <Pressable testID="discover-search-clear" accessibilityRole="button" accessibilityLabel={copy.clearSearch} onPress={() => setQuery('')} hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={colors.mutedForeground} />
          </Pressable>
        )}
      </View>
      {!!characters.length && (
        <View accessibilityLabel={copy.gLabel} style={[styles.chips, row, { paddingTop: 10 }]}>
          {([['ALL', 'all', copy.gAll], ['FEMALE', 'female', copy.gF], ['MALE', 'male', copy.gM]] as const).map(([v, k, l]) => (
            <Chip key={k} testID={`gender-filter-${k}`} label={`${l} ${v === 'ALL' ? characters.length : characters.filter(c => c.gender === v).length}`} selected={gender === v} onPress={() => { tap(); setGenderFilter(v); }} />
          ))}
        </View>
      )}
      {!!characters.length && (
        <ScrollView horizontal accessibilityLabel={ar ? 'تصفية حسب الأسلوب والعالم' : 'Filter by art style and world'} showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, row]}>
          {([['ALL', 'all', ar ? 'كل الأساليب' : 'Any style'], ['REALISTIC', 'realistic', ar ? 'واقعي' : 'Realistic'], ['ILLUSTRATED', 'illustrated', ar ? 'مرسوم' : 'Illustrated']] as const).map(([v, k, l]) => (
            <Chip key={k} testID={`style-filter-${k}`} label={`${l} ${v === 'ALL' ? characters.length : characters.filter(c => (c.visualStyle ?? 'REALISTIC') === v).length}`} selected={style === v} onPress={() => { tap(); setStyle(v); }} />
          ))}
          <View style={[styles.divider, { backgroundColor: colors.glassLine }]} />
          <Chip testID="world-filter-all" label={ar ? 'كل العوالم' : 'Any world'} selected={worldF === ALL} onPress={() => { tap(); setWorldF(ALL); }} />
          {characterWorlds.map((w) => <Chip key={w.id} testID={`world-filter-${w.id}`} label={`${ar ? w.ar.name : w.name} ${worldCount(w.id)}`} selected={worldF === w.id} onPress={() => { tap(); setWorldF(worldF === w.id ? ALL : w.id); }} />)}
        </ScrollView>
      )}
      {facets.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, row]}>
          <Chip testID="filter-all" label={copy.all} selected={activeFilter === ALL} onPress={() => { tap(); setFilter(ALL); }} />
          {facets.map((f) => <Chip key={f} testID={`filter-${f}`} label={f} selected={activeFilter === f} onPress={() => { tap(); setFilter(activeFilter === f ? ALL : f); }} />)}
        </ScrollView>
      )}
      <View style={{ marginTop: 14 }}>
        <View style={[row, { justifyContent: 'space-between', alignItems: 'baseline' }]}>
          <Text style={[styles.sectionSm, { color: colors.foreground, textAlign: ta }]}>{ar ? 'عوالم JUSTU' : 'JUSTU worlds'}</Text>
          <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{ar ? 'قصص أصلية' : 'Original stories'}</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.recentRow, row]}>
          {characterWorlds.map((w, i) => {
            const t = ar ? w.ar : w;
            const n = worldCount(w.id);
            return (
              <Animated.View key={w.id} entering={FadeIn.delay(i * 70).duration(380)}>
                <Pressable testID={`world-card-${w.id}`} accessibilityRole="button" accessibilityLabel={`${t.name}, ${t.genre}`} onPress={() => router.push(`/world/${w.id}`)} style={({ pressed }) => [styles.worldCard, { backgroundColor: colors.card, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
                  <Image source={WORLD_COVERS[w.id]} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
                  <Shade />
                  <View style={{ position: 'absolute', left: 12, right: 12, bottom: 10 }}>
                    <Text numberOfLines={1} style={{ color: colors.onImage, fontSize: 13.5, fontWeight: W.semibold, textAlign: ta }}>{t.name}</Text>
                    <Text numberOfLines={1} style={{ color: colors.onImageMuted, fontSize: 11.5, marginTop: 1, textAlign: ta }}>{ar ? `${t.genre} · ${n}` : `${t.genre} · ${n}`}</Text>
                  </View>
                </Pressable>
              </Animated.View>
            );
          })}
        </ScrollView>
      </View>
      {!!characters.length && (
        <View style={[styles.gridHead, row]}>
          <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 17 }}>{copy.section(activeFilter === ALL ? null : activeFilter, gender)}</Text>
          <View style={[row, { alignItems: 'baseline', gap: 12 }]}>
            {filtersActive && (
              <Pressable testID="discover-reset-filters" accessibilityRole="button" accessibilityLabel={ar ? 'إعادة ضبط الكل' : 'Reset all filters'} onPress={() => { tap(); resetAll(); }} hitSlop={8}>
                <Text style={{ color: colors.primary, fontSize: 12.5, fontWeight: W.semibold }}>{ar ? 'إعادة ضبط' : 'Reset'}</Text>
              </Pressable>
            )}
            <Text style={{ color: colors.mutedForeground, fontSize: 12.5 }}>{visible.length === characters.length ? copy.count(characters.length) : `${visible.length} / ${characters.length}`}</Text>
          </View>
        </View>
      )}
    </View>
  );

  let body: React.ReactNode = null;
  if (discovery.isPending) {
    body = (
      <View accessibilityLabel={copy.loading} style={[styles.skelGrid, row]}>
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} style={{ width: cardW, height: cardW * 1.42, borderRadius: 18 }} />)}
      </View>
    );
  } else if (discovery.isError) {
    body = <StatePanel icon={<Ionicons name="cloud-offline-outline" size={22} color={colors.primary} />} title={copy.error} body={(discovery.error as Error)?.message || copy.retry} action={copy.retry} onAction={() => void discovery.refetch()} testID="discovery-retry" />;
  } else if (characters.length === 0) {
    body = <StatePanel icon={<Ionicons name="moon-outline" size={22} color={colors.primary} />} title={copy.empty} body={copy.emptyBody} action={chat.threads.length ? copy.chats : copy.retry} onAction={() => (chat.threads.length ? router.navigate('/chats') : void discovery.refetch())} testID="discovery-empty-action" />;
  } else if (visible.length === 0) {
    body = <StatePanel icon={<Ionicons name="search-outline" size={22} color={colors.primary} />} title={copy.noMatch} body={copy.noMatchBody} action={copy.clear} onAction={resetAll} testID="discover-clear" />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      <FlatList
        key="grid"
        data={body ? [] : visible}
        keyExtractor={(c) => c.id}
        numColumns={2}
        columnWrapperStyle={[{ gap: GAP }, isRTL && { flexDirection: 'row-reverse' }]}
        ListHeaderComponent={header}
        ListEmptyComponent={body ? <View>{body}</View> : undefined}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={{ height: GAP }} />}
        renderItem={({ item, index }) => (
          <CharacterCard
            character={item}
            index={index}
            width={cardW}
            hasChat={!!chat.getThread(item.id)?.turns.length}
            onProfile={() => router.push(`/profile/${item.id}`)}
            onChat={() => router.push(`/chat/${item.id}`)}
            labels={{ chat: copy.chat, profile: copy.profile, resume: copy.continue }}
          />
        )}
      />
    </View>
  );
}

function CharacterCard({ character: c, index, width, hasChat, onProfile, onChat, labels }: {
  character: AiCharacter; index: number; width: number; hasChat: boolean; onProfile: () => void; onChat: () => void; labels: { chat: string; profile: string; resume: string };
}) {
  const colors = useColors();
  const { isRTL } = useLocale();
  const ta = isRTL ? 'right' as const : 'left' as const;
  const [pressed, setPressed] = useState(false);
  return (
    <Animated.View entering={FadeIn.delay(Math.min(index, 8) * 60).duration(420)} style={[styles.card, { width, height: width * 1.42, backgroundColor: colors.card, transform: [{ scale: pressed ? 0.975 : 1 }] }]}>
      <Pressable testID={`open-profile-${c.id}`} accessibilityRole="button" accessibilityLabel={`${labels.profile}, ${c.name}`} onPress={onProfile} onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)} style={StyleSheet.absoluteFill}>
        <Portrait portrait={c.portrait} name={c.name} />
        <Shade />
      </Pressable>
      <Pressable testID={`chat-${c.id}`} accessibilityRole="button" accessibilityLabel={`${hasChat ? labels.resume : labels.chat}, ${c.name}`} onPress={onChat} hitSlop={6} style={({ pressed: p }) => [styles.chatFab, isRTL ? { left: 10 } : { right: 10 }, { backgroundColor: hasChat ? colors.primary : colors.imageBadge, borderColor: hasChat ? colors.primary : colors.glassLine, transform: [{ scale: p ? 0.9 : 1 }] }]}>
        <Ionicons name={hasChat ? 'chatbubble-ellipses' : 'chatbubble-ellipses-outline'} size={16} color={colors.onImage} />
      </Pressable>
      <Pressable testID={`profile-${c.id}`} accessibilityRole="button" accessibilityLabel={`${labels.profile}, ${c.name}`} onPress={onProfile} onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)} style={styles.cardInfo}>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'baseline', gap: 6 }}>
          <Text numberOfLines={1} style={{ color: colors.onImage, fontWeight: W.semibold, fontSize: 17, flexShrink: 1 }}>{c.name}</Text>
          <Text style={{ color: colors.onImageMuted, fontSize: 14 }}>{c.age}</Text>
        </View>
        <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 12, fontWeight: W.medium, marginTop: 2, textAlign: ta }}>{c.occupation} · {c.city}</Text>
        <Text numberOfLines={2} style={{ color: colors.onImageMuted, fontSize: 12.5, lineHeight: 17, marginTop: 4, textAlign: ta }}>{c.bio}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  list: { paddingHorizontal: PAD, paddingTop: 4, paddingBottom: 28, width: '100%', maxWidth: MAX, alignSelf: 'center' },
  topRow: { height: 48, alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  audienceNote: { marginBottom: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', gap: 10 },
  hero: { borderRadius: 18, overflow: 'hidden', minHeight: 116, marginTop: 2 },
  heroBody: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 16, paddingVertical: 14 },
  heroTitle: { fontSize: 18, lineHeight: 23, fontWeight: W.bold, letterSpacing: -0.4, marginTop: 6 },
  signin: { minHeight: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  welcome: { marginTop: 14, borderWidth: 1, borderRadius: 18, padding: 14, gap: 10, alignItems: 'flex-start' },
  section: { fontSize: 15, fontWeight: W.semibold, marginBottom: 10 },
  recentRow: { gap: 10 },
  worldCard: { width: 140, height: 64, borderRadius: 14, overflow: 'hidden' },
  recentCard: { alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 18, paddingVertical: 9, paddingHorizontal: 10 },
  search: { height: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 15, alignItems: 'center', gap: 9, marginTop: 14 },
  searchInput: { flex: 1, fontSize: 15, height: '100%' },
  chips: { gap: 8, paddingTop: 8, paddingBottom: 2, alignItems: 'center' },
  divider: { width: 1, height: 22, marginHorizontal: 2 },
  sectionSm: { fontSize: 13.5, fontWeight: W.semibold, marginBottom: 8 },
  gridHead: { alignItems: 'baseline', justifyContent: 'space-between', marginTop: 14, marginBottom: 10 },
  skelGrid: { flexWrap: 'wrap', gap: GAP, marginTop: 8 },
  card: { borderRadius: 18, overflow: 'hidden' },
  chatFab: { position: 'absolute', top: 10, width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cardInfo: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12 },
});
