import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/contexts/AuthContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Avatar, Brand, LocaleToggle, W, nightArt } from '@/components/NexoraUI';

export type AuthScreenProps = {
  initialMode?: 'login' | 'register';
  onSuccess?: () => void;
  onClose?: () => void;
  context?: string;
};

export function AuthScreen({ initialMode = 'login', onSuccess, onClose, context }: AuthScreenProps = {}) {
  const { busy, error, authenticate, clearError } = useAuth();
  const { locale, isRTL } = useLocale();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [focus, setFocus] = useState<'email' | 'password' | null>(null);
  const { height } = useWindowDimensions();
  const ar = locale === 'ar';
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  const copy = ar ? {
    title: 'شخص تعرفه بانتظارك', sub: 'رفقاء خياليون بالذكاء الاصطناعي. اقرأ عنهم ثم تابع المحادثة.',
    login: 'تسجيل الدخول', register: 'إنشاء حساب', email: 'البريد الإلكتروني', password: 'كلمة المرور',
    submit: mode === 'login' ? 'تسجيل الدخول' : 'إنشاء الحساب', hint: '12 حرفًا على الأقل',
    switch: mode === 'login' ? 'جديد هنا؟ إنشاء حساب' : 'لديك حساب؟ تسجيل الدخول',
    note: 'كل الشخصيات خيالية ومُنشأة بالذكاء الاصطناعي',
    min: 'يجب أن تتكوّن كلمة المرور من 12 حرفًا على الأقل.', bad: 'يرجى إدخال بريد إلكتروني صالح.', fail: 'تعذّر إكمال الطلب. حاول مرة أخرى.',
  } : {
    title: 'Someone you’d recognize is waiting', sub: 'Fictional AI companions. Read who they are, then pick up the conversation.',
    login: 'Sign in', register: 'Create account', email: 'Email', password: 'Password',
    submit: mode === 'login' ? 'Sign in' : 'Create account', hint: 'At least 12 characters',
    switch: mode === 'login' ? 'New to JUSTU? Create an account' : 'Already have an account? Sign in',
    note: 'Every character is fictional and AI-generated',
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
      onSuccess?.();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : copy.fail);
    }
  }

  const inputStyle = [styles.input, { backgroundColor: colors.glass, borderColor: colors.glassLine, color: colors.foreground }];
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style="light" />
      <View style={[styles.art, { height: Math.min(height * 0.56, 520) }]} pointerEvents="none">
        <Image source={nightArt} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ left: '80%', top: '42%' }} transition={300} />
        <LinearGradient colors={[colors.imageBadge, colors.scrimClear, colors.scrimMid, colors.background]} locations={[0, 0.3, 0.68, 1]} style={StyleSheet.absoluteFill} />
      </View>
      <KeyboardAwareScrollViewCompat contentContainerStyle={[styles.scroll, { paddingTop: topInset, paddingBottom: bottomInset + 24 }]} bottomOffset={24} keyboardShouldPersistTaps="handled">
        <View style={[styles.top, row]}>
          <Brand />
          <View style={[row, { alignItems: 'center', gap: 6 }]}>
            <LocaleToggle />
            {onClose ? (
              <Pressable testID="auth-close" accessibilityRole="button" accessibilityLabel={ar ? 'إغلاق' : 'Close'} onPress={() => { clearError(); onClose(); }} hitSlop={8} style={styles.close}>
                <Ionicons name="close" size={24} color={colors.onImage} />
              </Pressable>
            ) : null}
          </View>
        </View>
        <View style={[styles.wrap, { paddingTop: Math.max(height * 0.2, 90) }]}>
          <View style={[styles.faces, row]}>
            {(['nora', 'violet', 'teal'] as const).map((p, i) => (
              <Avatar key={p} portrait={p} name="" size={34} style={{ marginStart: i ? -10 : 0, borderWidth: 2, borderColor: colors.background, borderRadius: 19 }} />
            ))}
          </View>
          <Text style={[styles.title, { color: colors.onImage, textAlign: ta }]}>{copy.title}</Text>
          <Text style={[styles.sub, { color: colors.onImageMuted, textAlign: ta }]}>{context || copy.sub}</Text>

          <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
            <View style={[styles.tabs, { backgroundColor: colors.background }, row]}>
              {(['login', 'register'] as const).map((item) => (
                <Pressable key={item} testID={`auth-tab-${item}`} accessibilityRole="tab" accessibilityState={{ selected: mode === item }} onPress={() => switchMode(item)} style={[styles.tab, mode === item && { backgroundColor: colors.secondary }]}>
                  <Text style={{ color: mode === item ? colors.foreground : colors.mutedForeground, fontWeight: mode === item ? W.semibold : W.medium, fontSize: 14 }}>{item === 'login' ? copy.login : copy.register}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.label, { color: colors.secondaryForeground, textAlign: ta }]}>{copy.email}</Text>
            <TextInput testID="auth-email" accessibilityLabel={copy.email} autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} onFocus={() => setFocus('email')} onBlur={() => setFocus(null)} textContentType="emailAddress" selectionColor={colors.primary} style={[inputStyle, focus === 'email' && { borderColor: colors.primaryLine }]} textAlign="left" placeholder="name@example.com" placeholderTextColor={colors.mutedForeground} returnKeyType="next" />
            <View style={[styles.labelRow, row]}>
              <Text style={[styles.label, { color: colors.secondaryForeground, marginTop: 0 }]}>{copy.password}</Text>
              {mode === 'register' && <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{copy.hint}</Text>}
            </View>
            <TextInput testID="auth-password" accessibilityLabel={copy.password} autoCapitalize="none" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} secureTextEntry value={password} onChangeText={setPassword} onFocus={() => setFocus('password')} onBlur={() => setFocus(null)} textContentType={mode === 'login' ? 'password' : 'newPassword'} selectionColor={colors.primary} style={[inputStyle, focus === 'password' && { borderColor: colors.primaryLine }]} textAlign="left" returnKeyType="go" onSubmitEditing={() => void submit()} />
            {(formError || error) ? (
              <View style={[styles.errorRow, row]}>
                <Ionicons name="alert-circle" size={15} color={colors.destructive} />
                <Text accessibilityRole="alert" style={[styles.error, { color: colors.destructive, textAlign: ta }]}>{formError || error}</Text>
              </View>
            ) : null}

            <Pressable testID="auth-submit" accessibilityRole="button" accessibilityLabel={copy.submit} onPress={() => void submit()} disabled={busy} style={({ pressed }) => [styles.primary, { backgroundColor: colors.primary, opacity: busy ? 0.8 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, row]}>
              {busy ? <ActivityIndicator color={colors.primaryForeground} /> : <>
                <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold, fontSize: 16 }}>{copy.submit}</Text>
                <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={18} color={colors.primaryForeground} />
              </>}
            </Pressable>
          </View>
          <Pressable testID="auth-switch" accessibilityRole="button" onPress={() => switchMode(mode === 'login' ? 'register' : 'login')} style={styles.switch}>
            <Text style={{ color: colors.accent, fontWeight: W.medium, fontSize: 14 }}>{copy.switch}</Text>
          </Pressable>
          <Text style={[styles.note, { color: colors.mutedForeground }]}>{copy.note}</Text>
        </View>
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}

const styles = StyleSheet.create({
  art: { position: 'absolute', top: 0, left: 0, right: 0 },
  scroll: { flexGrow: 1, paddingHorizontal: 20 },
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  top: { minHeight: 56, alignItems: 'center', justifyContent: 'space-between' },
  wrap: { width: '100%', maxWidth: 440, alignSelf: 'center' },
  faces: { marginBottom: 14 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: W.bold, letterSpacing: -0.6 },
  sub: { fontSize: 15, lineHeight: 22, marginTop: 8, marginBottom: 22 },
  panel: { borderWidth: 1, borderRadius: 24, padding: 16 },
  tabs: { borderRadius: 22, padding: 4, marginBottom: 4 },
  tab: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  label: { fontSize: 13, fontWeight: W.semibold, marginBottom: 7, marginTop: 14 },
  labelRow: { justifyContent: 'space-between', alignItems: 'baseline', marginTop: 14 },
  input: { height: 50, borderWidth: 1, borderRadius: 14, paddingHorizontal: 15, fontSize: 16 },
  errorRow: { gap: 6, alignItems: 'flex-start', marginTop: 12 },
  error: { flex: 1, fontSize: 13, lineHeight: 19 },
  primary: { minHeight: 52, borderRadius: 26, marginTop: 20, alignItems: 'center', justifyContent: 'center', gap: 8 },
  switch: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 12, textAlign: 'center', marginTop: 4 },
});
