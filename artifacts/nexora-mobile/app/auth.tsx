import React, { useCallback, useEffect, useRef } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { AuthScreen } from '@/components/AuthScreen';
import { useAuth } from '@/contexts/AuthContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';

const NEXT = ['chat', 'profile', 'account', 'discover', 'people'] as const;
type Next = (typeof NEXT)[number];
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export default function AuthRoute() {
  const params = useLocalSearchParams<{ mode?: string; next?: string; characterId?: string }>();
  const router = useRouter();
  const colors = useColors();
  const { locale } = useLocale();
  const { status } = useAuth();
  const ar = locale === 'ar';
  const mode = params.mode === 'register' ? 'register' : 'login';
  const next: Next = (NEXT as readonly string[]).includes(String(params.next)) ? (params.next as Next) : 'discover';
  const characterId = typeof params.characterId === 'string' && ID.test(params.characterId) ? params.characterId : null;
  const done = useRef(false);

  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    if (router.canGoBack()) { router.back(); return; }
    let dest: Href = '/';
    if (next === 'chat' && characterId) dest = `/chat/${characterId}`;
    else if (next === 'profile' && characterId) dest = `/profile/${characterId}`;
    else if (next === 'account') dest = '/account';
    else if (next === 'people') dest = characterId ? `/people?characterId=${characterId}` : '/people';
    router.replace(dest);
  }, [router, next, characterId]);

  useEffect(() => { if (status === 'signed-in') finish(); }, [status, finish]);

  if (status === 'signed-in') return <View style={{ flex: 1, backgroundColor: colors.background }} />;

  const context = next === 'chat'
    ? (ar ? 'أنشئ حسابًا لمتابعة هذه المحادثة. ستبقى رسائلك الحالية مفتوحة في هذه الجلسة من التطبيق.' : 'Create an account to keep talking. Your current messages stay open in this app session.')
    : next === 'profile'
      ? (ar ? 'سجّل الدخول لاستخدام الإعجاب والتخطي وحفظ اختياراتك في حسابك.' : 'Sign in to use Like, Pass and Super and save those choices to your account.')
      : undefined;

  return <AuthScreen initialMode={mode} context={context} onSuccess={finish} onClose={finish} />;
}
