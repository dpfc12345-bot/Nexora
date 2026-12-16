import React, { useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { W } from '@/components/NexoraUI';

/** Creator Studio 편집기 부품 (섹션·입력칸·목록·단계 선택·모드 탭·버튼) */

export function useDir() {
  const { isRTL } = useLocale();
  return { isRTL, ta: isRTL ? 'right' as const : 'left' as const, row: { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const } };
}

export function Section({ title, sub, children, defaultOpen = false, testID, icon, tint }: { title: string; sub?: string; children: ReactNode; defaultOpen?: boolean; testID?: string; icon?: keyof typeof Ionicons.glyphMap; tint?: string }) {
  const colors = useColors();
  const { ta, row } = useDir();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={[s.section, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
      {open && tint ? <View pointerEvents="none" style={[s.sectionGlow, { backgroundColor: tint }]} /> : null}
      <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={[row, s.sectionHead]}>
        {icon ? (
          <View style={[s.sectionIcon, { backgroundColor: `${tint ?? colors.primary}26` }]}>
            <Ionicons name={icon} size={17} color={tint ?? colors.accent} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: W.bold, textAlign: ta }}>{title}</Text>
          {sub ? <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 2, textAlign: ta }}>{sub}</Text> : null}
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.mutedForeground} />
      </Pressable>
      {open ? <View style={s.sectionBody}>{children}</View> : null}
    </View>
  );
}

export function Label({ children, hint }: { children: string; hint?: string }) {
  const colors = useColors();
  const { ta } = useDir();
  return (
    <View style={{ marginTop: 14, marginBottom: 6 }}>
      <Text style={{ color: colors.mutedForeground, fontSize: 12.5, fontWeight: W.semibold, textAlign: ta }}>{children}</Text>
      {hint ? <Text style={{ color: colors.mutedForeground, opacity: 0.8, fontSize: 11.5, marginTop: 2, textAlign: ta }}>{hint}</Text> : null}
    </View>
  );
}

export function Field({ label, hint, value, onChange, max, multiline, placeholder, testID, numeric, compact }: {
  label?: string; hint?: string; value: string; onChange: (v: string) => void; max: number; multiline?: boolean; placeholder?: string; testID?: string; numeric?: boolean; compact?: boolean;
}) {
  const colors = useColors();
  const { ta } = useDir();
  return (
    <View style={compact ? { flex: 1 } : undefined}>
      {label ? <Label hint={hint}>{label}</Label> : null}
      <TextInput testID={testID} value={value} onChangeText={(v) => onChange(numeric ? v.replace(/[^0-9-]/g, '') : v)} placeholder={placeholder} placeholderTextColor={colors.mutedForeground}
        maxLength={max} multiline={multiline} keyboardType={numeric ? 'numbers-and-punctuation' : 'default'} selectionColor={colors.primary}
        style={[s.input, multiline && s.multi, { color: colors.foreground, backgroundColor: colors.glass, borderColor: colors.glassLine, textAlign: ta }]} />
      {multiline && value.length > max * 0.7 ? <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 3, textAlign: 'right' }}>{value.length}/{max}</Text> : null}
    </View>
  );
}

/** 문장 목록 (말투 예시, 절대 하지 않는 것, 태그) */
export function ListField({ label, items, onChange, count, max, placeholder, addLabel, testID }: {
  label: string; items: string[]; onChange: (v: string[]) => void; count: number; max: number; placeholder?: string; addLabel: string; testID?: string;
}) {
  const colors = useColors();
  const { row } = useDir();
  return (
    <View>
      <Label>{label}</Label>
      <View style={{ gap: 6 }}>
        {items.map((it, i) => (
          <View key={i} style={[row, { gap: 6, alignItems: 'center' }]}>
            <View style={{ flex: 1 }}>
              <Field value={it} onChange={(v) => onChange(items.map((x, j) => (j === i ? v : x)))} max={max} placeholder={placeholder} testID={testID ? `${testID}-${i}` : undefined} />
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="remove" hitSlop={6} onPress={() => onChange(items.filter((_, j) => j !== i))} style={s.iconBtn}>
              <Ionicons name="close-circle" size={20} color={colors.mutedForeground} />
            </Pressable>
          </View>
        ))}
        {items.length < count ? (
          <Pressable testID={testID ? `${testID}-add` : undefined} accessibilityRole="button" onPress={() => onChange([...items, ''])} style={[row, s.addBtn, { borderColor: colors.glassLine }]}>
            <Ionicons name="add" size={16} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: 13, fontWeight: W.semibold }}>{addLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const LEVELS = [0, 25, 50, 75, 100] as const;
/** 성향 5단계 (0·25·50·75·100). 가운데가 기본. 프롬프트에는 3단계 문장으로만 들어간다. */
export function Levels({ labels, value, onChange, testID }: { labels: [string, string, string]; value: number | undefined; onChange: (v: number) => void; testID?: string }) {
  const colors = useColors();
  const { ta, row } = useDir();
  const current = value ?? 50;
  const nearest = LEVELS.reduce((a, b) => (Math.abs(b - current) < Math.abs(a - current) ? b : a));
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={{ color: colors.foreground, fontSize: 13.5, fontWeight: W.semibold, textAlign: ta }}>{labels[0]}</Text>
      <View style={[row, { alignItems: 'center', gap: 8, marginTop: 6 }]}>
        <Text style={[s.levelEnd, { color: colors.mutedForeground, textAlign: 'center' }]}>{labels[1]}</Text>
        <View style={[row, { flex: 1, justifyContent: 'space-between' }]}>
          {LEVELS.map((l) => {
            const on = l === nearest;
            return (
              <Pressable key={l} testID={testID ? `${testID}-${l}` : undefined} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${labels[0]} ${l}`} hitSlop={4} onPress={() => onChange(l)}
                style={[s.dot, { borderColor: on ? colors.primary : colors.glassLine, backgroundColor: on ? colors.primary : l === 50 ? colors.glass : 'transparent' }]} />
            );
          })}
        </View>
        <Text style={[s.levelEnd, { color: colors.mutedForeground, textAlign: 'center' }]}>{labels[2]}</Text>
      </View>
    </View>
  );
}

export function Choice<T extends string | boolean>({ label, options, value, onChange, testID }: { label: string; options: { value: T; label: string }[]; value: T | undefined; onChange: (v: T) => void; testID?: string }) {
  const colors = useColors();
  const { row } = useDir();
  return (
    <View>
      {label ? <Label>{label}</Label> : null}
      <View style={[row, { flexWrap: 'wrap', gap: 6 }]}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={String(o.value)} testID={testID ? `${testID}-${String(o.value)}` : undefined} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)}
              style={[s.choice, { backgroundColor: on ? colors.primarySoft : colors.glass, borderColor: on ? colors.primaryLine : colors.glassLine }]}>
              <Text style={{ color: on ? colors.accent : colors.secondaryForeground, fontSize: 13, fontWeight: on ? W.bold : W.medium }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function ModeTabs<K extends string>({ tabs, value, onChange }: { tabs: { key: K; label: string; sub: string }[]; value: K; onChange: (k: K) => void }) {
  const colors = useColors();
  const { row } = useDir();
  const active = tabs.find((t) => t.key === value);
  return (
    <View>
      <View style={[row, s.tabs, { backgroundColor: colors.glass, borderColor: colors.glassLine }]}>
        {tabs.map((t) => {
          const on = t.key === value;
          return (
            <Pressable key={t.key} testID={`studio-mode-${t.key}`} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(t.key)}
              style={[s.tab, on && { backgroundColor: colors.primary }]}>
              <Text style={{ color: on ? colors.primaryForeground : colors.secondaryForeground, fontSize: 13.5, fontWeight: W.bold }}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {active ? <Text style={{ color: colors.mutedForeground, fontSize: 12, textAlign: 'center', marginTop: 6 }}>{active.sub}</Text> : null}
    </View>
  );
}

export function Button({ label, onPress, busy, disabled, kind = 'primary', icon, testID, style }: {
  label: string; onPress: () => void; busy?: boolean; disabled?: boolean; kind?: 'primary' | 'ghost' | 'danger'; icon?: keyof typeof Ionicons.glyphMap; testID?: string; style?: object;
}) {
  const colors = useColors();
  const { row } = useDir();
  const bg = kind === 'primary' ? colors.primary : 'transparent';
  const fg = kind === 'primary' ? colors.primaryForeground : kind === 'danger' ? colors.destructive : colors.foreground;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [row, s.btn, { backgroundColor: bg, borderColor: kind === 'primary' ? bg : colors.glassLine, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 }, style]}>
      {busy ? <ActivityIndicator size="small" color={fg} /> : icon ? <Ionicons name={icon} size={17} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: 15, fontWeight: W.bold }}>{label}</Text>
    </Pressable>
  );
}

/** 선택형 카드 (시작 화면의 만들기 방법) */
export function OptionCard({ icon, title, sub, onPress, testID }: { icon: keyof typeof Ionicons.glyphMap; title: string; sub: string; onPress: () => void; testID?: string }) {
  const colors = useColors();
  const { ta, row, isRTL } = useDir();
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [row, s.option, { backgroundColor: colors.card, borderColor: colors.glassLine, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      <View style={[s.optionIcon, { backgroundColor: colors.primarySoft }]}>
        <Ionicons name={icon} size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.foreground, fontSize: 14.5, fontWeight: W.bold, textAlign: ta }}>{title}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 2, textAlign: ta }}>{sub}</Text>
      </View>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.mutedForeground} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  section: { borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  sectionHead: { paddingHorizontal: 16, paddingVertical: 14, alignItems: 'center', gap: 12 },
  sectionIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  sectionGlow: { position: 'absolute', top: 0, left: 0, right: 0, height: 3, opacity: 0.8 },
  sectionBody: { paddingHorizontal: 16, paddingBottom: 16 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, fontSize: 14.5 },
  multi: { minHeight: 80, paddingTop: 10, paddingBottom: 10, textAlignVertical: 'top' },
  iconBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  addBtn: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 12, height: 40, alignItems: 'center', justifyContent: 'center', gap: 4 },
  levelEnd: { width: 56, fontSize: 11.5 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
  choice: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  tabs: { borderWidth: 1, borderRadius: 22, padding: 4, gap: 4 },
  tab: { flex: 1, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  btn: { height: 50, borderRadius: 25, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 18 },
  option: { borderWidth: 1, borderRadius: 16, padding: 14, alignItems: 'center', gap: 12 },
  optionIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});

/**
 * 여러 줄 입력칸에서 엔터 = 보내기 (채팅 화면과 같다). 휴대폰 키보드는 '보내기' 키, 웹은 Shift+엔터로 줄바꿈.
 * 한글 등 IME 조합 중의 엔터는 글자 확정용이므로 무시한다.
 */
export function enterToSend(send: () => void) {
  return {
    returnKeyType: 'send' as const,
    submitBehavior: 'submit' as const,
    onSubmitEditing: () => send(),
    onKeyPress: (e: { nativeEvent: unknown; preventDefault?: () => void }) => {
      if (Platform.OS !== 'web') return;
      const ev = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean; keyCode?: number };
      if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing || ev.keyCode === 229) return;
      e.preventDefault?.();
      send();
    },
  };
}
