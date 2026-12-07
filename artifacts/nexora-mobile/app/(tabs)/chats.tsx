import React from 'react';
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useChat } from '@/contexts/ChatContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Avatar, StatePanel, W, relativeTime } from '@/components/NexoraUI';

export default function ChatsScreen() {
  const { threads, isGuest } = useChat();
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const ar = locale === 'ar';
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  const copy = ar ? {
    title: 'المحادثات', guestNote: 'محادثات الضيف في الذاكرة لهذه الجلسة فقط · قد تُمسح عند إعادة التحميل · لا حساب مطلوب', note: 'محفوظة لهذه الجلسة فقط · تُمسح عند إعادة التشغيل أو تسجيل الخروج', you: 'أنت: ',
    pending: 'يكتب الرد…', failed: 'لم يصل الرد', stopped: 'تم الإيقاف',
    empty: 'لا محادثات بعد', emptyBody: 'اختر شخصية من الاكتشاف وابدأ أول محادثة.', discover: 'اذهب إلى الاكتشاف', people: 'أشخاص حقيقيون', peopleSub: 'محادثات منفصلة مع مستخدمين حقيقيين بعد موافقة الطرفين',
  } : {
    title: 'Chats', guestNote: 'Guest chats live in memory for this session only · may reset on reload · no account needed', note: 'Kept for this session only · cleared on restart or sign-out', you: 'You: ',
    pending: 'Writing a reply…', failed: 'Reply didn’t arrive', stopped: 'Stopped',
    empty: 'No conversations yet', emptyBody: 'Pick a character in Discover and start your first chat.', discover: 'Go to Discover', people: 'Real people', peopleSub: 'Separate chats with real users after both of you agree',
  };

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
            <Pressable testID="chats-real-people" accessibilityRole="button" accessibilityLabel={copy.people} onPress={() => router.push('/people')} style={({ pressed }) => [styles.people, { borderColor: colors.glassLine, backgroundColor: pressed ? colors.secondary : colors.card }, row]}>
              <Ionicons name="people-outline" size={18} color={colors.accent} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 14.5, textAlign: ta }}>{copy.people}</Text>
                <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 1, textAlign: ta }}>{copy.peopleSub}</Text>
              </View>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.mutedForeground} />
            </Pressable>
          </View>
        }
        ListEmptyComponent={
          <StatePanel icon={<Ionicons name="chatbubbles-outline" size={22} color={colors.primary} />} title={copy.empty} body={copy.emptyBody} action={copy.discover} onAction={() => router.navigate('/')} testID="chats-empty-discover" />
        }
        ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: colors.border }]} />}
        renderItem={({ item: t }) => {
          const last = t.turns[t.turns.length - 1];
          const state = t.status === 'pending' ? copy.pending : t.status === 'error' ? copy.failed : t.status === 'cancelled' ? copy.stopped : null;
          return (
            <Pressable testID={`thread-${t.character.id}`} accessibilityRole="button" accessibilityLabel={`${t.character.name}, ${last?.content ?? ''}`} onPress={() => router.push(`/chat/${t.character.id}`)} style={({ pressed }) => [styles.item, { backgroundColor: pressed ? colors.card : 'transparent', transform: [{ scale: pressed ? 0.985 : 1 }] }, row]}>
              <Avatar portrait={t.character.portrait} name={t.character.name} size={56} radius={18} ring={t.status === 'pending'} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={[row, { justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }]}>
                  <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 16, flexShrink: 1 }}>{t.character.name}</Text>
                  <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{relativeTime(t.updatedAt, ar)}</Text>
                </View>
                {state ? (
                  <Text numberOfLines={1} style={{ color: t.status === 'error' ? colors.destructive : colors.primary, fontSize: 14, marginTop: 2, fontWeight: W.medium, textAlign: ta }}>{state}</Text>
                ) : (
                  <Text numberOfLines={2} style={{ color: colors.mutedForeground, fontSize: 14, lineHeight: 19, marginTop: 2, textAlign: ta }}>{last?.role === 'user' ? copy.you : ''}{last?.content}</Text>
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
