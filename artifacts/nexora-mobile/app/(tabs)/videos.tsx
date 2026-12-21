import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useChat, type ChatThread, type ChatVideo } from '@/contexts/ChatContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Avatar, StatePanel, W, relativeTime } from '@/components/NexoraUI';
import { mediaUri } from '@/lib/media';
import { useVideoPolling } from '@/components/ChatVideo';
import { VideoPlayer, VideoViewer } from '@/components/VideoPlayer';
import { useIsFocused } from 'expo-router';
import { ShortsFeed } from '@/components/ShortsFeed';
import { ShortPublishRow, useMyShorts } from '@/components/ShortPublish';
import { SHORTS_COPY } from '@/components/shorts-copy';

/**
 * 숏츠 탭: 공개 숏츠 피드 + 내 영상(채팅방별로 묶어서 본다 — 한 채팅방에서 영상을 여러 개 만들 수 있으므로).
 * 최근에 영상을 만든 채팅방이 위로, 채팅방 안에서는 먼저 만든 영상이 왼쪽부터 (가로로 넘겨 본다).
 * 만들지 못한 영상(실패·차단)은 보여 주지 않는다 (채팅방 안에는 그대로 남는다).
 * 영상 목록은 채팅과 함께 이 기기에 저장된다 (채팅방마다 최근 30개).
 */

type Item = { video: ChatVideo; thread: ChatThread };
type Group = { thread: ChatThread; videos: ChatVideo[] };

/** 진행 중인 영상은 이 화면에서도 상태를 갱신한다 (채팅방마다 하나씩) */
function ThreadPoller({ thread }: { thread: ChatThread }) {
  useVideoPolling(thread.character.id, thread.videos);
  return null;
}

export default function VideosScreen() {
  const { threads } = useChat();
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const ta = isRTL ? 'right' as const : 'left' as const;
  const [open, setOpen] = useState<Item | null>(null);
  // 숏츠(공개 피드) / 내 영상
  const params = useLocalSearchParams<{ tab?: string; short?: string }>();
  const [tab, setTab] = useState<'shorts' | 'mine'>(params.tab === 'mine' ? 'mine' : 'shorts');
  // 홈에서 넘어올 때: ?tab=mine 이면 내 영상, ?short=ID 면 숏츠에서 그 영상부터
  useEffect(() => { if (params.tab === 'mine') setTab('mine'); }, [params.tab]);
  useEffect(() => { if (params.short) setTab('shorts'); }, [params.short]);
  // 아래 탭의 '숏츠'를 누르면 항상 숏츠 피드(전체)로. 홈에서 넘겨받은 주소 값도 지운다
  const navigation = useNavigation();
  useEffect(() => {
    const off = navigation.addListener('tabPress' as never, () => {
      setTab('shorts');
      if (params.tab || params.short) router.setParams({ tab: undefined, short: undefined });
    });
    return off;
  }, [navigation, params.tab, params.short, router]);
  const focused = useIsFocused();
  const sc = pick(locale, SHORTS_COPY);
  const myShorts = useMyShorts();
  const copy = pick(locale, {
    ko: { title: '숏츠', all: '전체', note: '채팅방별로 모아 보여요 · 완성된 영상은 ‘공개하기’로 숏츠에 올릴 수 있어요', empty: '아직 만든 영상이 없어요', emptyBody: '채팅 화면의 🎥 동그라미 버튼을 눌러 대화를 영상으로 만들어 보세요.', go: '채팅으로 가기', running: '만드는 중…', failed: '만들지 못했어요', chat: '대화 보기' , count: (n: number) => `영상 ${n}개` },
    en: { title: 'Shorts', all: 'All', note: 'Grouped by chat · Use “Publish” to post a finished video to Shorts', empty: 'No videos yet', emptyBody: 'Tap the round 🎥 button in a chat to turn the conversation into a video.', go: 'Go to chats', running: 'Making…', failed: 'Couldn’t be made', chat: 'Open chat' , count: (n: number) => `${n} video${n === 1 ? '' : 's'}` },
    ja: { title: 'ショート', all: 'すべて', note: 'チャットごとにまとめて表示 · 完成した動画は「公開する」でショートに投稿できます', empty: 'まだ動画がありません', emptyBody: 'チャット画面の丸い 🎥 ボタンで会話を動画にしてみよう。', go: 'チャットへ', running: '作成中…', failed: '作成できませんでした', chat: '会話を見る' , count: (n: number) => `動画 ${n}本` },
    zh: { title: '短视频', all: '全部', note: '按聊天分组 · 完成的视频可以点“公开”发布到短视频', empty: '还没有视频', emptyBody: '在聊天页面点圆形 🎥 按钮，把对话做成视频吧。', go: '去聊天', running: '制作中…', failed: '未能生成', chat: '查看对话' , count: (n: number) => `${n} 个视频` },
    ar: { title: 'المقاطع', all: 'الكل', note: 'مجمّعة حسب المحادثة · استخدم «نشر» لنشر الفيديو المكتمل في المقاطع القصيرة', empty: 'لا فيديوهات بعد', emptyBody: 'اضغط زر 🎥 الدائري في المحادثة لتحويلها إلى فيديو.', go: 'إلى المحادثات', running: 'جارٍ الإنشاء…', failed: 'تعذّر الإنشاء', chat: 'فتح المحادثة' , count: (n: number) => `${n} فيديو` },
  });

  const groups = useMemo<Group[]>(() => threads
    .map((thread) => ({ thread, videos: (thread.videos ?? []).filter((v) => v.status !== 'BLOCKED' && v.status !== 'FAILED').sort((x, y) => x.createdAt - y.createdAt) }))
    .filter((g) => g.videos.length)
    .sort((a, b) => b.videos.at(-1)!.createdAt - a.videos.at(-1)!.createdAt), [threads]);

  // 가로 줄: 폰에서는 카드 2장 반이 보이게 (더 있다는 걸 알 수 있게), 넓은 화면은 4장 반
  const rowWidth = Math.min(width, 960) - 32;
  const perRow = width >= 900 ? 4.5 : width >= 600 ? 3.5 : 2.3;
  const cardW = Math.floor((rowWidth - Math.floor(perRow) * 12) / perRow);
  const nameOf = (t: ChatThread) => (locale === 'ko' ? t.character.ko?.name : locale === 'ja' ? t.character.ja?.name : locale === 'zh' ? t.character.zh?.name : locale === 'ar' ? t.character.ar?.name : undefined) ?? t.character.name;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      {threads.map((t) => (t.videos?.length ? <ThreadPoller key={t.character.id} thread={t} /> : null))}
      {/* 제목 + 두 칸: 숏츠(모두가 공개한 영상) / 내 영상(내가 만든 영상, 공개 신청) */}
      <View style={[styles.top, isRTL && { flexDirection: 'row-reverse' }]}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground, textAlign: ta }]}>{copy.title}</Text>
        <View testID="videos-tabs" style={[styles.tabs, { backgroundColor: colors.glass, borderColor: colors.glassLine }, isRTL && { flexDirection: 'row-reverse' }]}>
          {(['shorts', 'mine'] as const).map((k) => (
            <Pressable key={k} testID={`videos-tab-${k}`} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)}
              style={[styles.tab, tab === k && { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }, isRTL && { flexDirection: 'row-reverse' }]}>
              <Ionicons name={k === 'shorts' ? 'play-circle-outline' : 'film-outline'} size={15} color={tab === k ? colors.primary : colors.mutedForeground} />
              <Text style={{ color: tab === k ? colors.primary : colors.secondaryForeground, fontSize: 13.5, fontWeight: W.bold }}>{k === 'shorts' ? copy.all : sc.tabMine}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {tab === 'shorts' ? <ShortsFeed focused={focused} {...(params.short ? { firstId: params.short } : {})} /> : (
      <FlatList
        data={groups}
        keyExtractor={(g) => g.thread.character.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={{ marginBottom: 14, marginTop: 2 }}>
            <Text style={{ color: colors.mutedForeground, fontSize: 12.5, lineHeight: 18, textAlign: ta }}>{copy.note}</Text>
          </View>
        }
        ListEmptyComponent={
          <StatePanel icon={<Ionicons name="film-outline" size={22} color={colors.primary} />} title={copy.empty} body={copy.emptyBody} action={copy.go} onAction={() => router.navigate('/chats')} testID="videos-empty" />
        }
        renderItem={({ item: group }) => {
          const { thread } = group;
          const name = nameOf(thread);
          return (
            <View testID={`videos-chat-${thread.character.id}`} style={styles.group}>
              <Pressable accessibilityRole="link" accessibilityLabel={`${copy.chat}: ${name}`} onPress={() => router.push(`/chat/${thread.character.id}`)}
                style={[styles.groupHead, isRTL && { flexDirection: 'row-reverse' }]}>
                <Avatar portrait={thread.character.portrait} name={name} size={32} uri={mediaUri(thread.character.custom?.imageUrl ?? thread.character.imageUrl)} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 16, fontWeight: W.bold, textAlign: ta }}>{name}</Text>
                  <Text style={{ color: colors.mutedForeground, fontSize: 12, textAlign: ta }}>{copy.count(group.videos.length)} · {relativeTime(group.videos.at(-1)!.createdAt, locale)}</Text>
                </View>
                <View style={[styles.chatLink, { borderColor: colors.glassLine }, isRTL && { flexDirection: 'row-reverse' }]}>
                  <Text style={{ color: colors.secondaryForeground, fontSize: 12, fontWeight: W.semibold }}>{copy.chat}</Text>
                  <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={14} color={colors.secondaryForeground} />
                </View>
              </Pressable>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, isRTL && { flexDirection: 'row-reverse' }]}>
                {group.videos.map((video) => {
                  const src = mediaUri(video.url);
                  const ratio = video.aspectRatio === '16:9' ? 16 / 9 : video.aspectRatio === '4:3' ? 4 / 3 : video.aspectRatio === '3:4' ? 3 / 4 : video.aspectRatio === '1:1' ? 1 : 9 / 16;
                  const done = video.status === 'SUCCEEDED' && !!src;
                  return (
                    <View key={video.id} testID={`videos-item-${video.id}`} style={{ width: cardW }}>
                      <Pressable accessibilityRole="button" accessibilityLabel={video.title ?? name} disabled={!done} onPress={() => setOpen({ video, thread })}
                        style={[styles.thumb, { height: Math.min(cardW / ratio, cardW * 1.8), backgroundColor: colors.secondary, borderColor: colors.glassLine }]}>
                        {done ? <View pointerEvents="none" style={StyleSheet.absoluteFill}><VideoPlayer src={src!} mode="thumb" /></View> : (
                          <View style={styles.center}>
                            {video.status === 'FAILED' ? <Ionicons name="alert-circle-outline" size={22} color={colors.destructive} /> : <ActivityIndicator color={colors.accent} />}
                            <Text style={{ color: video.status === 'FAILED' ? colors.destructive : colors.secondaryForeground, fontSize: 12, marginTop: 6 }}>{video.status === 'FAILED' ? copy.failed : copy.running}</Text>
                          </View>
                        )}
                        {done ? <View style={styles.play}><Ionicons name="play" size={20} color="#fff" /></View> : null}
                      </Pressable>
                      <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 13, fontWeight: W.semibold, marginTop: 6, textAlign: ta }}>{video.title ?? name}</Text>
                      <Text numberOfLines={1} style={{ color: colors.mutedForeground, fontSize: 11.5, marginTop: 2, textAlign: ta }}>{relativeTime(video.createdAt, locale)}</Text>
                      {done ? <ShortPublishRow jobId={video.id} defaultTitle={video.title ?? name} mine={myShorts.byJob.get(video.id)} member={myShorts.member} /> : null}
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          );
        }}
      />
      )}
      <VideoViewer src={open ? mediaUri(open.video.url) ?? null : null} {...(open?.video.title ? { title: open.video.title } : {})} onClose={() => setOpen(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, width: '100%', maxWidth: 960, alignSelf: 'center' },
  title: { fontSize: 26, fontWeight: W.bold, letterSpacing: -0.5 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10, width: '100%', maxWidth: 960, alignSelf: 'center' },
  thumb: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  play: { position: 'absolute', alignSelf: 'center', top: '42%', width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  group: { marginBottom: 24 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  chatLink: { flexDirection: 'row', alignItems: 'center', gap: 2, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  row: { gap: 12, paddingRight: 4 },
  tabs: { flexDirection: 'row', gap: 4, borderWidth: 1, borderRadius: 999, padding: 3 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: 'transparent', borderRadius: 999, paddingHorizontal: 13, paddingVertical: 6 },
});
