import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { creditBalanceSchema, mediaGenerateResponseSchema, type MediaKind } from '@nexora/shared';
import { useAuth } from '@/contexts/AuthContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { ApiError, apiRequest } from '@/lib/query-client';
import { Chip, W } from '@/components/NexoraUI';

export { mediaUri } from '@/lib/media';
import { mediaUri } from '@/lib/media';

const creditsKey = ['v1/me/credits'] as const;
const newRequestId = () => `media_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;

type Props = {
  gender: 'FEMALE' | 'MALE';
  prompt: string;
  onPromptChange: (v: string) => void;
  imageUrl?: string;
  onImage: (url: string | undefined) => void;
  /** 이야기 표지처럼 이미지만 만들 때 (영상 선택을 숨긴다) */
  imageOnly?: boolean;
  placeholder?: string;
  testPrefix?: string;
};

/**
 * 스튜디오 → 외모. 프롬프트로 외모를 설명하고, 외부 이미지·영상 생성 API(서버 어댑터)로 만든다.
 * 만들 때마다 크레딧이 차감되고, 실패하면 서버가 돌려준다. 업체가 연결되지 않은 동안(provider 'none')은
 * 설명만 저장되고 만들기 버튼은 '연결 준비 중'으로 잠긴다.
 */
export function AiLookMaker({ gender, prompt, onPromptChange, imageUrl, onImage, imageOnly, placeholder, testPrefix = 'ai-look' }: Props) {
  const { user } = useAuth();
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const qc = useQueryClient();
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  const [kind, setKind] = useState<MediaKind>('image');
  const [style, setStyle] = useState<'ILLUSTRATED' | 'REALISTIC'>('ILLUSTRATED');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ kind: MediaKind; url: string } | null>(null);

  const credits = useQuery({
    queryKey: creditsKey, enabled: !!user, retry: false,
    queryFn: async ({ signal }) => creditBalanceSchema.parse(await apiRequest('v1/me/credits', { signal })),
  });

  const c = pick(locale, {
    ko: { ph: '어떤 외모인지 자세히 적어 주세요\n예: 은발 단발, 보랏빛 눈, 차가운 눈매, 검은 롱코트, 비 오는 밤 네온 거리', image: '이미지', video: '영상', illustrated: '일러스트', realistic: '실사', balance: '보유 크레딧', credits: '크레딧', make: (n: number) => `AI로 만들기 · ${n} 크레딧`, notReady: 'AI 생성 연결 준비 중', notReadyNote: 'AI 이미지·영상 생성은 곧 열려요. 지금 적은 외모 설명은 캐릭터와 함께 저장되고, 연결되면 이 설명으로 바로 만들 수 있어요.', loginMake: '로그인하고 만들기', loginNote: 'AI 생성은 로그인 후 크레딧으로 이용해요. 외모 설명은 지금 저장할 수 있어요.', short: '크레딧이 부족해요.', grant: '테스트 크레딧 100 받기', mock: '개발용 테스트 모드: 실제 그림 대신 테스트 이미지가 만들어져요.', use: '이 이미지로 정하기', current: '현재 외모', remove: '이미지 지우기', videoDone: '영상이 만들어졌어요. (영상 미리보기는 업체 연결 후 지원)', fail: '만들지 못했어요. 크레딧은 차감되지 않았어요.', need: '외모 설명을 3자 이상 적어 주세요.' },
    ja: { ph: '外見をくわしく書いてください\n例：銀髪ボブ、紫の瞳、クールな目元、黒いロングコート、雨の夜のネオン街', image: '画像', video: '動画', illustrated: 'イラスト', realistic: 'リアル', balance: '保有クレジット', credits: 'クレジット', make: (n: number) => `AIで作成 · ${n} クレジット`, notReady: 'AI生成は準備中です', notReadyNote: 'AIによる画像・動画生成はまもなく開始します。いま書いた外見の説明はキャラクターと一緒に保存され、連携後すぐにこの説明で作成できます。', loginMake: 'ログインして作成', loginNote: 'AI生成はログイン後、クレジットで利用できます。外見の説明は今すぐ保存できます。', short: 'クレジットが足りません。', grant: 'テスト用クレジットを100受け取る', mock: '開発用テストモード：実際の画像の代わりにテスト画像が作成されます。', use: 'この画像に決める', current: '現在の外見', remove: '画像を削除', videoDone: '動画を作成しました。（プレビューは連携後に対応予定）', fail: '作成できませんでした。クレジットは消費されていません。', need: '外見の説明を3文字以上入力してください。' },
    zh: { ph: '请详细描述外貌\n例如：银色短发、紫色眼睛、清冷眼神、黑色长风衣、雨夜霓虹街头', image: '图片', video: '视频', illustrated: '插画', realistic: '写实', balance: '我的积分', credits: '积分', make: (n: number) => `AI 生成 · ${n} 积分`, notReady: 'AI 生成功能准备中', notReadyNote: 'AI 图片和视频生成即将开放。你现在写的外貌描述会和角色一起保存，接入后即可直接用它生成。', loginMake: '登录后生成', loginNote: 'AI 生成需登录后使用积分。外貌描述现在就可以保存。', short: '积分不足。', grant: '领取 100 测试积分', mock: '开发测试模式：将生成测试图片，而非真实画作。', use: '就用这张', current: '当前外貌', remove: '删除图片', videoDone: '视频已生成。（视频预览将在服务商接入后支持）', fail: '生成失败，未扣除积分。', need: '外貌描述请至少写 3 个字。' },
    ar: { ph: 'صف المظهر بالتفصيل', image: 'صورة', video: 'فيديو', illustrated: 'مرسوم', realistic: 'واقعي', balance: 'الرصيد', credits: 'رصيد', make: (n: number) => `إنشاء بالذكاء الاصطناعي · ${n} رصيد`, notReady: 'جارٍ تجهيز الإنشاء بالذكاء الاصطناعي', notReadyNote: 'إنشاء الصور والفيديو سيتوفر قريبًا. يُحفظ وصف المظهر مع الشخصية لتستخدمه لاحقًا.', loginMake: 'سجّل الدخول للإنشاء', loginNote: 'الإنشاء متاح بعد تسجيل الدخول وبالرصيد. يمكنك حفظ الوصف الآن.', short: 'الرصيد غير كافٍ.', grant: 'احصل على 100 رصيد للاختبار', mock: 'وضع اختبار: تظهر صورة اختبار.', use: 'استخدم هذه الصورة', current: 'المظهر الحالي', remove: 'إزالة الصورة', videoDone: 'تم إنشاء الفيديو.', fail: 'تعذّر الإنشاء ولم يُخصم الرصيد.', need: 'اكتب وصفًا من 3 أحرف على الأقل.' },
    en: { ph: 'Describe the look in detail\ne.g. silver bob, violet eyes, cool gaze, long black coat, rainy neon street at night', image: 'Image', video: 'Video', illustrated: 'Illustrated', realistic: 'Realistic', balance: 'Credits', credits: 'credits', make: (n: number) => `Create with AI · ${n} credits`, notReady: 'AI generation coming soon', notReadyNote: 'AI image and video generation opens soon. Your description is saved with the character so you can create it once it is connected.', loginMake: 'Sign in to create', loginNote: 'AI generation uses credits after signing in. You can save the description now.', short: 'Not enough credits.', grant: 'Get 100 test credits', mock: 'Developer test mode: a test image is produced instead of real art.', use: 'Use this image', current: 'Current look', remove: 'Remove image', videoDone: 'Video created. (Preview arrives once a vendor is connected.)', fail: 'Could not create it. No credits were charged.', need: 'Describe the look in at least 3 characters.' },
  });

  const provider = credits.data?.provider;
  // 서버가 생성 업체를 알려 주지 않으면(미연결·오류) 만들기를 잠근다
  const connected = !!provider && provider !== 'none';
  const cost = credits.data?.costs[kind] ?? 0;
  const balance = credits.data?.balance ?? 0;
  const short = connected && balance < cost;
  const locked = !user || !connected || busy || short;

  const generate = async () => {
    if (prompt.trim().length < 3) { setError(c.need); return; }
    setBusy(true); setError(null);
    try {
      const res = mediaGenerateResponseSchema.parse(await apiRequest('v1/media/generate', {
        method: 'POST', body: JSON.stringify({ kind, prompt, style, gender, requestId: newRequestId() }),
      }));
      qc.setQueryData(creditsKey, (prev: unknown) => (prev ? { ...(prev as object), balance: res.balance } : prev));
      if (res.generation.url) setResult({ kind: res.generation.kind, url: res.generation.url });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      setError(code === 'INSUFFICIENT_CREDITS' ? c.short : code === 'MEDIA_PROVIDER_NOT_CONNECTED' ? c.notReadyNote : c.fail);
      void credits.refetch();
    } finally { setBusy(false); }
  };

  const grant = async () => {
    try {
      const res = creditBalanceSchema.parse(await apiRequest('v1/me/credits/dev-grant', { method: 'POST', body: JSON.stringify({}) }));
      qc.setQueryData(creditsKey, res);
    } catch { setError(c.fail); }
  };

  const buttonLabel = !user ? c.loginMake : !connected ? c.notReady : c.make(cost);
  const onButton = () => (!user ? router.push('/auth?mode=login') : void generate());

  return (
    <View style={[styles.box, { backgroundColor: colors.glass, borderColor: colors.glassLine }]}>
      {imageUrl && (
        <View style={[row, { alignItems: 'center', gap: 12, marginBottom: 12 }]}>
          <Image testID={`${testPrefix}-current`} source={{ uri: mediaUri(imageUrl) }} style={styles.thumb} contentFit="cover" />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={{ color: colors.foreground, fontWeight: W.semibold, textAlign: ta }}>{c.current}</Text>
            <Pressable testID={`${testPrefix}-remove`} accessibilityRole="button" onPress={() => onImage(undefined)} hitSlop={6}>
              <Text style={{ color: colors.mutedForeground, fontSize: 12.5, textAlign: ta }}>{c.remove}</Text>
            </Pressable>
          </View>
        </View>
      )}

      <TextInput testID={`${testPrefix}-prompt`} value={prompt} onChangeText={onPromptChange} placeholder={placeholder ?? c.ph} placeholderTextColor={colors.mutedForeground}
        multiline maxLength={500} selectionColor={colors.primary}
        style={[styles.input, { color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.background, textAlign: ta }]} />
      <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 4, textAlign: isRTL ? 'left' : 'right' }}>{prompt.length}/500</Text>

      <View style={[row, { flexWrap: 'wrap', gap: 8, marginTop: 6 }]}>
        <Chip testID={`${testPrefix}-style-illustrated`} label={c.illustrated} selected={style === 'ILLUSTRATED'} onPress={() => setStyle('ILLUSTRATED')} />
        <Chip testID={`${testPrefix}-style-realistic`} label={c.realistic} selected={style === 'REALISTIC'} onPress={() => setStyle('REALISTIC')} />
        {imageOnly ? null : <><View style={{ width: 1, backgroundColor: colors.glassLine, marginHorizontal: 2 }} />
        <Chip testID={`${testPrefix}-kind-image`} label={credits.data ? `${c.image} · ${credits.data.costs.image}` : c.image} selected={kind === 'image'} onPress={() => setKind('image')} />
        <Chip testID={`${testPrefix}-kind-video`} label={credits.data ? `${c.video} · ${credits.data.costs.video}` : c.video} selected={kind === 'video'} onPress={() => setKind('video')} /></>}
      </View>

      {user && credits.data && (
        <View style={[row, { alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }]}>
          <Text style={{ color: colors.mutedForeground, fontSize: 12.5 }}>{c.balance}</Text>
          <View style={[row, { alignItems: 'center', gap: 5 }]}>
            <Ionicons name="diamond-outline" size={14} color={colors.primary} />
            <Text testID={`${testPrefix}-balance`} style={{ color: colors.foreground, fontSize: 15, fontWeight: W.bold }}>{balance}</Text>
          </View>
        </View>
      )}

      <Pressable testID={`${testPrefix}-generate`} accessibilityRole="button" accessibilityState={{ disabled: user ? locked : false }}
        disabled={user ? locked : false} onPress={onButton}
        style={({ pressed }) => [styles.btn, { backgroundColor: colors.primary, marginTop: 12, opacity: user && locked ? 0.4 : pressed ? 0.85 : 1 }]}>
        {busy ? <ActivityIndicator color={colors.primaryForeground} /> : (
          <View style={[row, { alignItems: 'center', gap: 6 }]}>
            <Ionicons name={user && !connected ? 'time-outline' : 'sparkles'} size={16} color={colors.primaryForeground} />
            <Text style={{ color: colors.primaryForeground, fontWeight: W.bold }}>{buttonLabel}</Text>
          </View>
        )}
      </Pressable>
      <Text testID={`${testPrefix}-note`} style={{ color: colors.mutedForeground, fontSize: 11.5, lineHeight: 16, marginTop: 8, textAlign: ta }}>
        {!user ? c.loginNote : !connected ? c.notReadyNote : provider === 'mock' ? c.mock : ''}
      </Text>
      {error && <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 12.5, marginTop: 6, textAlign: ta }}>{error}</Text>}
      {short && provider === 'mock' && (
        <Pressable testID={`${testPrefix}-dev-grant`} accessibilityRole="button" onPress={() => void grant()} style={{ alignSelf: 'center', paddingTop: 8 }}>
          <Text style={{ color: colors.primary, fontSize: 12.5, fontWeight: W.semibold }}>{c.grant}</Text>
        </Pressable>
      )}

      {result && (
        result.kind === 'image' ? (
          <View style={{ alignItems: 'center', marginTop: 14 }}>
            <Image testID={`${testPrefix}-result`} source={{ uri: mediaUri(result.url) }} style={styles.preview} contentFit="cover" />
            <Pressable testID={`${testPrefix}-use`} accessibilityRole="button" onPress={() => { onImage(result.url); setResult(null); }}
              style={[styles.btn, { borderWidth: 1, borderColor: colors.primaryLine, marginTop: 10, alignSelf: 'stretch' }]}>
              <Text style={{ color: colors.accent, fontWeight: W.bold }}>{c.use}</Text>
            </Pressable>
          </View>
        ) : <Text style={{ color: colors.secondaryForeground, fontSize: 12.5, marginTop: 12, textAlign: ta }}>{c.videoDone}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 10 },
  input: { borderWidth: 1, borderRadius: 12, minHeight: 110, padding: 12, fontSize: 14, lineHeight: 20, textAlignVertical: 'top' },
  btn: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  thumb: { width: 72, height: 96, borderRadius: 12 },
  preview: { width: 180, height: 240, borderRadius: 16 },
});
