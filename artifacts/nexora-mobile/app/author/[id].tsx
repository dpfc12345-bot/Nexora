import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { AuthorFollowResponse, AuthorPageResponse, ShortItem } from '@nexora/shared';
import { SHORTS_COPY } from '@/components/shorts-copy';
import { UserWorldCover } from '@/components/UserWorldArt';
import { VideoPlayer, VideoViewer } from '@/components/VideoPlayer';
import { AUTHOR_COPY } from '@/components/author-copy';
import { Portrait, Shade, Skeleton, StatePanel, W } from '@/components/NexoraUI';
import { useAuth } from '@/contexts/AuthContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { useAuthorQuery } from '@/lib/api-hooks';
import { mediaUri } from '@/lib/media';
import { apiRequest, queryClient } from '@/lib/query-client';

/**
 * 작가 페이지: 작가 이름·소개·팔로워 수와 공개한 캐릭터. 누구나 볼 수 있고, 팔로우는 회원만.
 * (영상·세계관 목록은 다음 단계에서 여기에 추가된다)
 */
export default function AuthorScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 8) : insets.bottom;
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  const c = pick(locale, AUTHOR_COPY);
  const query = useAuthorQuery(id);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [playing, setPlaying] = useState<ShortItem | null>(null);
  const sc = pick(locale, SHORTS_COPY);
  const author = query.data?.author;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const toggleFollow = async () => {
    if (!author || busy) return;
    if (!user) { setNote(c.signInToFollow); return; }
    setBusy(true); setNote(null);
    try {
      const res = await apiRequest<AuthorFollowResponse>(`/v1/authors/${encodeURIComponent(author.id)}/follow`, { method: author.following ? 'DELETE' : 'POST' });
      queryClient.setQueryData<AuthorPageResponse>(['/v1/authors', author.id], (old) => (old ? { author: { ...old.author, following: res.following, followers: res.followers } } : old));
    } catch { setNote(c.fail); } finally { setBusy(false); }
  };

  // PC 웹에서는 가운데 정렬된 넓은 칸, 카드는 화면 폭에 맞춰 2~5열
  const wrapW = Math.min(width, 920);
  const cols = wrapW >= 820 ? 5 : wrapW >= 620 ? 4 : wrapW >= 440 ? 3 : 2;
  const wide = wrapW >= 620;
  const cardW = Math.floor((wrapW - 32 - (cols - 1) * 10) / cols);

  const head = (
    <View style={[styles.header, row, { paddingTop: topInset + 6, borderColor: colors.border }]}>
      <Pressable testID="author-back" accessibilityRole="button" accessibilityLabel={c.back} onPress={goBack} style={styles.iconBtn}>
        <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.foreground} />
      </Pressable>
      <Text numberOfLines={1} style={{ flex: 1, color: colors.foreground, fontSize: 16, fontWeight: W.semibold, textAlign: ta }}>{author?.name ?? c.author}</Text>
    </View>
  );

  if (!author) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <StatusBar style="light" />
        {head}
        {query.isPending ? (
          <View style={{ padding: 16, gap: 12 }}><Skeleton style={{ height: 96, borderRadius: 18 }} /><Skeleton style={{ height: 190, borderRadius: 16 }} /></View>
        ) : (
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <StatePanel icon={<Ionicons name="person-outline" size={22} color={colors.primary} />} title={c.notFound} body={c.notFoundBody} action={c.home} onAction={() => router.replace('/')} testID="author-not-found" />
          </View>
        )}
      </View>
    );
  }

  return (
    <View testID={`author-screen-${author.id}`} style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style="light" />
      {head}
      <ScrollView contentContainerStyle={{ paddingBottom: 32 + bottomInset, alignItems: 'center' }} showsVerticalScrollIndicator={false}>
        <View style={{ width: wrapW, paddingHorizontal: 16 }}>
          <View style={[styles.card, row, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
            <View style={[styles.mark, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>
              <Text style={{ color: colors.primary, fontSize: 24, fontWeight: W.bold }}>{[...author.name][0]?.toUpperCase() ?? '?'}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text testID="author-name" numberOfLines={1} style={{ color: colors.foreground, fontSize: 19, fontWeight: W.bold, textAlign: ta }}>{author.name}</Text>
              <Text testID="author-followers" style={{ color: colors.mutedForeground, fontSize: 12.5, marginTop: 2, textAlign: ta }}>{c.followers(author.followers)}</Text>
              {author.bio ? <Text style={{ color: colors.secondaryForeground, fontSize: 13.5, lineHeight: 19, marginTop: 6, textAlign: ta }}>{author.bio}</Text> : null}
            </View>
          </View>

          {author.hidden ? (
            <View testID="author-hidden" style={[styles.notice, row, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>
              <Ionicons name="eye-off-outline" size={15} color={colors.destructive} />
              <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 12.5, lineHeight: 18, textAlign: ta }}>{c.hidden}</Text>
            </View>
          ) : null}

          {author.mine ? (
            <Pressable testID="author-edit" accessibilityRole="button" onPress={() => router.push('/author-edit')} style={[styles.action, wide ? styles.actionWide : null, row, { borderColor: colors.glassLine, backgroundColor: colors.glass }]}>
              <Ionicons name="pencil" size={15} color={colors.foreground} />
              <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: W.semibold }}>{c.edit}</Text>
            </Pressable>
          ) : (
            <Pressable testID="author-follow" accessibilityRole="button" accessibilityState={{ selected: author.following, busy }} disabled={busy} onPress={() => void toggleFollow()}
              style={[styles.action, wide ? styles.actionWide : null, row, author.following ? { borderColor: colors.glassLine, backgroundColor: colors.glass } : { borderColor: colors.primary, backgroundColor: colors.primary }]}>
              {busy ? <ActivityIndicator size="small" color={author.following ? colors.foreground : colors.primaryForeground} /> : <Ionicons name={author.following ? 'checkmark' : 'add'} size={17} color={author.following ? colors.foreground : colors.primaryForeground} />}
              <Text style={{ color: author.following ? colors.foreground : colors.primaryForeground, fontSize: 14, fontWeight: W.bold }}>{author.following ? c.following : c.follow}</Text>
            </Pressable>
          )}
          {note ? (
            <View style={[row, { alignItems: 'center', gap: 10, marginTop: 8 }]}>
              <Text testID="author-note" accessibilityLiveRegion="polite" style={{ flex: 1, color: colors.mutedForeground, fontSize: 12.5, textAlign: ta }}>{note}</Text>
              {!user ? <Pressable testID="author-signin" accessibilityRole="button" onPress={() => router.push('/auth?mode=login')}><Text style={{ color: colors.primary, fontSize: 13, fontWeight: W.semibold }}>{c.signIn}</Text></Pressable> : null}
            </View>
          ) : null}

          <Text style={[styles.section, { color: colors.foreground, textAlign: ta }]}>{c.characters}</Text>
          {author.characters.length === 0 ? (
            <Text testID="author-empty" style={{ color: colors.mutedForeground, fontSize: 14, lineHeight: 20, textAlign: ta }}>{c.noCharacters}</Text>
          ) : (
            <View style={[row, { flexWrap: 'wrap', gap: 10 }]}>
              {author.characters.map((m) => (
                <Pressable key={m.id} testID={`author-character-${m.id}`} accessibilityRole="button" accessibilityLabel={m.name} onPress={() => router.push(`/chat/${m.id}`)}
                  style={({ pressed }) => [{ width: cardW, height: Math.round(cardW * 1.36), borderRadius: 16, overflow: 'hidden', backgroundColor: colors.card, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
                  <Portrait portrait={m.portrait ?? ''} name={m.name} uri={mediaUri(m.imageUrl)} />
                  <Shade />
                  {m.rating === 'MATURE' ? (
                    <View pointerEvents="none" style={[styles.badge, { backgroundColor: colors.destructive, borderColor: colors.glassLine }, isRTL ? { right: 6 } : { left: 6 }]}>
                      <Text style={{ color: colors.onImage, fontSize: 10, fontWeight: W.bold }}>{c.mature}</Text>
                    </View>
                  ) : null}
                  <View pointerEvents="none" style={{ position: 'absolute', left: 9, right: 9, bottom: 9 }}>
                    <Text numberOfLines={1} style={{ color: colors.onImage, fontSize: 14, fontWeight: W.bold, textAlign: ta }}>{m.name} <Text style={{ fontWeight: W.regular, color: colors.onImageMuted }}>{m.age}</Text></Text>
                    <Text numberOfLines={2} style={{ color: colors.onImageMuted, fontSize: 11.5, lineHeight: 15, marginTop: 2, textAlign: ta }}>{m.tagline || m.occupation}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}

          {author.worlds.length > 0 ? (
            <>
              <Text style={[styles.section, { color: colors.foreground, textAlign: ta }]}>{c.worlds}</Text>
              <View style={[row, { flexWrap: 'wrap', gap: 10 }]}>
                {author.worlds.map((w) => (
                  <Pressable key={w.id} testID={`author-world-${w.id}`} accessibilityRole="button" accessibilityLabel={w.name} onPress={() => router.push({ pathname: '/uworld/[id]', params: { id: w.id } })}
                    style={({ pressed }) => [{ width: wide ? Math.floor((wrapW - 32 - 20) / 3) : wrapW - 32, borderWidth: 1, borderRadius: 16, padding: 12, minHeight: 120, overflow: 'hidden', justifyContent: 'flex-end', borderColor: colors.glassLine, backgroundColor: colors.card, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
                    <UserWorldCover id={w.id} url={w.coverUrl} />
                    <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 11.5, fontWeight: W.semibold, textAlign: ta }}>{w.genre}</Text>
                    <Text numberOfLines={1} style={{ color: colors.onImage, fontSize: 15, fontWeight: W.bold, marginTop: 3, textAlign: ta }}>{w.name}</Text>
                    {w.tagline ? <Text numberOfLines={2} style={{ color: colors.onImageMuted, fontSize: 12.5, lineHeight: 17, marginTop: 4, textAlign: ta }}>{w.tagline}</Text> : null}
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}

          {author.shorts.length > 0 ? (
            <>
              <Text style={[styles.section, { color: colors.foreground, textAlign: ta }]}>{c.videos}</Text>
              <View style={[row, { flexWrap: 'wrap', gap: 10 }]}>
                {author.shorts.map((s) => {
                  const src = mediaUri(s.url);
                  return (
                    <Pressable key={s.id} testID={`author-short-${s.id}`} accessibilityRole="button" accessibilityLabel={s.title} disabled={!src} onPress={() => setPlaying(s)} style={{ width: cardW }}>
                      <View style={{ height: Math.round(cardW * 1.6), borderRadius: 16, overflow: 'hidden', backgroundColor: colors.secondary, borderWidth: 1, borderColor: colors.glassLine }}>
                        {src ? <View pointerEvents="none" style={StyleSheet.absoluteFill}><VideoPlayer src={src} mode="thumb" /></View> : null}
                        <View pointerEvents="none" style={styles.play}><Ionicons name="play" size={18} color="#fff" /></View>
                      </View>
                      <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 13, fontWeight: W.semibold, marginTop: 6, textAlign: ta }}>{s.title}</Text>
                      <Text numberOfLines={1} style={{ color: colors.mutedForeground, fontSize: 11.5, marginTop: 2, textAlign: ta }}>{s.character.name} · {sc.views(s.views)} · ♥ {s.likes.toLocaleString()}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>
      <VideoViewer src={playing ? mediaUri(playing.url) ?? null : null} {...(playing ? { title: playing.title } : {})} onClose={() => setPlaying(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  card: { marginTop: 14, borderWidth: 1, borderRadius: 18, padding: 14, gap: 12, alignItems: 'center' },
  mark: { width: 60, height: 60, borderRadius: 30, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  notice: { marginTop: 10, borderWidth: 1, borderRadius: 12, padding: 10, gap: 8, alignItems: 'center' },
  action: { marginTop: 12, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionWide: { alignSelf: 'flex-start', minWidth: 200, paddingHorizontal: 24 },
  section: { fontSize: 17, fontWeight: W.bold, marginTop: 22, marginBottom: 10 },
  play: { position: 'absolute', alignSelf: 'center', top: '42%', width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 7, borderWidth: 1, borderRadius: 9, paddingHorizontal: 6, paddingVertical: 2 },
});
