import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { W } from '@/components/NexoraUI';
import { VideoPlayer } from '@/components/VideoPlayer';
import { SHORTS_COPY } from '@/components/shorts-copy';
import { useContent } from '@/contexts/ContentContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { useShortsQuery } from '@/lib/api-hooks';
import { mediaUri } from '@/lib/media';

const COPY = {
  ko: { shorts: '지금 뜨는 숏츠', all: '전체 보기', emptyTitle: '첫 숏츠의 주인공이 되어 보세요', emptyBody: '채팅을 영상으로 만들고 ‘공개하기’를 누르면 여기에 올라와요.', emptyGo: '내 영상 보기', studioEyebrow: 'JUSTU 스튜디오', studioTitle: '나만의 캐릭터와 세계관을 만들어 보세요', studioBody: '한 줄 아이디어면 AI가 설정을 채워 줘요. 공개하면 다른 사람도 대화해요.', studioGo: '스튜디오 열기', character: '캐릭터', world: '세계관' },
  en: { shorts: 'Trending shorts', all: 'See all', emptyTitle: 'Be the first to post a short', emptyBody: 'Turn a chat into a video and tap “Publish” to post it here.', emptyGo: 'My videos', studioEyebrow: 'JUSTU Studio', studioTitle: 'Create your own characters and worlds', studioBody: 'One line of idea and the AI fills in the rest. Publish it and others can chat too.', studioGo: 'Open Studio', character: 'Character', world: 'World' },
  ja: { shorts: '話題のショート', all: 'すべて見る', emptyTitle: '最初のショートを投稿しよう', emptyBody: 'チャットを動画にして「公開する」を押すとここに載ります。', emptyGo: 'マイ動画', studioEyebrow: 'JUSTU スタジオ', studioTitle: '自分だけのキャラクターと世界観を作ろう', studioBody: '一行のアイデアでAIが設定を埋めます。公開すると他の人も会話できます。', studioGo: 'スタジオを開く', character: 'キャラクター', world: '世界観' },
  zh: { shorts: '热门短视频', all: '查看全部', emptyTitle: '来发布第一个短视频吧', emptyBody: '把聊天做成视频，点“公开”就会出现在这里。', emptyGo: '我的视频', studioEyebrow: 'JUSTU 工作室', studioTitle: '创建你自己的角色和世界观', studioBody: '一句话的想法，AI 帮你补全设定。公开后其他人也能聊天。', studioGo: '打开工作室', character: '角色', world: '世界观' },
  ar: { shorts: 'مقاطع قصيرة رائجة', all: 'عرض الكل', emptyTitle: 'كن أول من ينشر مقطعًا قصيرًا', emptyBody: 'حوّل محادثة إلى فيديو واضغط «نشر» ليظهر هنا.', emptyGo: 'فيديوهاتي', studioEyebrow: 'استوديو JUSTU', studioTitle: 'أنشئ شخصياتك وعوالمك الخاصة', studioBody: 'فكرة في سطر واحد ويكمل الذكاء الاصطناعي الباقي. انشرها ليتحدث معها الآخرون.', studioGo: 'افتح الاستوديو', character: 'شخصية', world: 'عالم' },
};

/** 홈(발견)의 숏츠 줄: 최근 공개 숏츠를 세로 카드로. 누르면 숏츠 탭에서 그 영상부터 본다 */
export function ShortsStrip() {
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const c = pick(locale, COPY);
  const sc = pick(locale, SHORTS_COPY);
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  const q = useShortsQuery();
  const shorts = q.data?.shorts ?? [];
  if (q.isError) return null;
  return (
    <View testID="home-shorts" style={{ marginTop: 16 }}>
      <View style={[row, { alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }]}>
        <View style={[row, { alignItems: 'center', gap: 6 }]}>
          <Ionicons name="play-circle" size={18} color={colors.primary} />
          <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: W.bold, textAlign: ta }}>{c.shorts}</Text>
        </View>
        {shorts.length ? (
          <Pressable testID="home-shorts-all" accessibilityRole="link" hitSlop={8} onPress={() => router.navigate('/videos')} style={[row, { alignItems: 'center', gap: 2 }]}>
            <Text style={{ color: colors.primary, fontSize: 12.5, fontWeight: W.semibold }}>{c.all}</Text>
            <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={14} color={colors.primary} />
          </Pressable>
        ) : null}
      </View>
      {q.isPending ? (
        <View style={[row, { gap: 10 }]}>{[0, 1, 2].map((i) => <View key={i} style={[styles.card, { backgroundColor: colors.card }]} />)}</View>
      ) : shorts.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[row, { gap: 10 }]}>
          {shorts.slice(0, 12).map((s) => {
            const src = mediaUri(s.url);
            return (
              <Pressable key={s.id} testID={`home-short-${s.id}`} accessibilityRole="button" accessibilityLabel={s.title}
                onPress={() => router.navigate({ pathname: '/videos', params: { short: s.id } })}
                style={({ pressed }) => [styles.card, { backgroundColor: colors.card, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
                {src ? <View pointerEvents="none" style={StyleSheet.absoluteFill}><VideoPlayer src={src} mode="thumb" /></View> : null}
                <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.8)']} style={styles.shade} />
                <View style={styles.playMark}><Ionicons name="play" size={14} color="#fff" /></View>
                <View style={styles.cardText}>
                  <Text numberOfLines={2} style={{ color: '#fff', fontSize: 13, fontWeight: W.bold, textAlign: ta }}>{s.title}</Text>
                  <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11, marginTop: 2, textAlign: ta }}>{s.character.name} · {sc.views(s.views)} · ♥ {s.likes.toLocaleString()}</Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : (
        <Pressable testID="home-shorts-empty" accessibilityRole="button" onPress={() => router.navigate({ pathname: '/videos', params: { tab: 'mine' } })}
          style={[styles.empty, row, { borderColor: colors.primaryLine, backgroundColor: colors.primarySoft }]}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.primary }]}><Ionicons name="videocam" size={18} color={colors.primaryForeground} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: W.bold, textAlign: ta }}>{c.emptyTitle}</Text>
            <Text style={{ color: colors.secondaryForeground, fontSize: 12, lineHeight: 17, marginTop: 2, textAlign: ta }}>{c.emptyBody}</Text>
          </View>
          <Text style={{ color: colors.primary, fontSize: 12.5, fontWeight: W.bold }}>{c.emptyGo}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** 홈(발견)의 스튜디오 배너: 캐릭터·세계관 만들기로 바로 */
export function StudioBanner() {
  const router = useRouter();
  const { features } = useContent();
  const { locale, isRTL } = useLocale();
  const c = pick(locale, COPY);
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  if (!features.studio) return null;
  const chip = (testID: string, icon: keyof typeof Ionicons.glyphMap, label: string, go: () => void) => (
    <Pressable testID={testID} accessibilityRole="button" onPress={go} style={({ pressed }) => [styles.bannerChip, row, { opacity: pressed ? 0.85 : 1 }]}>
      <Ionicons name={icon} size={14} color="#fff" /><Text style={{ color: '#fff', fontSize: 12.5, fontWeight: W.bold }}>{label}</Text>
    </Pressable>
  );
  return (
    <Pressable testID="home-studio" accessibilityRole="link" accessibilityLabel={c.studioGo} onPress={() => router.navigate('/studio')} style={({ pressed }) => [styles.banner, { opacity: pressed ? 0.92 : 1 }]}>
      <LinearGradient colors={['#7c3aed', '#c026d3', '#f2547f']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Ionicons name="color-palette" size={92} color="rgba(255,255,255,0.13)" style={[styles.bannerArt, isRTL ? { left: -8 } : { right: -8 }]} />
      <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11.5, fontWeight: W.bold, letterSpacing: 0.4, textAlign: ta }}>{c.studioEyebrow}</Text>
      <Text style={{ color: '#fff', fontSize: 17, fontWeight: W.bold, marginTop: 3, textAlign: ta }}>{c.studioTitle}</Text>
      <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 12.5, lineHeight: 18, marginTop: 4, maxWidth: 420, textAlign: ta }}>{c.studioBody}</Text>
      <View style={[row, { gap: 8, marginTop: 12, flexWrap: 'wrap' }]}>
        {chip('home-studio-character', 'person-add', c.character, () => router.push('/studio-create'))}
        {chip('home-studio-world', 'planet', c.world, () => router.push('/world-edit'))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { width: 118, height: 210, borderRadius: 14, overflow: 'hidden' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
  playMark: { position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  cardText: { position: 'absolute', left: 8, right: 8, bottom: 8 },
  empty: { alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 14 },
  emptyIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  banner: { marginTop: 16, borderRadius: 18, padding: 16, overflow: 'hidden' },
  bannerArt: { position: 'absolute', top: -6 },
  bannerChip: { alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
});
