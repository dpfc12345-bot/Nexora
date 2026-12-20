import React, { useMemo } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useChat } from '@/contexts/ChatContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Avatar, StatePanel, W, relativeTime } from '@/components/NexoraUI';
import { mediaUri } from '@/lib/media';
import { useContent } from '@/contexts/ContentContext';
import { useDiscoveryQuery } from '@/lib/api-hooks';
import { langProps } from '@/lib/text-lang';
import { speechOnly } from '@/lib/narration';

export default function ChatsScreen() {
  const { threads, isGuest } = useChat();
  const { features } = useContent();
  // 어드민이 캐릭터 이미지를 바꾸면 목록에도 최신 이미지를 보여 준다 (없으면 대화 시작 때 저장한 값)
  const discovery = useDiscoveryQuery(threads.length > 0);
  const live = useMemo(() => new Map((discovery.data ?? []).map((c) => [c.id, c])), [discovery.data]);
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const ko = locale === 'ko';
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  const copy = pick(locale, { ar: {
    title: 'المحادثات', guestNote: 'تُحفظ المحادثات على هذا الجهاز · لا حساب مطلوب', note: 'تُحفظ المحادثات على هذا الجهاز', you: 'أنت: ',
    pending: 'يكتب الرد…', failed: 'لم يصل الرد', stopped: 'تم الإيقاف',
    empty: 'لا محادثات بعد', emptyBody: 'اختر شخصية من الاكتشاف وابدأ أول محادثة.', discover: 'اذهب إلى الاكتشاف', people: 'أشخاص حقيقيون', peopleSub: 'محادثات منفصلة مع مستخدمين حقيقيين بعد موافقة الطرفين',
  }, ko: {
    title: '채팅', guestNote: '대화는 이 기기(브라우저)에 저장돼요 · 계정이 필요 없어요', note: '대화는 이 기기에 저장돼요', you: '나: ',
    pending: '답장을 쓰는 중…', failed: '답장이 도착하지 않았어요', stopped: '중지됨',
    empty: '아직 대화가 없어요', emptyBody: '발견 탭에서 캐릭터를 골라 첫 대화를 시작해 보세요.', discover: '발견으로 가기', people: '실제 사람', peopleSub: '서로 동의한 뒤 실제 사용자와 나누는 별도의 채팅',
  }, ja: {
    title: 'チャット', guestNote: '会話はこの端末（ブラウザ）に保存されます · アカウント不要', note: '会話はこの端末に保存されます', you: 'あなた: ',
    pending: '返信を書いています…', failed: '返信が届きませんでした', stopped: '停止しました',
    empty: 'まだ会話がありません', emptyBody: '「見つける」でキャラクターを選んで、最初のチャットを始めてみよう。', discover: '「見つける」へ', people: 'リアルな人', peopleSub: 'お互いに同意したあと、実際のユーザーと話せる別のチャット',
  }, zh: {
    title: '聊天', guestNote: '对话保存在此设备（浏览器）上 · 无需账号', note: '对话保存在此设备上', you: '我：',
    pending: '正在回复…', failed: '回复未送达', stopped: '已停止',
    empty: '还没有对话', emptyBody: '去「发现」挑一个角色，开始你们的第一次聊天吧。', discover: '去发现', people: '真人交友', peopleSub: '双方同意后，与真实用户单独聊天',
  }, en: {
    title: 'Chats', guestNote: 'Chats are saved on this device · no account needed', note: 'Chats are saved on this device', you: 'You: ',
    pending: 'Writing a reply…', failed: 'Reply didn’t arrive', stopped: 'Stopped',
    empty: 'No conversations yet', emptyBody: 'Pick a character in Discover and start your first chat.', discover: 'Go to Discover', people: 'Real people', peopleSub: 'Separate chats with real users after both of you agree',
  } });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      <FlatList
        data={threads}
        keyExtractor={(t) => t.character.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={{ marginBottom: 10, marginTop: 8 }}>
            <Text style={[styles.title, { color: colors.foreground, textAlign: ta }]}>{copy.title}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 2, textAlign: ta }}>{isGuest ? copy.guestNote : copy.note}</Text>
            {features.people ? <Pressable testID="chats-real-people" accessibilityRole="button" accessibilityLabel={copy.people} onPress={() => router.push('/people')} style={({ pressed }) => [styles.people, { borderColor: colors.glassLine, backgroundColor: pressed ? colors.secondary : colors.card }, row]}>
              <Ionicons name="people-outline" size={18} color={colors.accent} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 14.5, textAlign: ta }}>{copy.people}</Text>
                <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 1, textAlign: ta }}>{copy.peopleSub}</Text>
              </View>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.mutedForeground} />
            </Pressable> : null}
          </View>
        }
        ListEmptyComponent={
          <StatePanel icon={<Ionicons name="chatbubbles-outline" size={22} color={colors.primary} />} title={copy.empty} body={copy.emptyBody} action={copy.discover} onAction={() => router.navigate('/')} testID="chats-empty-discover" />
        }
        ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: colors.border }]} />}
        renderItem={({ item: t }) => {
          const last = t.turns[t.turns.length - 1];
          const name = ko ? (t.character.ko?.name ?? t.character.name) : locale === 'ja' ? (t.character.ja?.name ?? t.character.name) : locale === 'zh' ? (t.character.zh?.name ?? t.character.name) : locale === 'ar' ? (t.character.ar?.name ?? t.character.name) : t.character.name;
          const state = t.status === 'pending' ? copy.pending : t.status === 'error' ? copy.failed : t.status === 'cancelled' ? copy.stopped : null;
          return (
            <Pressable testID={`thread-${t.character.id}`} accessibilityRole="button" accessibilityLabel={`${name}, ${last?.content ?? ''}`} onPress={() => router.push(`/chat/${t.character.id}`)} style={({ pressed }) => [styles.item, { backgroundColor: pressed ? colors.card : 'transparent', transform: [{ scale: pressed ? 0.985 : 1 }] }, row]}>
              <Avatar portrait={t.character.portrait} name={name} size={56} radius={18} ring={t.status === 'pending'} uri={mediaUri(t.character.custom?.imageUrl ?? live.get(t.character.id)?.imageUrl ?? t.character.imageUrl)} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={[row, { justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }]}>
                  <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 16, flexShrink: 1 }}>{name}</Text>
                  <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{relativeTime(t.updatedAt, locale)}</Text>
                </View>
                {state ? (
                  <Text numberOfLines={1} style={{ color: t.status === 'error' ? colors.destructive : colors.primary, fontSize: 14, marginTop: 2, fontWeight: W.medium, textAlign: ta }}>{state}</Text>
                ) : (
                  <Text numberOfLines={2} style={{ color: colors.mutedForeground, fontSize: 14, lineHeight: 19, marginTop: 2, textAlign: ta }} {...langProps(last?.content)}>{last?.role === 'user' ? copy.you : ''}{last ? speechOnly(last.content) : ''}</Text>
                )}
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  list: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, width: '100%', maxWidth: 640, alignSelf: 'center' },
  title: { fontSize: 30, fontWeight: W.bold, letterSpacing: -0.6 },
  item: { alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 8, borderRadius: 18 },
  people: { marginTop: 12, minHeight: 54, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', gap: 12 },
  sep: { height: StyleSheet.hairlineWidth, marginStart: 78 },
});
