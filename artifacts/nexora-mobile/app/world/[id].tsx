import React, { useMemo } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { localizeCharacter, worldCopy } from '@nexora/shared';
import { useDiscoveryQuery } from '@/lib/api-hooks';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Avatar, Skeleton, StatePanel, W } from '@/components/NexoraUI';
import { WorldCover } from '@/components/WorldCover';
import { useContent } from '@/contexts/ContentContext';
import { characterImageUri } from '@/lib/media';

export default function WorldScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const { findWorld } = useContent();
  const world = findWorld(id);
  const discovery = useDiscoveryQuery(!!world);
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 8) : insets.bottom;
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  const copy = pick(locale, { ar: {
    back: 'رجوع', notFound: 'العالم غير موجود', notFoundBody: 'لا يوجد عالم بهذا الرابط في JUSTU.', home: 'العودة للاكتشاف',
    setting: 'المكان', premise: 'القصة', rules: 'قواعد العالم', people: 'سكان هذا العالم', chat: 'محادثة', profile: 'الملف',
    original: 'عالم أصلي من JUSTU · خيال', none: 'لا توجد شخصيات متاحة من هذا العالم الآن في الاكتشاف.', error: 'تعذّر تحميل السكان', retry: 'إعادة المحاولة',
    note: 'خلفية قصصية مكتوبة. الردود الحالية تجريبية ولا تتبع أحداث العالم.', art: (n: string) => `رسم ${n}`,
  }, ko: {
    back: '뒤로', notFound: '세계관을 찾을 수 없어요', notFoundBody: '이 링크에 해당하는 JUSTU 세계관이 없어요.', home: '발견으로 돌아가기',
    setting: '배경', premise: '줄거리', rules: '세계관 규칙', people: '이곳의 주민들', chat: '채팅', profile: '프로필',
    original: 'JUSTU 오리지널 세계관 · 픽션', none: '지금은 발견 화면에서 만날 수 있는 이 세계관 캐릭터가 없어요.', error: '주민 정보를 불러오지 못했어요', retry: '다시 시도',
    note: '미리 작성된 스토리 배경이에요. 지금의 답장은 미리보기용이라 세계관 속 사건을 따르지 않아요.', art: (n: string) => `${n} 일러스트`,
  }, ja: {
    back: '戻る', notFound: '世界観が見つかりません', notFoundBody: 'このリンクに該当するJUSTUの世界観はありません。', home: '「見つける」に戻る',
    setting: '舞台', premise: 'あらすじ', rules: '世界のルール', people: 'ここに住む人たち', chat: 'チャット', profile: 'プロフィール',
    original: 'JUSTUオリジナル世界観 · フィクション', none: '今は「見つける」で会えるこの世界観のキャラクターがいません。', error: '住人の情報を読み込めませんでした', retry: '再試行',
    note: 'あらかじめ書かれたストーリー背景です。現在の返信はプレビュー用のため、世界観の出来事には沿っていません。', art: (n: string) => `${n}のイラスト`,
  }, zh: {
    back: '返回', notFound: '找不到世界观', notFoundBody: '此链接没有对应的 JUSTU 世界观。', home: '返回发现',
    setting: '背景', premise: '剧情', rules: '世界规则', people: '这里的居民', chat: '聊天', profile: '资料',
    original: 'JUSTU 原创世界观 · 虚构', none: '目前「发现」中暂无这个世界观的角色。', error: '居民信息加载失败', retry: '重试',
    note: '这是预先写好的故事背景。目前的回复仅为预览，不会跟随世界观中的事件。', art: (n: string) => `${n} 插画`,
  }, en: {
    back: 'Back', notFound: 'World not found', notFoundBody: 'There’s no JUSTU world at this link.', home: 'Back to Discover',
    setting: 'Setting', premise: 'Premise', rules: 'House rules', people: 'Who lives here', chat: 'Chat', profile: 'Profile',
    original: 'Original JUSTU world · Fiction', none: 'No characters from this world are available in Discover right now.', error: 'Couldn’t load residents', retry: 'Try again',
    note: 'Authored story background. Current replies are mock previews and don’t follow world events.', art: (n: string) => `${n} artwork`,
  } });
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const residents = useMemo(() => (discovery.data ?? []).filter((c) => world && c.worldId === world.id).map((c) => localizeCharacter(c, locale)), [discovery.data, world, locale]);

  const backBtn = (
    <Pressable testID="world-back" accessibilityRole="button" accessibilityLabel={copy.back} onPress={goBack} hitSlop={6} style={({ pressed }) => [styles.roundBtn, { top: topInset + 8, backgroundColor: colors.imageBadge, borderColor: colors.glassLine, transform: [{ scale: pressed ? 0.92 : 1 }] }, isRTL ? { right: 14 } : { left: 14 }]}>
      <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={22} color={colors.onImage} />
    </Pressable>
  );

  if (!world) {
    return (
      <View testID="world-not-found" style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset + 56 }}>
        <StatusBar style="light" />
        <StatePanel icon={<Ionicons name="planet-outline" size={22} color={colors.primary} />} title={copy.notFound} body={copy.notFoundBody} action={copy.home} onAction={() => router.replace('/')} testID="world-not-found-home" />
        {backBtn}
      </View>
    );
  }
  const t = worldCopy(world, locale);
  const heroH = Math.min(Math.max(height * 0.42, 280), 440);

  return (
    <View testID={`world-screen-${world.id}`} style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 + bottomInset }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeIn.duration(380)} style={{ height: heroH }}>
          <WorldCover world={world} transition={250} iconSize={56} accessibilityLabel={copy.art(t.name)} />
          <LinearGradient pointerEvents="none" colors={[colors.imageBadge, colors.scrimClear, colors.scrimMid, colors.background]} locations={[0, 0.3, 0.7, 1]} style={StyleSheet.absoluteFill} />
          <View style={styles.heroText}>
            <Text style={{ color: colors.accent, fontSize: 12.5, fontWeight: W.semibold, textAlign: ta }}>{t.genre}</Text>
            <Text style={{ color: colors.onImage, fontSize: 28, fontWeight: W.bold, letterSpacing: -0.5, marginTop: 4, textAlign: ta }}>{t.name}</Text>
            <Text style={{ color: colors.onImageMuted, fontSize: 15, marginTop: 4, textAlign: ta }}>{t.tagline}</Text>
          </View>
        </Animated.View>

        <View style={styles.wrap}>
          <Text style={{ color: colors.mutedForeground, fontSize: 11.5, textAlign: ta }}>{copy.original}</Text>
          <Animated.View entering={FadeInDown.delay(60).duration(360)}>
            <Section label={copy.setting} body={t.setting} ta={ta} />
            <Section label={copy.premise} body={t.premise} ta={ta} />
            <View style={[styles.block, { borderColor: colors.border }]}>
              <Text style={[styles.label, { color: colors.mutedForeground, textAlign: ta }]}>{copy.rules}</Text>
              {t.rules.map((r, i) => (
                <View key={r} style={[row, { gap: 10, marginTop: i ? 8 : 2 }]}>
                  <Text style={{ color: colors.primary, fontWeight: W.semibold, fontSize: 13, width: 16 }}>{i + 1}</Text>
                  <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 15, lineHeight: 22, textAlign: ta }}>{r}</Text>
                </View>
              ))}
            </View>
          </Animated.View>

          <View style={[styles.block, { borderColor: colors.border }]}>
            <Text style={[styles.label, { color: colors.mutedForeground, textAlign: ta }]}>{copy.people}</Text>
            {discovery.isPending ? (
              <View style={{ gap: 10 }}>{[0, 1].map((i) => <Skeleton key={i} style={{ height: 68, borderRadius: 16 }} />)}</View>
            ) : discovery.isError ? (
              <StatePanel title={copy.error} body={(discovery.error as Error)?.message || copy.retry} action={copy.retry} onAction={() => void discovery.refetch()} testID="world-residents-retry" />
            ) : residents.length === 0 ? (
              <Text testID="world-residents-empty" style={{ color: colors.mutedForeground, fontSize: 14, lineHeight: 20, textAlign: ta }}>{copy.none}</Text>
            ) : residents.map((c) => (
              <View key={c.id} style={[styles.resident, { backgroundColor: colors.card, borderColor: colors.glassLine }, row]}>
                <Pressable testID={`world-resident-${c.id}`} accessibilityRole="button" accessibilityLabel={`${copy.profile}, ${c.name}`} onPress={() => router.push(`/profile/${c.id}`)} style={[row, { flex: 1, gap: 12, alignItems: 'center', minWidth: 0 }]}>
                  <Avatar portrait={c.portrait} name={c.name} size={48} uri={characterImageUri(c)} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 15, textAlign: ta }}>{c.name} <Text style={{ color: colors.mutedForeground, fontWeight: W.regular }}>{c.age}</Text></Text>
                    <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 12.5, marginTop: 2, textAlign: ta }}>{c.occupation}</Text>
                  </View>
                </Pressable>
                <Pressable testID={`world-chat-${c.id}`} accessibilityRole="button" accessibilityLabel={`${copy.chat}, ${c.name}`} onPress={() => router.push(`/chat/${c.id}`)} style={({ pressed }) => [styles.chatBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine, transform: [{ scale: pressed ? 0.94 : 1 }] }, row]}>
                  <Ionicons name="chatbubble-ellipses" size={14} color={colors.accent} />
                  <Text style={{ color: colors.accent, fontWeight: W.semibold, fontSize: 13 }}>{copy.chat}</Text>
                </Pressable>
              </View>
            ))}
          </View>
          <Text style={{ color: colors.mutedForeground, fontSize: 11.5, lineHeight: 16, marginTop: 18, textAlign: 'center' }}>{copy.note}</Text>
        </View>
      </ScrollView>
      {backBtn}
    </View>
  );
}

function Section({ label, body, ta }: { label: string; body: string; ta: 'left' | 'right' }) {
  const colors = useColors();
  return (
    <View style={[styles.block, { borderColor: colors.border }]}>
      <Text style={[styles.label, { color: colors.mutedForeground, textAlign: ta }]}>{label}</Text>
      <Text style={{ color: colors.secondaryForeground, fontSize: 15, lineHeight: 23, textAlign: ta }}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  roundBtn: { position: 'absolute', width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  heroText: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingBottom: 8, maxWidth: 600, alignSelf: 'center', width: '100%' },
  wrap: { paddingHorizontal: 20, paddingTop: 10, width: '100%', maxWidth: 600, alignSelf: 'center' },
  block: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 14, marginTop: 6 },
  label: { fontSize: 12, fontWeight: W.semibold, letterSpacing: 0.4, marginBottom: 6 },
  resident: { borderWidth: 1, borderRadius: 16, padding: 10, gap: 10, alignItems: 'center', marginTop: 8 },
  chatBtn: { height: 36, borderRadius: 18, borderWidth: 1, paddingHorizontal: 12, alignItems: 'center', gap: 5 },
});
