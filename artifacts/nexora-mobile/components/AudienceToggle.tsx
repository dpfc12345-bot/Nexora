import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import type { AudienceMode } from '@nexora/shared';
import { useAudience } from '@/contexts/AudienceContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { W } from '@/components/NexoraUI';

/** Content orientation preference. Not the viewer's identity; never hides characters. */
export function AudienceToggle({ compact = false }: { compact?: boolean }) {
  const { mode, loading, saving, setMode } = useAudience();
  const { locale, isRTL } = useLocale();
  const colors = useColors();
  const [pendingMode, setPendingMode] = useState<AudienceMode | null>(null);
  const ar = locale === 'ar';
  const busy = loading || saving;
  const opts: { id: AudienceMode; key: string; label: string; a11y: string }[] = [
    { id: 'FOR_HIM', key: 'audience-for-him', label: ar ? 'له' : 'For Him', a11y: ar ? 'وضع المحتوى: له، يعرض الشخصيات النسائية أولًا' : 'Content mode: For Him, shows women characters first' },
    { id: 'FOR_HER', key: 'audience-for-her', label: ar ? 'لها' : 'For Her', a11y: ar ? 'وضع المحتوى: لها، يعرض الشخصيات الرجالية أولًا' : 'Content mode: For Her, shows men characters first' },
  ];
  const pick = (id: AudienceMode) => {
    if (busy || id === mode) return;
    setPendingMode(id);
    setMode(id).catch(() => undefined).finally(() => setPendingMode(null));
  };
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={ar ? 'تفضيل المحتوى، ليس هويتك' : 'Content preference, not your identity'}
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
            onPress={() => pick(o.id)}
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
