import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/contexts/AuthContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Avatar, Brand, LocaleToggle, W } from '@/components/NexoraUI';

export function AuthScreen() {
  const { busy, error, authenticate, clearError } = useAuth();
  const { locale, isRTL } = useLocale();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const ar = locale === 'ar';
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  const copy = ar ? {
    title: 'تحدّث مع شخصيات خيالية', sub: 'اكتشف شخصيات ذكاء اصطناعي، اقرأ عنها، وابدأ محادثة مباشرة.',
    login: 'تسجيل الدخول', register: 'إنشاء حساب', email: 'البريد الإلكتروني', password: 'كلمة المرور',
    submit: mode === 'login' ? 'تسجيل الدخول' : 'إنشاء الحساب', hint: '12 حرفًا على الأقل',
    switch: mode === 'login' ? 'جديد هنا؟ إنشاء حساب' : 'لديك حساب؟ تسجيل الدخول',
    note: 'للبالغين 18+ · كل الشخصيات خيالية ومُنشأة بالذكاء الاصطناعي',
    min: 'يجب أن تتكوّن كلمة المرور من 12 حرفًا على الأقل.', bad: 'يرجى إدخال بريد إلكتروني صالح.', fail: 'تعذّر إكمال الطلب. حاول مرة أخرى.',
  } : {
    title: 'Talk with fictional characters', sub: 'Discover AI personalities, read who they are, and start a conversation.',
    login: 'Sign in', register: 'Create account', email: 'Email', password: 'Password',
    submit: mode === 'login' ? 'Sign in' : 'Create account', hint: 'At least 12 characters',
    switch: mode === 'login' ? 'New to NEXORA? Create an account' : 'Already have an account? Sign in',
    note: 'Adults 18+ · Every character is fictional and AI-generated',
    min: 'Password must be at least 12 characters.', bad: 'Enter a valid email address.', fail: 'We couldn’t complete that request. Please try again.',
  };

  function switchMode(next: 'login' | 'register') { setMode(next); setFormError(''); clearError(); }

  async function submit() {
    setFormError('');
    clearError();
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setFormError(copy.bad); return; }
    if (password.length < 12) { setFormError(copy.min); return; }
    try {
      await authenticate(mode, { email: email.trim(), password });
      setPassword('');
    } catch (e) {
      setFormError(e instanceof Error ? e.message : copy.fail);
    }
  }

  const inputStyle = [styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }];
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="dark" />
      <KeyboardAwareScrollViewCompat contentContainerStyle={[styles.scroll, { paddingBottom: bottomInset + 24 }]} bottomOffset={24} keyboardShouldPersistTaps="handled">
        <View style={[styles.top, row]}><Brand /><LocaleToggle /></View>
        <View style={styles.wrap}>
          <View style={[styles.faces, row]}>
            <Avatar portrait="nora" name="Nora" size={44} style={{ borderWidth: 2, borderColor: colors.background }} />
          </View>
          <Text style={[styles.title, { color: colors.foreground, textAlign: ta }]}>{copy.title}</Text>
          <Text style={[styles.sub, { color: colors.mutedForeground, textAlign: ta }]}>{copy.sub}</Text>

          <View style={[styles.tabs, { backgroundColor: colors.muted }, row]}>
            {(['login', 'register'] as const).map((item) => (
              <Pressable key={item} testID={`auth-tab-${item}`} accessibilityRole="tab" accessibilityState={{ selected: mode === item }} onPress={() => switchMode(item)} style={[styles.tab, mode === item && { backgroundColor: colors.card }]}>
                <Text style={{ color: mode === item ? colors.foreground : colors.mutedForeground, fontWeight: mode === item ? W.semibold : W.medium, fontSize: 14 }}>{item === 'login' ? copy.login : copy.register}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.label, { color: colors.foreground, textAlign: ta }]}>{copy.email}</Text>
          <TextInput testID="auth-email" accessibilityLabel={copy.email} autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} textContentType="emailAddress" style={inputStyle} textAlign="left" placeholder="name@example.com" placeholderTextColor={colors.mutedForeground} returnKeyType="next" />
          <View style={[styles.labelRow, row]}>
            <Text style={[styles.label, { color: colors.foreground, marginTop: 0 }]}>{copy.password}</Text>
            {mode === 'register' && <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{copy.hint}</Text>}
          </View>
          <TextInput testID="auth-password" accessibilityLabel={copy.password} autoCapitalize="none" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} secureTextEntry value={password} onChangeText={setPassword} textContentType={mode === 'login' ? 'password' : 'newPassword'} style={inputStyle} textAlign="left" returnKeyType="go" onSubmitEditing={() => void submit()} />
          {(formError || error) ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.destructive, textAlign: ta }]}>{formError || error}</Text> : null}

          <Pressable testID="auth-submit" accessibilityRole="button" accessibilityLabel={copy.submit} onPress={() => void submit()} disabled={busy} style={({ pressed }) => [styles.primary, { backgroundColor: colors.primary, opacity: pressed || busy ? 0.85 : 1 }, row]}>
            {busy ? <ActivityIndicator color={colors.primaryForeground} /> : <>
              <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold, fontSize: 16 }}>{copy.submit}</Text>
              <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={18} color={colors.primaryForeground} />
            </>}
          </Pressable>
          <Pressable testID="auth-switch" accessibilityRole="button" onPress={() => switchMode(mode === 'login' ? 'register' : 'login')} style={styles.switch}>
            <Text style={{ color: colors.primary, fontWeight: W.medium, fontSize: 14 }}>{copy.switch}</Text>
          </Pressable>
          <Text style={[styles.note, { color: colors.mutedForeground }]}>{copy.note}</Text>
        </View>
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingHorizontal: 22 },
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  top: { minHeight: 56, alignItems: 'center', justifyContent: 'space-between' },
  wrap: { width: '100%', maxWidth: 440, alignSelf: 'center', paddingTop: 20 },
  faces: { marginBottom: 14 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: W.bold, letterSpacing: -0.4 },
  sub: { fontSize: 15, lineHeight: 22, marginTop: 6, marginBottom: 22 },
  tabs: { borderRadius: 12, padding: 3, marginBottom: 6 },
  tab: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  label: { fontSize: 13, fontWeight: W.semibold, marginBottom: 6, marginTop: 14 },
  labelRow: { justifyContent: 'space-between', alignItems: 'baseline', marginTop: 14 },
  input: { height: 48, borderWidth: 1, borderRadius: 11, paddingHorizontal: 14, fontSize: 16 },
  error: { marginTop: 10, fontSize: 13, lineHeight: 19 },
  primary: { minHeight: 50, borderRadius: 12, marginTop: 20, alignItems: 'center', justifyContent: 'center', gap: 8 },
  switch: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  note: { fontSize: 12, textAlign: 'center', marginTop: 8 },
});
