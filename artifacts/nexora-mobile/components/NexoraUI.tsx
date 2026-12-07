import React, { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming, Easing } from 'react-native-reanimated';
import type { AiCharacter } from '@nexora/shared';
import { useColors } from '@/hooks/useColors';
import { useLocale } from '@/contexts/LocaleContext';
import { useAudienceMode } from '@/contexts/AudienceContext';
import { portraitScenes } from './portrait-scenes';

export const brandIcon = require('../assets/images/justu-mark.png');
export const brandIconBlue = require('../assets/images/justu-mark-blue.png');
export const nightArt = require('../assets/images/justu-new-york-evening.webp');

/**
 * Preview artwork for all catalog portrait keys. Fictional
 * illustrations only; mapped once so discover, profile, avatar and chat agree.
 */
const PORTRAITS: Record<AiCharacter['portrait'], number> = {
  nora: require('../assets/images/justu-nora-new-york.webp'),
  violet: require('../assets/images/justu-sana-amman.webp'),
  teal: require('../assets/images/justu-layla-dubai.webp'),
  elias: require('../assets/images/justu-elias-new-york.webp'),
  omar: require('../assets/images/justu-omar-dubai.webp'),
  liam: require('../assets/images/justu-liam.webp'),
  noah: require('../assets/images/justu-noah.webp'),
  mateo: require('../assets/images/justu-mateo.webp'),
  james: require('../assets/images/justu-james.webp'),
  theo: require('../assets/images/justu-theo.webp'),
  luca: require('../assets/images/justu-luca.webp'),
  kai: require('../assets/images/justu-kai.webp'),
  arjun: require('../assets/images/justu-arjun.webp'),
  daniel: require('../assets/images/justu-daniel.webp'),
  ben: require('../assets/images/justu-ben.webp'),
  ava: require('../assets/images/justu-ava.webp'),
  chloe: require('../assets/images/justu-chloe.webp'),
  zoe: require('../assets/images/justu-zoe.webp'),
  isabella: require('../assets/images/justu-isabella.webp'),
  sophie: require('../assets/images/justu-sophie.webp'),
  maya: require('../assets/images/justu-maya.webp'),
  emma: require('../assets/images/justu-emma.webp'),
  aisha: require('../assets/images/justu-aisha.webp'),
  lucia: require('../assets/images/justu-lucia.webp'),
  grace: require('../assets/images/justu-grace.webp'),
  ruby: require('../assets/images/justu-ruby.webp'),
  nova: require('../assets/images/justu-nova.webp'),
  jax: require('../assets/images/justu-jax.webp'),
  willow: require('../assets/images/justu-willow.webp'),
  rowan: require('../assets/images/justu-rowan.webp'),
  skye: require('../assets/images/justu-skye.webp'),
  orion: require('../assets/images/justu-orion.webp'),
  echo: require('../assets/images/justu-echo.webp'),
  atlas: require('../assets/images/justu-atlas.webp'),
};
/** Focal point per artwork so small crops keep the face. */
const FOCUS: Partial<Record<AiCharacter['portrait'], { x: number; y: number }>> = {
  nora: { x: 0.5, y: 0.32 },
  violet: { x: 0.5, y: 0.26 },
  teal: { x: 0.51, y: 0.32 },
  elias: { x: 0.5, y: 0.3 },
  omar: { x: 0.5, y: 0.3 },
};
export const portraitSource = (p: string, variant: 'scene' | 'avatar' = 'scene') =>
  (variant === 'scene' ? portraitScenes[p as AiCharacter['portrait']] : undefined)
  ?? PORTRAITS[p as AiCharacter['portrait']] ?? PORTRAITS.nora;
const focusOf = (p: string) => FOCUS[p as AiCharacter['portrait']] ?? { x: 0.5, y: 0.3 };

/** System fonts have no named weights, so weight must be applied explicitly. */
export const W = { regular: '400', medium: '500', semibold: '600', bold: '700' } as const;

export function Brand({ compact = false }: { compact?: boolean }) {
  const colors = useColors();
  const mode = useAudienceMode();
  const { locale } = useLocale();
  const blue = mode === 'FOR_HIM';
  const label = locale === 'ar' ? (blue ? 'شعار JUSTU، باللون الأزرق' : 'شعار JUSTU، باللون الوردي') : (blue ? 'JUSTU logo, blue' : 'JUSTU logo, pink');
  return (
    <View style={styles.brand} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Image testID={blue ? 'brand-mark-blue' : 'brand-mark-pink'} source={blue ? brandIconBlue : brandIcon} style={[styles.brandMark, compact && styles.brandMarkSmall]} contentFit="contain" accessible={false} />
      {!compact && <Text style={[styles.brandName, { color: colors.foreground, fontWeight: W.bold }]}>JUSTU</Text>}
    </View>
  );
}

/** Fills its container. Use inside a sized, overflow-hidden box. */
export function Portrait({ portrait, name, style, focus, variant = 'scene' }: { portrait: string; name: string; style?: object; focus?: { x: number; y: number }; variant?: 'scene' | 'avatar' }) {
  const colors = useColors();
  const f = focus ?? focusOf(portrait);
  return (
    <Image
      source={portraitSource(portrait, variant)}
      style={[styles.portrait, { backgroundColor: colors.skeleton }, style]}
      contentFit="cover"
      contentPosition={{ left: `${f.x * 100}%`, top: `${f.y * 100}%` }}
      transition={220}
      accessibilityLabel={`${name}, fictional AI character ${variant === 'scene' ? 'scene' : 'portrait'}`}
    />
  );
}

export function Avatar({ portrait, name, size, radius, style, ring }: { portrait: string; name: string; size: number; radius?: number; style?: StyleProp<ViewStyle>; ring?: boolean }) {
  const colors = useColors();
  const r = radius ?? size / 2;
  const img = (
    <View style={{ width: size, height: size, borderRadius: r, overflow: 'hidden' }}>
      <Portrait portrait={portrait} name={name} focus={focusOf(portrait)} variant="avatar" />
    </View>
  );
  if (!ring) return <View style={style}>{img}</View>;
  return (
    <View style={[{ padding: 2.5, borderRadius: r + 4, borderWidth: 1.5, borderColor: colors.primary }, style]}>{img}</View>
  );
}

/** Bottom scrim for text over photography. */
export function Shade({ strength = 1, style }: { strength?: number; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[colors.scrimClear, colors.scrimMid, colors.scrim]}
      locations={[0.35 / strength, 0.72, 1]}
      style={[StyleSheet.absoluteFill, style]}
    />
  );
}

export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  const o = useSharedValue(0.55);
  useEffect(() => { o.value = withRepeat(withTiming(1, { duration: 850, easing: Easing.inOut(Easing.quad) }), -1, true); }, [o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ backgroundColor: colors.skeleton, borderRadius: 10 }, style, a]} />;
}

export function StatePanel({ title, body, action, onAction, testID = 'state-action', icon }: {
  title: string; body: string; action?: string; onAction?: () => void; loading?: boolean; testID?: string; icon?: React.ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={styles.statePanel}>
      {icon ? (
        <View style={[styles.stateMark, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>{icon}</View>
      ) : null}
      <Text style={[styles.stateTitle, { color: colors.foreground, fontWeight: W.semibold }]}>{title}</Text>
      <Text style={[styles.stateBody, { color: colors.mutedForeground }]}>{body}</Text>
      {action && onAction && (
        <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={action} onPress={onAction} style={({ pressed }) => [styles.stateButton, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
          <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold, fontSize: 15 }}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function LocaleToggle() {
  const { locale, setLocale } = useLocale();
  const colors = useColors();
  return (
    <Pressable testID="locale-toggle" accessibilityRole="button" accessibilityLabel={locale === 'en' ? 'Switch to Arabic' : 'Switch to English'} onPress={() => setLocale(locale === 'en' ? 'ar' : 'en')} style={[styles.localeButton, { borderColor: colors.glassLine, backgroundColor: colors.imageBadge }]}>
      <Text style={{ color: colors.onImage, fontWeight: W.semibold, fontSize: 13 }}>{locale === 'en' ? 'عربي' : 'EN'}</Text>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, testID }: { label: string; selected?: boolean; onPress?: () => void; testID?: string }) {
  const colors = useColors();
  if (!onPress) {
    return (
      <View style={[styles.tag, { backgroundColor: colors.glass, borderColor: colors.glassLine }]}>
        <Text numberOfLines={1} style={{ color: colors.secondaryForeground, fontWeight: W.medium, fontSize: 12.5 }}>{label}</Text>
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      {...(Platform.OS === 'web' ? { 'aria-pressed': !!selected } : {})}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, {
        backgroundColor: selected ? colors.primarySoft : colors.glass,
        borderColor: selected ? colors.primaryLine : colors.glassLine,
        transform: [{ scale: pressed ? 0.96 : 1 }],
      }]}
    >
      <Text numberOfLines={1} style={{ color: selected ? colors.accent : colors.secondaryForeground, fontWeight: selected ? W.semibold : W.medium, fontSize: 13.5 }}>{label}</Text>
    </Pressable>
  );
}

export function relativeTime(ts: number, ar: boolean): string {
  const diff = Math.max(0, Date.now() - ts);
  const m = Math.floor(diff / 60000);
  if (m < 1) return ar ? 'الآن' : 'now';
  if (m < 60) return ar ? `قبل ${m} د` : `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return ar ? `قبل ${h} س` : `${h}h`;
  return new Date(ts).toLocaleDateString(ar ? 'ar' : 'en', { month: 'short', day: 'numeric' });
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: { width: 28, height: 28 },
  brandMarkSmall: { width: 26, height: 26 },
  brandName: { fontSize: 14, letterSpacing: 3.2 },
  portrait: { width: '100%', height: '100%' },
  statePanel: { alignItems: 'center', paddingHorizontal: 28, paddingVertical: 36 },
  stateMark: { width: 56, height: 56, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  stateTitle: { fontSize: 18, marginBottom: 6, textAlign: 'center' },
  stateBody: { fontSize: 14, lineHeight: 21, marginBottom: 20, textAlign: 'center', maxWidth: 320 },
  stateButton: { minHeight: 46, borderRadius: 23, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
  localeButton: { minWidth: 44, height: 36, paddingHorizontal: 12, borderWidth: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 36, borderWidth: 1, borderRadius: 18, paddingHorizontal: 15, justifyContent: 'center' },
  tag: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
});
