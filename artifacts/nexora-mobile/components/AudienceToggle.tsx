import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import type { AudienceMode } from '@nexora/shared';
import { useAudience } from '@/contexts/AudienceContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { W } from '@/components/NexoraUI';

/** Him / Her: 보고 싶은 캐릭터 성별 선택 (보는 사람의 정체성과 무관). 선택 시 그 성별만 보인다. */
export function AudienceToggle({ compact = false }: { compact?: boolean }) {
  const { mode, loading, saving, setMode } = useAudience();
  const { locale, isRTL } = useLocale();
  const colors = useColors();
  const [pendingMode, setPendingMode] = useState<AudienceMode | null>(null);
  const busy = loading || saving;
  // Him / Her 순서. Him = 남자 캐릭터만(FOR_HER), Her = 여자 캐릭터만(FOR_HIM). 다시 누르면 전체 보기.
  const opts: { id: AudienceMode; key: string; label: string; a11y: string }[] = [
    { id: 'FOR_HER', key: 'audience-for-her', ...pick(locale, {
      ar: { label: 'هو', a11y: 'الشخصيات الرجالية فقط' },
      ko: { label: 'Him', a11y: '남자 캐릭터만 보기' },
      ja: { label: 'Him', a11y: '男性キャラだけ表示' },
      zh: { label: 'Him', a11y: '只看男性角色' },
      en: { label: 'Him', a11y: 'Show male characters only' },
    }) },
    { id: 'FOR_HIM', key: 'audience-for-him', ...pick(locale, {
      ar: { label: 'هي', a11y: 'الشخصيات النسائية فقط' },
      ko: { label: 'Her', a11y: '여자 캐릭터만 보기' },
      ja: { label: 'Her', a11y: '女性キャラだけ表示' },
      zh: { label: 'Her', a11y: '只看女性角色' },
      en: { label: 'Her', a11y: 'Show female characters only' },
    }) },
  ];
  const choose = (id: AudienceMode) => {
    if (busy) return;
    const next = id === mode ? null : id;
    setPendingMode(id);
    setMode(next).catch(() => undefined).finally(() => setPendingMode(null));
  };
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={pick(locale, { ar: 'تفضيل المحتوى، ليس هويتك', ko: '보고 싶은 콘텐츠 설정 (내 정체성과 무관해요)', ja: '見たいコンテンツの設定（あなた自身の属性とは無関係です）', zh: '想看的内容偏好（与你本人的身份无关）', en: 'Content preference, not your identity' })}
      style={[styles.wrap, { borderColor: colors.glassLine, backgroundColor: colors.glass, opacity: loading ? 0.55 : 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      {opts.map((o) => {
        const sel = mode === o.id;
        const spinning = saving && pendingMode === o.id;
        return (
          <Pressable
            key={o.key}
            testID={o.key}
            accessibilityRole="button"
            accessibilityLabel={o.a11y}
            accessibilityState={{ selected: sel, disabled: busy, busy: spinning }}
            {...(Platform.OS === 'web' ? { 'aria-pressed': sel } : {})}
            disabled={busy}
            onPress={() => choose(o.id)}
            hitSlop={4}
            style={({ pressed }) => [styles.item, compact && styles.itemCompact, {
              backgroundColor: sel ? colors.primarySoft : 'transparent',
              borderColor: sel ? colors.primaryLine : 'transparent',
              transform: [{ scale: pressed ? 0.95 : 1 }],
            }]}
          >
            {spinning ? (
              <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)}>
                <ActivityIndicator size="small" color={colors.primary} style={{ transform: [{ scale: 0.7 }] }} />
              </Animated.View>
            ) : (
              <Text numberOfLines={1} style={{ color: sel ? colors.accent : colors.secondaryForeground, fontWeight: sel ? W.semibold : W.medium, fontSize: compact ? 12 : 12.5 }}>{o.label}</Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderWidth: 1, borderRadius: 18, padding: 2, gap: 2, alignItems: 'center' },
  item: { minHeight: 30, minWidth: 58, paddingHorizontal: 10, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  itemCompact: { minWidth: 50, paddingHorizontal: 8 },
});
