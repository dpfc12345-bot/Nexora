import React, { useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useChat, type ChatThread, type ChatVideo } from '@/contexts/ChatContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Avatar, StatePanel, W, relativeTime } from '@/components/NexoraUI';
import { mediaUri } from '@/lib/media';
import { useVideoPolling } from '@/components/ChatVideo';
import { VideoPlayer, VideoViewer } from '@/components/VideoPlayer';

/**
 * 영상모음: 모든 채팅방에서 만든 영상을 최신순으로 모아 본다.
 * 영상 목록은 채팅과 함께 이 기기에 저장된다 (채팅방마다 최근 30개).
 */

type Item = { video: ChatVideo; thread: ChatThread };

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
  const copy = pick(locale, {
    ko: { title: '영상모음', note: '내가 만든 영상이 모두 여기 모여요 · 이 기기에 저장돼요', empty: '아직 만든 영상이 없어요', emptyBody: '채팅 화면의 🎥 동그라미 버튼을 눌러 대화를 영상으로 만들어 보세요.', go: '채팅으로 가기', running: '만드는 중…', failed: '만들지 못했어요', chat: '대화 보기' },
    en: { title: 'Videos', note: 'Every video you made, saved on this device', empty: 'No videos yet', emptyBody: 'Tap the round 🎥 button in a chat to turn the conversation into a video.', go: 'Go to chats', running: 'Making…', failed: 'Couldn’t be made', chat: 'Open chat' },
    ja: { title: '動画', note: '作った動画はすべてここに保存されます（この端末）', empty: 'まだ動画がありません', emptyBody: 'チャット画面の丸い 🎥 ボタンで会話を動画にしてみよう。', go: 'チャットへ', running: '作成中…', failed: '作成できませんでした', chat: '会話を見る' },
    zh: { title: '视频合集', note: '你做的所有视频都在这里 · 保存在此设备上', empty: '还没有视频', emptyBody: '在聊天页面点圆形 🎥 按钮，把对话做成视频吧。', go: '去聊天', running: '制作中…', failed: '未能生成', chat: '查看对话' },
    ar: { title: 'الفيديوهات', note: 'كل الفيديوهات التي صنعتها محفوظة على هذا الجهاز', empty: 'لا فيديوهات بعد', emptyBody: 'اضغط زر 🎥 الدائري في المحادثة لتحويلها إلى فيديو.', go: 'إلى المحادثات', running: 'جارٍ الإنشاء…', failed: 'تعذّر الإنشاء', chat: 'فتح المحادثة' },
  });

  const items = useMemo<Item[]>(() => threads
    .flatMap((thread) => (thread.videos ?? []).filter((v) => v.status !== 'BLOCKED').map((video) => ({ video, thread })))
    .sort((a, b) => b.video.createdAt - a.video.createdAt), [threads]);

  const cols = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const listWidth = Math.min(width, 960) - 32;
  const cardW = (listWidth - (cols - 1) * 12) / cols;
  const nameOf = (t: ChatThread) => (locale === 'ko' ? t.character.ko?.name : locale === 'ja' ? t.character.ja?.name : locale === 'zh' ? t.character.zh?.name : locale === 'ar' ? t.character.ar?.name : undefined) ?? t.character.name;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      {threads.map((t) => (t.videos?.length ? <ThreadPoller key={t.character.id} thread={t} /> : null))}
      <FlatList
        key={cols}
        data={items}
        numColumns={cols}
        keyExtractor={(i) => i.video.id}
        contentContainerStyle={styles.list}
        columnWrapperStyle={cols > 1 ? { gap: 12 } : undefined}
        ListHeaderComponent={
          <View style={{ marginBottom: 12, marginTop: 8 }}>
            <Text style={[styles.title, { color: colors.foreground, textAlign: ta }]}>{copy.title}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 2, textAlign: ta }}>{copy.note}</Text>
          </View>
        }
        ListEmptyComponent={
          <StatePanel icon={<Ionicons name="film-outline" size={22} color={colors.primary} />} title={copy.empty} body={copy.emptyBody} action={copy.go} onAction={() => router.navigate('/chats')} testID="videos-empty" />
        }
        renderItem={({ item }) => {
          const { video, thread } = item;
          const src = mediaUri(video.url);
          const ratio = video.aspectRatio === '16:9' ? 16 / 9 : video.aspectRatio === '4:3' ? 4 / 3 : video.aspectRatio === '3:4' ? 3 / 4 : video.aspectRatio === '1:1' ? 1 : 9 / 16;
          const done = video.status === 'SUCCEEDED' && !!src;
          const name = nameOf(thread);
          return (
            <View testID={`videos-item-${video.id}`} style={{ width: cardW, marginBottom: 16 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={video.title ?? name} disabled={!done} onPress={() => setOpen(item)}
                style={[styles.thumb, { height: Math.min(cardW / ratio, cardW * 1.8), backgroundColor: colors.secondary, borderColor: colors.glassLine }]}>
                {done ? <View pointerEvents="none" style={StyleSheet.absoluteFill}><VideoPlayer src={src!} mode="thumb" /></View> : (
                  <View style={styles.center}>
                    {video.status === 'FAILED' ? <Ionicons name="alert-circle-outline" size={22} color={colors.destructive} /> : <ActivityIndicator color={colors.accent} />}
                    <Text style={{ color: video.status === 'FAILED' ? colors.destructive : colors.secondaryForeground, fontSize: 12, marginTop: 6 }}>{video.status === 'FAILED' ? copy.failed : copy.running}</Text>
                  </View>
                )}
                {done ? <View style={styles.play}><Ionicons name="play" size={20} color="#fff" /></View> : null}
              </Pressable>
              <Text numberOfLines={1} style={{ color: colors.foreground, fontSize: 13.5, fontWeight: W.semibold, marginTop: 6, textAlign: ta }}>{video.title ?? name}</Text>
              <Pressable accessibilityRole="link" accessibilityLabel={`${copy.chat}: ${name}`} onPress={() => router.push(`/chat/${thread.character.id}`)} style={[styles.who, isRTL && { flexDirection: 'row-reverse' }]}>
                <Avatar portrait={thread.character.portrait} name={name} size={20} uri={mediaUri(thread.character.custom?.imageUrl ?? thread.character.imageUrl)} />
                <Text numberOfLines={1} style={{ flex: 1, color: colors.mutedForeground, fontSize: 12, textAlign: ta }}>{name} · {relativeTime(video.createdAt, locale)}</Text>
              </Pressable>
            </View>
          );
        }}
      />
      <VideoViewer src={open ? mediaUri(open.video.url) ?? null : null} {...(open?.video.title ? { title: open.video.title } : {})} onClose={() => setOpen(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, width: '100%', maxWidth: 960, alignSelf: 'center' },
  title: { fontSize: 30, fontWeight: W.bold, letterSpacing: -0.6 },
  thumb: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  play: { position: 'absolute', alignSelf: 'center', top: '42%', width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  who: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
});
