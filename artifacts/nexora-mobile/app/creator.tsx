import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Brand, W } from '@/components/NexoraUI';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { CREATOR_POLICY, type CreatorRevenueChannel } from '@/constants/creator-policy';
import { parseUsdCents, splitCreatorRevenue } from '@/lib/creator-revenue';
import { CREATOR_COPY } from '@/components/creator-copy';

export default function CreatorScreen() {
  const { locale, isRTL } = useLocale();
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const c = CREATOR_COPY[locale];
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;

  const [channel, setChannel] = useState<CreatorRevenueChannel>('chat');
  const [amount, setAmount] = useState('100.00');

  const usd = useMemo(() => new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: 'currency', currency: 'USD' }), [locale]);
  const usd0 = useMemo(() => new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }), [locale]);
  const pct = (bp: number) => new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { style: 'percent', maximumFractionDigits: 2 }).format(bp / 10000);

  const active = CREATOR_POLICY.channels.find((ch) => ch.id === channel)!;
  const cents = parseUsdCents(amount);
  const split = cents === null ? null : splitCreatorRevenue(cents, active.creatorBasisPoints);
  const { monthlyUsd, months } = CREATOR_POLICY.support;

  const goBack = () => { if (router.canGoBack()) router.back(); else router.replace('/account'); };

  const Section = ({ children }: { children: string }) => (
    <Text style={[styles.label, { color: colors.mutedForeground, textAlign: ta }]}>{children}</Text>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      <View style={[styles.header, row]}>
        <Pressable testID="creator-back" accessibilityRole="button" accessibilityLabel={c.back} onPress={goBack} hitSlop={8} style={styles.back}>
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={26} color={colors.foreground} />
        </Pressable>
        <Brand compact />
      </View>
      <KeyboardAwareScrollViewCompat bottomOffset={24} contentContainerStyle={[styles.wrap, { paddingBottom: insets.bottom + 40 }]}>
        <Text style={{ color: colors.accent, fontWeight: W.semibold, fontSize: 13, letterSpacing: 0.4, textAlign: ta }}>{c.eyebrow}</Text>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground, textAlign: ta }]}>{c.title}</Text>

        <View testID="creator-draft-notice" accessibilityRole="summary" style={[styles.notice, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }, row]}>
          <Ionicons name="document-text-outline" size={20} color={colors.accent} style={{ marginTop: 1 }} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.foreground, fontWeight: W.bold, fontSize: 15, textAlign: ta }}>{c.draftTitle}</Text>
            <Text style={{ color: colors.secondaryForeground, fontSize: 14, lineHeight: 21, marginTop: 4, textAlign: ta }}>{c.draftBody}</Text>
          </View>
        </View>

        <Section>{c.ratesTitle}</Section>
        <View style={[styles.list, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
          {CREATOR_POLICY.channels.map((ch, i) => (
            <View key={ch.id} testID={`creator-rate-${ch.id}`} style={[styles.rate, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }, row]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 15, textAlign: ta }}>{c.channel[ch.id]}</Text>
                <Text style={{ color: colors.mutedForeground, fontSize: 12.5, lineHeight: 18, marginTop: 2, textAlign: ta }}>{c.channelHint[ch.id]}</Text>
              </View>
              <Text style={{ color: colors.accent, fontWeight: W.bold, fontSize: 24, fontVariant: ['tabular-nums'] }}>{pct(ch.creatorBasisPoints)}</Text>
            </View>
          ))}
        </View>
        <Text style={[styles.note, { color: colors.mutedForeground, textAlign: ta }]}>{c.ratesNote}</Text>

        <Section>{c.calcTitle}</Section>
        <View style={[styles.calc, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
          <View style={[styles.segment, { backgroundColor: colors.secondary }, row]} accessibilityRole="tablist">
            {CREATOR_POLICY.channels.map((ch) => {
              const sel = ch.id === channel;
              return (
                <Pressable key={ch.id} testID={`creator-channel-${ch.id}`} accessibilityRole="button" accessibilityLabel={`${c.channel[ch.id]} ${pct(ch.creatorBasisPoints)}`} accessibilityState={{ selected: sel }} onPress={() => setChannel(ch.id)} style={[styles.segItem, sel && { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>
                  <Text style={{ color: sel ? colors.accent : colors.mutedForeground, fontWeight: sel ? W.semibold : W.medium, fontSize: 13, textAlign: 'center' }}>{c.channel[ch.id]}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={[row, { alignItems: 'center', gap: 8, marginTop: 16, marginBottom: 6 }]}>
            <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 13, fontWeight: W.medium, textAlign: ta }}>{c.amountLabel}</Text>
            <View style={[styles.tag, { borderColor: colors.primaryLine }]}><Text style={{ color: colors.accent, fontSize: 11.5, fontWeight: W.semibold }}>{c.exampleTag}</Text></View>
          </View>
          <View style={[styles.inputWrap, { backgroundColor: colors.input, borderColor: split ? colors.glassLine : colors.destructive }]}>
            <Text style={{ color: colors.mutedForeground, fontSize: 20, fontWeight: W.semibold }}>$</Text>
            <TextInput
              testID="creator-amount"
              accessibilityLabel={c.amountLabel}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              inputMode="decimal"
              maxLength={24}
              selectionColor={colors.primary}
              style={[styles.input, { color: colors.foreground, writingDirection: 'ltr', textAlign: 'left' }]}
            />
          </View>
          {split === null ? (
            <Text testID="creator-amount-error" accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 13, lineHeight: 19, marginTop: 8, textAlign: ta }}>{c.amountError}</Text>
          ) : (
            <View style={{ marginTop: 14, gap: 10 }}>
              <View style={[styles.result, row]}>
                <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 14, textAlign: ta }}>{c.creatorShare} · {pct(active.creatorBasisPoints)}</Text>
                <Text testID="creator-result-creator" style={{ color: colors.foreground, fontWeight: W.bold, fontSize: 22, fontVariant: ['tabular-nums'], writingDirection: 'ltr' }}>{usd.format(split.creatorCents / 100)}</Text>
              </View>
              <View style={[styles.result, row]}>
                <Text style={{ flex: 1, color: colors.mutedForeground, fontSize: 14, textAlign: ta }}>{c.platformShare} · {pct(10000 - active.creatorBasisPoints)}</Text>
                <Text testID="creator-result-platform" style={{ color: colors.secondaryForeground, fontWeight: W.semibold, fontSize: 17, fontVariant: ['tabular-nums'], writingDirection: 'ltr' }}>{usd.format(split.platformCents / 100)}</Text>
              </View>
              <Text style={{ color: colors.mutedForeground, fontSize: 12, textAlign: ta }}>{c.exampleOnly}</Text>
            </View>
          )}
        </View>
        <Text style={[styles.note, { color: colors.mutedForeground, textAlign: ta }]}>{c.calcNote}</Text>

        <Section>{c.grantTitle}</Section>
        <View testID="creator-grant" style={[styles.list, { backgroundColor: colors.card, borderColor: colors.glassLine, padding: 16 }]}>
          <View style={[row, { alignItems: 'baseline', flexWrap: 'wrap', gap: 6 }]}>
            <Text style={{ color: colors.foreground, fontSize: 26, fontWeight: W.bold }}>{usd0.format(monthlyUsd)}</Text>
            <Text style={{ color: colors.secondaryForeground, fontSize: 14 }}>{c.perMonth} {c.months(months)}</Text>
          </View>
          <Text style={{ color: colors.accent, fontSize: 14, fontWeight: W.semibold, marginTop: 4, textAlign: ta }}>{usd0.format(monthlyUsd * months)} {c.total}</Text>
          <Text style={{ color: colors.secondaryForeground, fontSize: 13.5, lineHeight: 20, marginTop: 10, textAlign: ta }}>{c.grantBody}</Text>
        </View>

        <View testID="creator-basis">
          <Section>{c.basisTitle}</Section>
          <View style={[styles.list, { backgroundColor: colors.card, borderColor: colors.glassLine, paddingHorizontal: 14 }]}>
            {c.basis.map((b, i) => (
              <View key={b} style={[styles.limit, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }, row]}>
                <View style={[styles.dot, { backgroundColor: colors.primary }]} />
                <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 14, lineHeight: 20, textAlign: ta }}>{b}</Text>
              </View>
            ))}
          </View>
          <Section>{c.pendingTitle}</Section>
          <View style={[styles.list, { backgroundColor: colors.card, borderColor: colors.glassLine, paddingHorizontal: 14 }]}>
            {c.pending.map((p, i) => (
              <View key={p} style={[styles.limit, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }, row]}>
                <Ionicons name="ellipse-outline" size={12} color={colors.mutedForeground} style={{ marginTop: 4 }} />
                <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 14, lineHeight: 20, textAlign: ta }}>{p}</Text>
              </View>
            ))}
          </View>
          <Text style={[styles.note, { color: colors.mutedForeground, textAlign: ta }]}>{c.noData}</Text>
        </View>
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  header: { paddingHorizontal: 8, height: 48, alignItems: 'center', justifyContent: 'space-between', paddingEnd: 16, width: '100%', maxWidth: 560, alignSelf: 'center' },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  wrap: { paddingHorizontal: 16, paddingTop: 4, width: '100%', maxWidth: 560, alignSelf: 'center' },
  title: { fontSize: 28, fontWeight: W.bold, letterSpacing: -0.5, marginTop: 2, marginBottom: 14 },
  notice: { borderWidth: 1, borderRadius: 20, padding: 14, gap: 10, alignItems: 'flex-start' },
  label: { fontSize: 12, fontWeight: W.semibold, marginTop: 22, marginBottom: 8, letterSpacing: 0.3 },
  list: { borderWidth: 1, borderRadius: 20 },
  rate: { paddingHorizontal: 16, paddingVertical: 13, alignItems: 'center', gap: 12 },
  note: { fontSize: 12.5, lineHeight: 18, marginTop: 8, paddingHorizontal: 4 },
  calc: { borderWidth: 1, borderRadius: 20, padding: 14 },
  segment: { borderRadius: 16, padding: 4, gap: 4 },
  segItem: { flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, paddingVertical: 6 },
  tag: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 },
  inputWrap: { flexDirection: 'row', ...(Platform.OS === 'web' ? {} : { direction: 'ltr' as const }), alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, minHeight: 54, gap: 6 },
  input: { flex: 1, fontSize: 22, fontWeight: W.semibold, paddingVertical: 10, fontVariant: ['tabular-nums'] },
  result: { alignItems: 'center', gap: 10 },
  limit: { paddingVertical: 11, gap: 10, alignItems: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
});
