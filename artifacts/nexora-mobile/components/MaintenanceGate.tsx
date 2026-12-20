import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { pickText } from '@nexora/shared';
import { useContent } from '@/contexts/ContentContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Brand, W } from '@/components/NexoraUI';

/** 어드민이 점검 안내를 켜면 앱 전체를 덮는 안내 화면. 꺼지면(1분마다 확인) 저절로 사라진다. */
export function MaintenanceGate() {
  const { maintenance, refresh } = useContent();
  const { locale } = useLocale();
  const colors = useColors();
  const [checking, setChecking] = useState(false);
  if (!maintenance.enabled) return null;
  const copy = pick(locale, {
    en: { title: 'We’ll be right back', body: 'JUSTU is undergoing maintenance. Please check back in a little while.', retry: 'Check again' },
    ko: { title: '잠시 점검 중이에요', body: 'JUSTU를 더 좋게 만들기 위해 점검하고 있어요. 잠시 후 다시 찾아 주세요.', retry: '다시 확인' },
    ja: { title: 'ただいまメンテナンス中です', body: 'JUSTUはただいまメンテナンス中です。しばらくしてから、もう一度お試しください。', retry: 'もう一度確認' },
    zh: { title: '系统维护中', body: 'JUSTU 正在进行维护，请稍后再来。', retry: '重新检查' },
    ar: { title: 'سنعود قريبًا', body: 'يخضع JUSTU للصيانة حاليًا. يُرجى المحاولة بعد قليل.', retry: 'تحقق مرة أخرى' },
  });
  const message = pickText(maintenance.message, locale) ?? copy.body;
  const check = async () => {
    setChecking(true);
    try { await refresh(); } finally { setChecking(false); }
  };
  return (
    <View testID="maintenance-screen" accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.wrap, { backgroundColor: colors.background }]}>
      <StatusBar style="light" />
      <Brand />
      <View style={[styles.mark, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>
        <Ionicons name="construct-outline" size={26} color={colors.primary} />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>{copy.title}</Text>
      <Text testID="maintenance-message" style={[styles.body, { color: colors.mutedForeground }]}>{message}</Text>
      <Pressable testID="maintenance-retry" accessibilityRole="button" accessibilityLabel={copy.retry} disabled={checking} onPress={() => void check()}
        style={({ pressed }) => [styles.btn, { borderColor: colors.glassLine, backgroundColor: pressed ? colors.secondary : colors.glass }]}>
        {checking ? <ActivityIndicator color={colors.primary} /> : <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 15 }}>{copy.retry}</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { zIndex: 1000, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 14 },
  mark: { width: 64, height: 64, borderRadius: 32, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  title: { fontSize: 22, fontWeight: W.bold, textAlign: 'center', letterSpacing: -0.4 },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 360 },
  btn: { marginTop: 8, minHeight: 46, minWidth: 160, borderRadius: 23, borderWidth: 1, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
});
