import React from 'react';
import { Image, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLocale } from '@/contexts/LocaleContext';

export const noraPortrait = require('../assets/images/nora-portrait.jpg');
export const brandIcon = require('../assets/images/nexora-brand-icon.png');

/** System fonts have no named weights, so weight must be applied explicitly. */
export const W = { regular: '400', medium: '500', semibold: '600', bold: '700' } as const;

export function Brand({ compact = false }: { compact?: boolean }) {
  const colors = useColors();
  return (
    <View style={styles.brand}>
      <Image source={brandIcon} style={[styles.brandMark, compact && styles.brandMarkSmall]} />
      {!compact && <Text style={[styles.brandName, { color: colors.foreground, fontWeight: W.bold }]}>NEXORA</Text>}
    </View>
  );
}

/** Fills its container. Use inside a sized, overflow-hidden box. */
export function Portrait({ portrait, name, style }: { portrait: string; name: string; style?: object }) {
  const colors = useColors();
  if (portrait === 'nora') return <Image source={noraPortrait} style={[styles.portrait, style]} resizeMode="cover" accessibilityLabel={`${name}, fictional AI character portrait`} />;
  const palette = portraitPalette(portrait, colors);
  return (
    <View style={[styles.portrait, { backgroundColor: palette.base }, style]}>
      <View style={[styles.fallbackOrb, { backgroundColor: palette.mid }]} />
      <View style={[styles.fallbackInitial, { borderColor: colors.card, backgroundColor: palette.deep }]}>
        <Text style={{ color: colors.primaryForeground, fontWeight: W.medium, fontSize: 38 }}>{name.slice(0, 1).toLocaleUpperCase()}</Text>
      </View>
    </View>
  );
}

function portraitPalette(portrait: string, colors: ReturnType<typeof useColors>) {
  return portrait === 'violet'
    ? { base: colors.portraitVioletBase, mid: colors.portraitVioletMid, deep: colors.portraitVioletDeep }
    : portrait === 'teal'
      ? { base: colors.portraitTealBase, mid: colors.portraitTealMid, deep: colors.portraitTealDeep }
      : { base: colors.secondary, mid: colors.tint, deep: colors.primary };
}

/** Small identity avatar that scales its fallback initial to the size. */
export function Avatar({ portrait, name, size, radius, style }: { portrait: string; name: string; size: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  const r = radius ?? size / 2;
  const box = { width: size, height: size, borderRadius: r, overflow: 'hidden' as const };
  if (portrait === 'nora') return <View style={[box, style]}><Image source={noraPortrait} style={styles.portrait} resizeMode="cover" accessibilityLabel={`${name}, fictional AI character portrait`} /></View>;
  const palette = portraitPalette(portrait, colors);
  return (
    <View style={[box, { backgroundColor: palette.deep, alignItems: 'center', justifyContent: 'center' }, style]} accessibilityLabel={`${name}, fictional AI character`}>
      <View style={{ position: 'absolute', width: size * 0.9, height: size * 0.9, borderRadius: size, backgroundColor: palette.mid, opacity: 0.55, top: -size * 0.3, right: -size * 0.3 }} />
      <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold, fontSize: Math.round(size * 0.42) }}>{name.slice(0, 1).toLocaleUpperCase()}</Text>
    </View>
  );
}

export function StatePanel({ title, body, action, onAction, testID = 'state-action', icon }: {
  title: string; body: string; action?: string; onAction?: () => void; loading?: boolean; testID?: string; icon?: React.ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={styles.statePanel}>
      {icon ? <View style={[styles.stateMark, { backgroundColor: colors.secondary }]}>{icon}</View> : null}
      <Text style={[styles.stateTitle, { color: colors.foreground, fontWeight: W.semibold }]}>{title}</Text>
      <Text style={[styles.stateBody, { color: colors.mutedForeground }]}>{body}</Text>
      {action && onAction && (
        <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={action} onPress={onAction} style={({ pressed }) => [styles.stateButton, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}>
          <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold }}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function LocaleToggle() {
  const { locale, setLocale } = useLocale();
  const colors = useColors();
  return (
    <Pressable testID="locale-toggle" accessibilityRole="button" accessibilityLabel={locale === 'en' ? 'Switch to Arabic' : 'Switch to English'} onPress={() => setLocale(locale === 'en' ? 'ar' : 'en')} style={[styles.localeButton, { borderColor: colors.border }]}>
      <Text style={{ color: colors.primary, fontWeight: W.semibold }}>{locale === 'en' ? 'ع' : 'EN'}</Text>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, testID }: { label: string; selected?: boolean; onPress?: () => void; testID?: string }) {
  const colors = useColors();
  const content = <Text numberOfLines={1} style={{ color: selected ? colors.primaryForeground : colors.secondaryForeground, fontWeight: selected ? W.semibold : W.medium, fontSize: 13 }}>{label}</Text>;
  const style = [styles.chip, { backgroundColor: selected ? colors.primary : colors.card, borderColor: selected ? colors.primary : colors.border }];
  if (!onPress) return <View style={[styles.tag, { backgroundColor: colors.secondary }]}><Text numberOfLines={1} style={{ color: colors.primary, fontWeight: W.medium, fontSize: 12 }}>{label}</Text></View>;
  return <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ selected: !!selected }} onPress={onPress} style={style}>{content}</Pressable>;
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
  brandMark: { width: 32, height: 32, borderRadius: 16 },
  brandMarkSmall: { width: 26, height: 26, borderRadius: 13 },
  brandName: { fontSize: 13, letterSpacing: 2.3 },
  portrait: { width: '100%', height: '100%', overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  fallbackOrb: { position: 'absolute', width: 250, height: 250, borderRadius: 125, opacity: 0.58, top: -75, right: -70 },
  fallbackInitial: { width: 96, height: 96, borderRadius: 48, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  statePanel: { alignItems: 'center', paddingHorizontal: 28, paddingVertical: 32 },
  stateMark: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  stateTitle: { fontSize: 18, marginBottom: 6, textAlign: 'center' },
  stateBody: { fontSize: 14, lineHeight: 21, marginBottom: 18, textAlign: 'center', maxWidth: 320 },
  stateButton: { minHeight: 44, borderRadius: 12, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  localeButton: { width: 38, height: 38, borderWidth: 1, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 34, borderWidth: 1, borderRadius: 17, paddingHorizontal: 13, justifyContent: 'center' },
  tag: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
});
