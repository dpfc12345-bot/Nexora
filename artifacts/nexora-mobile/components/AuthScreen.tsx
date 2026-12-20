import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/contexts/AuthContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { getApiUrl } from '@/lib/query-client';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Avatar, Brand, LocaleToggle, W, portraitSource } from '@/components/NexoraUI';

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
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 8) : insets.bottom;
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [formError, setFormError] = useState('');
  const [focus, setFocus] = useState<'email' | 'password' | 'confirm' | null>(null);
  const { height } = useWindowDimensions();
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  const copy = pick(locale, { ar: {
    title: 'شخص تعرفه بانتظارك', sub: 'رفقاء خياليون بالذكاء الاصطناعي. اقرأ عنهم ثم تابع المحادثة.',
    login: 'تسجيل الدخول', register: 'إنشاء حساب', email: 'البريد الإلكتروني', password: 'كلمة المرور',
    submit: mode === 'login' ? 'تسجيل الدخول' : 'إنشاء الحساب', hint: '12 حرفًا على الأقل',
    switch: mode === 'login' ? 'جديد هنا؟ إنشاء حساب' : 'لديك حساب؟ تسجيل الدخول',
    note: 'كل الشخصيات خيالية ومُنشأة بالذكاء الاصطناعي',
    min: 'يجب أن تتكوّن كلمة المرور من 12 حرفًا على الأقل.', bad: 'يرجى إدخال بريد إلكتروني صالح.', fail: 'تعذّر إكمال الطلب. حاول مرة أخرى.', close: 'إغلاق',
    confirm: 'تأكيد كلمة المرور', mismatch: 'كلمتا المرور غير متطابقتين.', or: 'أو', google: 'المتابعة باستخدام Google', googleSoon: 'تسجيل الدخول عبر Google قريبًا', googleFail: 'تعذّر تسجيل الدخول عبر Google. حاول مرة أخرى.',
  }, ko: {
    title: '어디선가 본 듯한 누군가가 기다리고 있어요', sub: 'AI 가상 친구들이에요. 어떤 사람인지 읽어 보고 대화를 이어 가세요.',
    login: '로그인', register: '계정 만들기', email: '이메일', password: '비밀번호',
    submit: mode === 'login' ? '로그인' : '계정 만들기', hint: '12자 이상',
    switch: mode === 'login' ? 'JUSTU가 처음인가요? 계정 만들기' : '이미 계정이 있나요? 로그인',
    note: '모든 캐릭터는 AI가 만든 가상 인물이에요',
    min: '비밀번호는 12자 이상이어야 해요.', bad: '올바른 이메일 주소를 입력해 주세요.', fail: '요청을 완료하지 못했어요. 다시 시도해 주세요.', close: '닫기',
    confirm: '비밀번호 확인', mismatch: '비밀번호가 서로 달라요.', or: '또는', google: 'Google로 계속하기', googleSoon: 'Google 로그인 연결 준비 중', googleFail: 'Google 로그인에 실패했어요. 다시 시도해 주세요.',
  }, ja: {
    title: 'どこかで見たような誰かが、あなたを待っています', sub: 'AIの架空キャラクターたち。プロフィールを読んで、会話の続きを始めましょう。',
    login: 'ログイン', register: 'アカウント作成', email: 'メールアドレス', password: 'パスワード',
    submit: mode === 'login' ? 'ログイン' : 'アカウント作成', hint: '12文字以上',
    switch: mode === 'login' ? 'JUSTUは初めてですか？アカウント作成' : 'アカウントをお持ちですか？ログイン',
    note: 'すべてのキャラクターはAIが作った架空の人物です',
    min: 'パスワードは12文字以上にしてください。', bad: '正しいメールアドレスを入力してください。', fail: 'リクエストを完了できませんでした。もう一度お試しください。', close: '閉じる',
    confirm: 'パスワード（確認）', mismatch: 'パスワードが一致しません。', or: 'または', google: 'Googleで続ける', googleSoon: 'Googleログインは準備中です', googleFail: 'Googleログインに失敗しました。もう一度お試しください。',
  }, zh: {
    title: '似曾相识的那个人，正在等你', sub: 'AI 虚构伙伴。先了解 TA 是谁，再继续你们的对话。',
    login: '登录', register: '创建账号', email: '邮箱', password: '密码',
    submit: mode === 'login' ? '登录' : '创建账号', hint: '至少 12 个字符',
    switch: mode === 'login' ? '第一次来 JUSTU？创建账号' : '已有账号？登录',
    note: '所有角色均为 AI 生成的虚构人物',
    min: '密码至少需要 12 个字符。', bad: '请输入有效的邮箱地址。', fail: '请求未能完成，请重试。', close: '关闭',
    confirm: '确认密码', mismatch: '两次输入的密码不一致。', or: '或', google: '使用 Google 继续', googleSoon: 'Google 登录即将开放', googleFail: 'Google 登录失败，请重试。',
  }, en: {
    title: 'Someone you’d recognize is waiting', sub: 'Fictional AI companions. Read who they are, then pick up the conversation.',
    login: 'Sign in', register: 'Create account', email: 'Email', password: 'Password',
    submit: mode === 'login' ? 'Sign in' : 'Create account', hint: 'At least 12 characters',
    switch: mode === 'login' ? 'New to JUSTU? Create an account' : 'Already have an account? Sign in',
    note: 'Every character is fictional and AI-generated',
    min: 'Password must be at least 12 characters.', bad: 'Enter a valid email address.', fail: 'We couldn’t complete that request. Please try again.', close: 'Close',
    confirm: 'Confirm password', mismatch: 'Passwords don’t match.', or: 'or', google: 'Continue with Google', googleSoon: 'Google sign-in coming soon', googleFail: 'Google sign-in didn’t work. Please try again.',
  } });

  function switchMode(next: 'login' | 'register') { setMode(next); setFormError(''); setConfirm(''); clearError(); }

  // 구글 로그인 (웹): 서버가 구글 화면으로 보냈다가 이 화면으로 돌려보낸다. 설정 전에는 '준비 중'.
  const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';
  const googleStatus = useQuery<{ enabled: boolean }>({ queryKey: ['/v1/auth/google/status'], enabled: isWeb, staleTime: 60_000, retry: false });
  const googleReady = isWeb && googleStatus.data?.enabled === true;
  useEffect(() => {
    if (!isWeb) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('authError') !== 'google') return;
    setFormError(copy.googleFail);
    params.delete('authError');
    const q = params.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${q ? `?${q}` : ''}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWeb]);
  function continueWithGoogle() {
    if (!googleReady) return;
    const returnTo = `${window.location.pathname}${window.location.search}`;
    window.location.assign(`${getApiUrl().toString()}v1/auth/google/start?returnTo=${encodeURIComponent(returnTo)}`);
  }

  async function submit() {
    setFormError('');
    clearError();
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setFormError(copy.bad); return; }
    if (password.length < 12) { setFormError(copy.min); return; }
    if (mode === 'register' && password !== confirm) { setFormError(copy.mismatch); return; }
    try {
      await authenticate(mode, { email: email.trim(), password });
      setPassword('');
      setConfirm('');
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
        <Image source={portraitSource('yuna', 'avatar')} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ left: '50%', top: '20%' }} transition={300} />
        <LinearGradient colors={[colors.imageBadge, colors.scrimClear, colors.scrimMid, colors.background]} locations={[0, 0.3, 0.68, 1]} style={StyleSheet.absoluteFill} />
      </View>
      <KeyboardAwareScrollViewCompat contentContainerStyle={[styles.scroll, { paddingTop: topInset, paddingBottom: bottomInset + 24 }]} bottomOffset={24} keyboardShouldPersistTaps="handled">
        <View style={[styles.top, row]}>
          <Brand />
          <View style={[row, { alignItems: 'center', gap: 6 }]}>
            <LocaleToggle />
            {onClose ? (
              <Pressable testID="auth-close" accessibilityRole="button" accessibilityLabel={copy.close} onPress={() => { clearError(); onClose(); }} hitSlop={8} style={styles.close}>
                <Ionicons name="close" size={24} color={colors.onImage} />
              </Pressable>
            ) : null}
          </View>
        </View>
        <View style={[styles.wrap, { paddingTop: Math.max(height * 0.2, 90) }]}>
          <View style={[styles.faces, row]}>
            {(['lucien', 'seren', 'mira'] as const).map((p, i) => (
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
            <TextInput testID="auth-password" accessibilityLabel={copy.password} autoCapitalize="none" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} secureTextEntry value={password} onChangeText={setPassword} onFocus={() => setFocus('password')} onBlur={() => setFocus(null)} textContentType={mode === 'login' ? 'password' : 'newPassword'} selectionColor={colors.primary} style={[inputStyle, focus === 'password' && { borderColor: colors.primaryLine }]} textAlign="left" returnKeyType={mode === 'register' ? 'next' : 'go'} onSubmitEditing={() => { if (mode === 'login') void submit(); }} />
            {mode === 'register' ? (
              <>
                <Text style={[styles.label, { color: colors.secondaryForeground, textAlign: ta }]}>{copy.confirm}</Text>
                <TextInput testID="auth-password-confirm" accessibilityLabel={copy.confirm} autoCapitalize="none" autoComplete="new-password" secureTextEntry value={confirm} onChangeText={setConfirm} onFocus={() => setFocus('confirm')} onBlur={() => setFocus(null)} textContentType="newPassword" selectionColor={colors.primary} style={[inputStyle, focus === 'confirm' && { borderColor: colors.primaryLine }, confirm.length > 0 && confirm !== password && { borderColor: colors.destructive }]} textAlign="left" returnKeyType="go" onSubmitEditing={() => void submit()} />
              </>
            ) : null}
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

            <View style={[styles.orRow, row]}>
              <View style={[styles.orLine, { backgroundColor: colors.glassLine }]} />
              <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{copy.or}</Text>
              <View style={[styles.orLine, { backgroundColor: colors.glassLine }]} />
            </View>
            <Pressable testID="auth-google" accessibilityRole="button" accessibilityLabel={googleReady ? copy.google : copy.googleSoon} accessibilityState={{ disabled: !googleReady }} onPress={continueWithGoogle} disabled={!googleReady} style={({ pressed }) => [styles.google, row, { opacity: googleReady ? 1 : 0.55, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
              <Ionicons name="logo-google" size={18} color="#1f1f1f" />
              <Text style={{ color: '#1f1f1f', fontWeight: W.semibold, fontSize: 15 }}>{googleReady ? copy.google : copy.googleSoon}</Text>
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
  orRow: { alignItems: 'center', gap: 10, marginTop: 16 },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth },
  google: { minHeight: 50, borderRadius: 25, marginTop: 14, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#ffffff' },
  switch: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 12, textAlign: 'center', marginTop: 4 },
});
