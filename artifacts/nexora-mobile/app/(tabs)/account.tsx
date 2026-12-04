import React from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/contexts/AuthContext';
import { useLocale, type AppLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Brand, W } from '@/components/NexoraUI';

export default function AccountScreen() {
  const { user, busy, error, signOut } = useAuth();
  const { locale, setLocale, isRTL } = useLocale();
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const ar = locale === 'ar';
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  const copy = ar ? {
    title: 'الحساب', signedIn: 'مسجّل الدخول باسم', language: 'اللغة', about: 'عن هذه المعاينة', signout: 'تسجيل الخروج',
    limits: ['كل الشخصيات خيالية ومُنشأة بالذكاء الاصطناعي. للبالغين 18+.', 'ردود المحادثة تجريبية عامة وليست مبنية على الشخصية.', 'المحادثات تبقى في الذاكرة لهذه الجلسة فقط ولا تُحفظ على الخادم.', 'الإعجاب والتخطي يُحفظان في حسابك.'],
  } : {
    title: 'Account', signedIn: 'Signed in as', language: 'Language', about: 'About this preview', signout: 'Sign out',
    limits: ['Every character is fictional and AI-generated. Adults 18+.', 'Chat replies are generic mock previews, not based on the character.', 'Conversations live in memory for this session only — not saved to a server.', 'Likes and passes are saved to your account.'],
  };
  const langs: { id: AppLocale; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'ar', label: 'العربية' }];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.wrap}>
        <Text style={[styles.title, { color: colors.foreground, textAlign: ta }]}>{copy.title}</Text>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, row]}>
          <View style={[styles.initial, { backgroundColor: colors.secondary }]}>
            <Text style={{ color: colors.primary, fontWeight: W.bold, fontSize: 18 }}>{(user?.email ?? '?').slice(0, 1).toLocaleUpperCase()}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: colors.mutedForeground, fontSize: 12, textAlign: ta }}>{copy.signedIn}</Text>
            <Text testID="account-email" numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 16, marginTop: 2, textAlign: ta }}>{user?.email}</Text>
          </View>
        </View>

        <Text style={[styles.label, { color: colors.mutedForeground, textAlign: ta }]}>{copy.language}</Text>
        <View style={[styles.segment, { backgroundColor: colors.muted }, row]}>
          {langs.map((l) => (
            <Pressable key={l.id} testID={`account-lang-${l.id}`} accessibilityRole="button" accessibilityState={{ selected: locale === l.id }} onPress={() => setLocale(l.id)} style={[styles.segItem, locale === l.id && { backgroundColor: colors.card }]}>
              <Text style={{ color: locale === l.id ? colors.foreground : colors.mutedForeground, fontWeight: locale === l.id ? W.semibold : W.medium }}>{l.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: colors.mutedForeground, textAlign: ta }]}>{copy.about}</Text>
        <View style={[styles.list, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {copy.limits.map((l, i) => (
            <View key={l} style={[styles.limit, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }, row]}>
              <View style={[styles.dot, { backgroundColor: colors.tint }]} />
              <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 14, lineHeight: 20, textAlign: ta }}>{l}</Text>
            </View>
          ))}
        </View>

        {error ? <Text accessibilityRole="alert" style={{ color: colors.destructive, marginTop: 14, fontSize: 13, textAlign: ta }}>{error}</Text> : null}
        <Pressable testID="sign-out" accessibilityRole="button" accessibilityLabel={copy.signout} disabled={busy} onPress={() => { signOut().then(() => router.replace('/')).catch(() => undefined); }} style={({ pressed }) => [styles.signout, { borderColor: colors.border, backgroundColor: pressed ? colors.secondary : colors.card }, row]}>
          {busy ? <ActivityIndicator color={colors.destructive} /> : <>
            <Ionicons name="log-out-outline" size={19} color={colors.destructive} />
            <Text style={{ color: colors.destructive, fontWeight: W.semibold, fontSize: 15 }}>{copy.signout}</Text>
          </>}
        </Pressable>
        <View style={{ alignItems: 'center', marginTop: 24, opacity: 0.7 }}><Brand compact /></View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  wrap: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32, width: '100%', maxWidth: 560, alignSelf: 'center' },
  title: { fontSize: 30, fontWeight: W.bold, letterSpacing: -0.6, marginBottom: 14 },
  card: { borderWidth: 1, borderRadius: 16, padding: 14, alignItems: 'center', gap: 12 },
  initial: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 12, fontWeight: W.semibold, marginTop: 20, marginBottom: 8, letterSpacing: 0.3 },
  segment: { borderRadius: 12, padding: 3 },
  segItem: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  list: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14 },
  limit: { paddingVertical: 11, gap: 10, alignItems: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  signout: { marginTop: 20, minHeight: 48, borderWidth: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 8 },
});
