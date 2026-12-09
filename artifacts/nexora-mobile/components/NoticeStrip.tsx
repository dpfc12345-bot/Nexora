import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn } from 'react-native-reanimated';
import { pickText } from '@nexora/shared';
import { useContent } from '@/contexts/ContentContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { W } from '@/components/NexoraUI';

/** 공지 색: 안내(중립) · 이벤트(브랜드 분홍) · 주의(호박색) */
const TONES = {
  event: { bg: 'rgba(242,84,127,0.14)', line: 'rgba(242,84,127,0.5)', icon: '#f2547f', name: 'sparkles' as const },
  warning: { bg: 'rgba(245,165,36,0.13)', line: 'rgba(245,165,36,0.5)', icon: '#f5a524', name: 'warning-outline' as const },
};

/** 둘러보기 맨 위 공지 띠. 어드민에서 켜고 끈다. 닫으면 이번 실행 동안 같은 공지는 다시 나오지 않는다. */
export function NoticeStrip() {
  const { notice, dismissedNotices, dismissNotice } = useContent();
  const { locale, isRTL } = useLocale();
  const colors = useColors();
  const text = notice.enabled ? pickText(notice.text, locale) : undefined;
  if (!text) return null;
  const key = JSON.stringify(notice.text);
  if (dismissedNotices.has(key)) return null;

  const tone = notice.tone === 'info' ? { bg: colors.glass, line: colors.glassLine, icon: colors.secondaryForeground, name: 'megaphone-outline' as const } : TONES[notice.tone];
  const link = notice.linkUrl || undefined;
  const copy = pick(locale, {
    en: { open: 'Open notice link', close: 'Dismiss notice', label: 'Notice' },
    ko: { open: '공지 링크 열기', close: '공지 닫기', label: '공지' },
    ja: { open: 'お知らせのリンクを開く', close: 'お知らせを閉じる', label: 'お知らせ' },
    zh: { open: '打开公告链接', close: '关闭公告', label: '公告' },
    ar: { open: 'فتح رابط الإشعار', close: 'إغلاق الإشعار', label: 'إشعار' },
  });
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  const body = (
    <>
      <Ionicons name={tone.name} size={16} color={tone.icon} />
      <Text testID="notice-text" numberOfLines={3} style={[styles.text, { color: colors.foreground, textAlign: isRTL ? 'right' : 'left' }]}>{text}</Text>
      {link ? <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={15} color={colors.mutedForeground} /> : null}
    </>
  );
  return (
    <Animated.View entering={FadeIn.duration(220)} testID={`notice-strip-${notice.tone}`} accessibilityRole="summary" accessibilityLabel={`${copy.label}: ${text}`}
      style={[styles.strip, row, { backgroundColor: tone.bg, borderColor: tone.line }]}>
      {link ? (
        <Pressable testID="notice-open" accessibilityRole="link" accessibilityLabel={`${copy.open}: ${text}`} onPress={() => { Linking.openURL(link).catch(() => undefined); }}
          style={({ pressed }) => [styles.main, row, { opacity: pressed ? 0.7 : 1 }]}>
          {body}
        </Pressable>
      ) : (
        <View style={[styles.main, row]}>{body}</View>
      )}
      <Pressable testID="notice-dismiss" accessibilityRole="button" accessibilityLabel={copy.close} onPress={() => dismissNotice(key)} hitSlop={10} style={styles.close}>
        <Ionicons name="close" size={16} color={colors.mutedForeground} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  strip: { alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 12, marginBottom: 10, marginTop: 2, gap: 8 },
  main: { flex: 1, alignItems: 'center', gap: 9 },
  text: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: W.medium },
  close: { padding: 2 },
});
