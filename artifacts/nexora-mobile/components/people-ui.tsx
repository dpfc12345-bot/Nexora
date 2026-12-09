import React from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useColors } from '@/hooks/useColors';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { W } from '@/components/NexoraUI';
import { ApiError } from '@/lib/query-client';

export function usePeopleLayout() {
  const { locale, isRTL } = useLocale();
  return {
    locale,
    ar: locale === 'ar',
    isRTL,
    ta: isRTL ? ('right' as const) : ('left' as const),
    row: isRTL ? ps.rowRTL : ps.row,
  };
}

export const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
export const isAccessError = (e: unknown) => e instanceof ApiError && [401, 403, 404, 410].includes(e.status);
export const newClientId = () => `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

export function PeopleShell({ title, subtitle, children, right, testID }: { title: string; subtitle?: string; children: React.ReactNode; right?: React.ReactNode; testID?: string }) {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { locale, isRTL, ta, row } = usePeopleLayout();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  return (
    <View testID={testID} style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      <View style={[ps.header, { borderColor: colors.border }, row]}>
        <Pressable testID="people-back" accessibilityRole="button" accessibilityLabel={pick(locale, { ar: 'رجوع', ko: '뒤로', ja: '戻る', zh: '返回', en: 'Back' })} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={ps.iconBtn}>
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.foreground} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 16, textAlign: ta }}>{title}</Text>
          {subtitle ? <Text numberOfLines={1} style={{ color: colors.mutedForeground, fontSize: 11.5, textAlign: ta }}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

export function Section({ title, hint, children, testID }: { title: string; hint?: string; children: React.ReactNode; testID?: string }) {
  const colors = useColors();
  const { ta } = usePeopleLayout();
  return (
    <View testID={testID} style={{ marginTop: 22 }}>
      <Text style={{ color: colors.mutedForeground, fontSize: 12, fontWeight: W.semibold, letterSpacing: 0.3, marginBottom: hint ? 2 : 8, textAlign: ta }}>{title}</Text>
      {hint ? <Text style={{ color: colors.mutedForeground, fontSize: 12.5, lineHeight: 18, marginBottom: 8, textAlign: ta }}>{hint}</Text> : null}
      <View style={[ps.panel, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>{children}</View>
    </View>
  );
}

export function Note({ icon = 'information-circle-outline', text, tone = 'muted', testID }: { icon?: React.ComponentProps<typeof Ionicons>['name']; text: string; tone?: 'muted' | 'error' | 'accent'; testID?: string }) {
  const colors = useColors();
  const { ta, row } = usePeopleLayout();
  const c = tone === 'error' ? colors.destructive : tone === 'accent' ? colors.accent : colors.mutedForeground;
  return (
    <View testID={testID} accessibilityRole={tone === 'error' ? 'alert' : undefined} style={[row, { gap: 8, alignItems: 'flex-start' }]}>
      <Ionicons name={icon} size={15} color={c} style={{ marginTop: 2 }} />
      <Text style={{ flex: 1, color: tone === 'error' ? colors.destructive : colors.secondaryForeground, fontSize: 13, lineHeight: 19, textAlign: ta }}>{text}</Text>
    </View>
  );
}

export function Btn({ label, onPress, kind = 'primary', disabled, busy, testID, icon, style }: {
  label: string; onPress: () => void; kind?: 'primary' | 'quiet' | 'danger'; disabled?: boolean; busy?: boolean; testID?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name']; style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const { row } = usePeopleLayout();
  const off = disabled || busy;
  const bg = kind === 'primary' ? (off ? colors.muted : colors.primary) : 'transparent';
  const fg = kind === 'primary' ? (off ? colors.mutedForeground : colors.primaryForeground) : kind === 'danger' ? colors.destructive : colors.foreground;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress}
      style={({ pressed }) => [ps.btn, row, { backgroundColor: bg, borderColor: kind === 'primary' ? bg : kind === 'danger' ? colors.destructive : colors.glassLine, opacity: pressed ? 0.85 : off && kind !== 'primary' ? 0.5 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, style]}>
      {busy ? <ActivityIndicator size="small" color={fg} /> : icon ? <Ionicons name={icon} size={16} color={fg} /> : null}
      <Text style={{ color: fg, fontWeight: W.semibold, fontSize: 14.5 }}>{label}</Text>
    </Pressable>
  );
}

export function Segmented<T extends string>({ options, value, onChange, disabled, testIDPrefix }: { options: { id: T; label: string; locked?: boolean }[]; value: T; onChange: (v: T) => void; disabled?: boolean; testIDPrefix: string }) {
  const colors = useColors();
  const { row } = usePeopleLayout();
  return (
    <View style={[ps.segment, { backgroundColor: colors.background, borderColor: colors.glassLine }, row]}>
      {options.map((o) => {
        const sel = o.id === value;
        const off = disabled || o.locked;
        return (
          <Pressable key={o.id} testID={`${testIDPrefix}-${o.id.toLowerCase()}`} accessibilityRole="button" accessibilityState={{ selected: sel, disabled: !!off }} {...(Platform.OS === 'web' ? { 'aria-pressed': sel } : {})} disabled={off} onPress={() => onChange(o.id)}
            style={[ps.segItem, sel && { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }, off && !sel && { opacity: 0.4 }]}>
            <Text numberOfLines={1} style={{ color: sel ? colors.accent : colors.mutedForeground, fontWeight: sel ? W.semibold : W.medium, fontSize: 13 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({ label, body, value, onChange, disabled, testID }: { label: string; body?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean; testID?: string }) {
  const colors = useColors();
  const { ta, row, isRTL } = usePeopleLayout();
  const on = value;
  const knobOffset = on !== isRTL ? 18 : 0;
  return (
    <Pressable testID={testID} accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on, disabled: !!disabled }} disabled={disabled} onPress={() => onChange(!on)} style={[row, { gap: 12, alignItems: 'center', opacity: disabled ? 0.5 : 1, paddingVertical: 4 }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.foreground, fontSize: 14.5, fontWeight: W.medium, textAlign: ta }}>{label}</Text>
        {body ? <Text style={{ color: colors.mutedForeground, fontSize: 12.5, lineHeight: 18, marginTop: 2, textAlign: ta }}>{body}</Text> : null}
      </View>
      <View style={[ps.track, { backgroundColor: on ? colors.primary : colors.muted, borderColor: on ? colors.primary : colors.glassLine }]}>
        <View style={[ps.knob, { backgroundColor: colors.foreground, transform: [{ translateX: knobOffset }] }]} />
      </View>
    </Pressable>
  );
}

/** Text-only marker for a real human, never an AI portrait. */
export function PersonMark({ name, size = 40 }: { name: string; size?: number }) {
  const colors = useColors();
  return (
    <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: colors.glassLine, backgroundColor: colors.secondary, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.secondaryForeground, fontWeight: W.semibold, fontSize: size * 0.4 }}>{(name.trim()[0] ?? '?').toLocaleUpperCase()}</Text>
    </View>
  );
}

export function RealBadge() {
  const colors = useColors();
  const { locale, row } = usePeopleLayout();
  return (
    <View testID="real-person-badge" style={[row, ps.badge, { borderColor: colors.glassLine, backgroundColor: colors.glass }]}>
      <Ionicons name="person-outline" size={11} color={colors.secondaryForeground} />
      <Text style={{ color: colors.secondaryForeground, fontSize: 11, fontWeight: W.semibold }}>{pick(locale, { ar: 'شخص حقيقي', ko: '실제 사람', ja: '実在の人', zh: '真实用户', en: 'Real person' })}</Text>
    </View>
  );
}

export const ps = StyleSheet.create({
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  header: { minHeight: 56, paddingHorizontal: 4, alignItems: 'center', gap: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  panel: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 12 },
  btn: { minHeight: 44, borderRadius: 22, borderWidth: 1, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', gap: 7 },
  segment: { borderRadius: 22, padding: 3, borderWidth: 1 },
  segItem: { flex: 1, minHeight: 38, borderRadius: 19, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  track: { width: 44, height: 26, borderRadius: 13, borderWidth: 1, padding: 2 },
  knob: { width: 20, height: 20, borderRadius: 10 },
  badge: { alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, alignSelf: 'flex-start' },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 10, fontSize: 15 },
});
