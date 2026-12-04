import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLocale } from '@/contexts/LocaleContext';

export const noraPortrait = require('../assets/images/nora-portrait.jpg');
export const brandIcon = require('../assets/images/nexora-brand-icon.png');

export function Brand({ compact = false }: { compact?: boolean }) {
  const colors = useColors();
  const { fonts } = useLocale();
  return (
    <View style={styles.brand}>
      <Image source={brandIcon} style={[styles.brandMark, compact && styles.brandMarkSmall]} />
      {!compact && <Text style={[styles.brandName, { color: colors.foreground, fontFamily: fonts.bold }]}>NEXORA</Text>}
    </View>
  );
}

export function Portrait({ portrait, name, style }: { portrait: string; name: string; style?: object }) {
  const colors = useColors();
  const { fonts } = useLocale();
  if (portrait === 'nora') return <Image source={noraPortrait} style={[styles.portrait, style]} resizeMode="cover" accessibilityLabel={`${name}, fictional AI character portrait`} />;
  const palette = portrait === 'violet'
    ? { base: colors.portraitVioletBase, mid: colors.portraitVioletMid, deep: colors.portraitVioletDeep }
    : portrait === 'teal'
      ? { base: colors.portraitTealBase, mid: colors.portraitTealMid, deep: colors.portraitTealDeep }
      : { base: colors.secondary, mid: colors.tint, deep: colors.primary };
  return (
    <View style={[styles.portrait, { backgroundColor: palette.base }, style]}>
      <View style={[styles.fallbackOrb, { backgroundColor: palette.mid }]} />
      <View style={[styles.fallbackInitial, { borderColor: colors.card, backgroundColor: palette.deep }]}>
        <Text style={{ color: colors.primaryForeground, fontFamily: fonts.medium, fontSize: 38 }}>{name.slice(0, 1).toLocaleUpperCase()}</Text>
      </View>
      <Text style={[styles.fallbackCaption, { color: colors.foreground, fontFamily: fonts.medium }]}>FICTIONAL PORTRAIT</Text>
    </View>
  );
}

export function StatePanel({ title, body, action, onAction, loading = false, testID = 'state-action' }: {
  title: string; body: string; action?: string; onAction?: () => void; loading?: boolean; testID?: string;
}) {
  const colors = useColors();
  const { fonts, isRTL } = useLocale();
  return (
    <View style={styles.statePanel}>
      <View style={[styles.stateMark, { borderColor: colors.border }]}>
        <Text style={{ color: colors.primary, fontFamily: fonts.medium }}>{loading ? 'N' : '·'}</Text>
      </View>
      <Text style={[styles.stateTitle, { color: colors.foreground, fontFamily: fonts.semibold, textAlign: isRTL ? 'right' : 'left' }]}>{title}</Text>
      <Text style={[styles.stateBody, { color: colors.mutedForeground, fontFamily: fonts.regular, textAlign: 'center' }]}>{body}</Text>
      {action && onAction && (
        <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={action} onPress={onAction} style={[styles.stateButton, { backgroundColor: colors.primary }]}>
          <Text style={{ color: colors.primaryForeground, fontFamily: fonts.semibold }}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function LocaleToggle() {
  const { locale, setLocale, fonts, isRTL } = useLocale();
  const colors = useColors();
  return (
    <Pressable testID="locale-toggle" accessibilityRole="button" accessibilityLabel={locale === 'en' ? 'Switch to Arabic' : 'Switch to English'} onPress={() => setLocale(locale === 'en' ? 'ar' : 'en')} style={[styles.localeButton, { borderColor: colors.border }, isRTL && { flexDirection: 'row-reverse' }]}>
      <Text style={{ color: colors.primary, fontFamily: fonts.semibold }}>{locale === 'en' ? 'ع' : 'EN'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 38, height: 38, borderRadius: 19 },
  brandMarkSmall: { width: 30, height: 30, borderRadius: 15 },
  brandName: { fontSize: 13, letterSpacing: 2.3 },
  portrait: { width: '100%', height: '100%', overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  fallbackOrb: { position: 'absolute', width: 250, height: 250, borderRadius: 125, opacity: 0.58, top: -75, right: -70 },
  fallbackInitial: { width: 106, height: 106, borderRadius: 53, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  fallbackCaption: { position: 'absolute', bottom: 18, fontSize: 9, letterSpacing: 2 },
  statePanel: { alignItems: 'center', paddingHorizontal: 28, paddingVertical: 42, borderRadius: 20 },
  stateMark: { width: 48, height: 48, borderWidth: 1, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  stateTitle: { fontSize: 20, marginBottom: 8 },
  stateBody: { fontSize: 14, lineHeight: 22, marginBottom: 20 },
  stateButton: { minHeight: 46, borderRadius: 12, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
  localeButton: { width: 40, height: 40, borderWidth: 1, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
