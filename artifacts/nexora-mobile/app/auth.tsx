import React, { useCallback, useEffect, useRef } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { AuthScreen } from '@/components/AuthScreen';
import { useAuth } from '@/contexts/AuthContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';

const NEXT = ['chat', 'profile', 'account', 'discover', 'people', 'studio'] as const;
type Next = (typeof NEXT)[number];
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export default function AuthRoute() {
  const params = useLocalSearchParams<{ mode?: string; next?: string; characterId?: string }>();
  const router = useRouter();
  const colors = useColors();
  const { locale } = useLocale();
  const { status } = useAuth();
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
    else if (next === 'studio') dest = '/studio';
    else if (next === 'people') dest = characterId ? `/people?characterId=${characterId}` : '/people';
    router.replace(dest);
  }, [router, next, characterId]);

  useEffect(() => { if (status === 'signed-in') finish(); }, [status, finish]);

  if (status === 'signed-in') return <View style={{ flex: 1, backgroundColor: colors.background }} />;

  const context = next === 'chat'
    ? pick(locale, { ar: 'أنشئ حسابًا لمتابعة هذه المحادثة. ستبقى رسائلك الحالية مفتوحة في هذه الجلسة من التطبيق.', ko: '대화를 계속하려면 계정을 만들어 주세요. 지금까지 나눈 메시지는 이번 앱 세션 동안 그대로 남아 있어요.', ja: '会話を続けるにはアカウントを作成してください。これまでのメッセージは、このアプリのセッション中はそのまま残ります。', zh: '创建账号即可继续聊天。目前的消息在本次应用会话中会一直保留。', en: 'Create an account to keep talking. Your current messages stay open in this app session.' })
    : next === 'profile'
      ? pick(locale, { ar: 'سجّل الدخول لاستخدام الإعجاب والتخطي وحفظ اختياراتك في حسابك.', ko: '로그인하면 좋아요, 넘기기, 슈퍼 좋아요를 쓰고 선택한 내용을 계정에 저장할 수 있어요.', ja: 'ログインすると、いいね・スキップ・スーパーいいねが使えて、選んだ内容をアカウントに保存できます。', zh: '登录后即可使用喜欢、跳过和超级喜欢，并把你的选择保存到账号。', en: 'Sign in to use Like, Pass and Super and save those choices to your account.' })
      : undefined;

  return <AuthScreen initialMode={mode} context={context} onSuccess={finish} onClose={finish} />;
}
