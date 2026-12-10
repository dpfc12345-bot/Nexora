import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { localizeCharacter, type AiCharacter } from '@nexora/shared';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Avatar, W } from '@/components/NexoraUI';
import { characterImageUri } from '@/lib/media';

/** Like/Super Like 직후: 매치 알림 → 바로 대화로 들어간다. 가입은 묻지 않는다. */
export function MatchOverlay({ character: raw, onChat, onClose }: { character: AiCharacter; onChat: () => void; onClose: () => void }) {
  const colors = useColors();
  const { locale } = useLocale();
  const c = localizeCharacter(raw, locale);
  const showOpening = !!c.openingLine && (locale === 'en' || (locale === 'ko' && !!raw.ko?.openingLine) || (locale === 'ja' && !!raw.ja?.openingLine) || (locale === 'zh' && !!raw.zh?.openingLine) || (locale === 'ar' && !!raw.ar?.openingLine));
  const copy = pick(locale, {
    ar: { title: 'تطابق!', body: `${c.name} بانتظارك. ابدأ المحادثة الآن.`, chat: 'قل مرحبًا', later: 'تابع الاكتشاف' },
    ko: { title: '매치됐어요!', body: `${c.name}님이 기다리고 있어요. 지금 대화를 시작해 보세요.`, chat: '인사하기', later: '계속 스와이프' },
    ja: { title: 'マッチしました！', body: `${c.name}があなたを待っています。さっそく話しかけてみましょう。`, chat: '挨拶する', later: 'スワイプを続ける' },
    zh: { title: '配对成功！', body: `${c.name}正在等你，现在就开始聊天吧。`, chat: '打个招呼', later: '继续滑动' },
    en: { title: 'It’s a match!', body: `${c.name} is waiting for you. Start talking now.`, chat: 'Say hi', later: 'Keep swiping' },
  });
  return (
    <Animated.View entering={FadeIn.duration(180)} style={[StyleSheet.absoluteFill, styles.backdrop, { backgroundColor: 'rgba(10,6,12,0.86)' }]}>
      <Animated.View entering={ZoomIn.duration(260)} style={styles.inner}>
        <Text accessibilityRole="header" style={{ color: colors.primary, fontSize: 34, fontWeight: W.bold, letterSpacing: -0.8 }}>{copy.title}</Text>
        <View style={[styles.ring, { borderColor: colors.primary }]}>
          <Avatar portrait={c.portrait} name={c.name} size={132} uri={characterImageUri(raw)} />
        </View>
        <Text style={{ color: colors.foreground, fontSize: 16, textAlign: 'center', lineHeight: 22 }}>{copy.body}</Text>
        {showOpening ? (
          <Text style={{ color: colors.mutedForeground, fontSize: 14, fontStyle: 'italic', textAlign: 'center', lineHeight: 20 }}>“{c.openingLine}”</Text>
        ) : null}
        <Pressable testID="match-chat" accessibilityRole="button" onPress={onChat} style={({ pressed }) => [styles.primary, { backgroundColor: colors.primary, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
          <Ionicons name="chatbubble-ellipses" size={18} color={colors.primaryForeground} />
          <Text style={{ color: colors.primaryForeground, fontWeight: W.bold, fontSize: 16 }}>{copy.chat}</Text>
        </Pressable>
        <Pressable testID="match-close" accessibilityRole="button" onPress={onClose} style={{ padding: 10 }}>
          <Text style={{ color: colors.mutedForeground, fontWeight: W.semibold }}>{copy.later}</Text>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: { alignItems: 'center', justifyContent: 'center', padding: 24, zIndex: 20 },
  inner: { alignItems: 'center', gap: 16, maxWidth: 360, width: '100%' },
  ring: { borderWidth: 3, borderRadius: 80, padding: 4 },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: 26, alignSelf: 'stretch', marginTop: 6 },
});
