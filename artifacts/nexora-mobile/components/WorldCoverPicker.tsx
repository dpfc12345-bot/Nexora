import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { creditBalanceSchema, type UserWorldCoverResponse } from '@nexora/shared';
import { W } from '@/components/NexoraUI';
import { UserWorldCover } from '@/components/UserWorldArt';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { ApiError, apiRequest } from '@/lib/query-client';
import { pickStudioPhoto } from '@/lib/studio-photo';

const creditsKey = ['v1/me/credits'] as const;
const COPY = {
  ko: { sub: '마켓 카드와 세계관 페이지 맨 위에 보여요. 사진을 올리거나 AI로 그려 보세요.', upload: '사진 올리기', draw: (n: number) => `AI로 그리기 · ${n} 크레딧`, illustrated: '일러스트', realistic: '실사', remove: '그림 빼기', checking: '사진을 확인하는 중…', drawing: 'AI가 그리는 중… (30초쯤)', needInfo: '이름·장르·장소를 먼저 쓰면 그 내용으로 그려요.', tooBig: '사진이 너무 커요. 더 작은 사진을 골라 주세요.', minor: '미성년자로 보이는 그림은 쓸 수 없어요.', real: '실제 사람 사진이나 실존 인물로 보이는 그림은 쓸 수 없어요.', fail: '처리하지 못했어요. 잠시 후 다시 해 주세요.', short: '크레딧이 부족해요.', off: 'AI 그림은 아직 연결되지 않았어요. 사진을 올려 주세요.', done: '대표 그림을 넣었어요. 저장해야 반영돼요.', mock: '개발용 테스트 모드: 실제 그림 대신 테스트 그림이 들어가요.' },
  en: { sub: 'Shown on the market card and at the top of the world page. Upload a picture or draw one with AI.', upload: 'Upload a picture', draw: (n: number) => `Draw with AI · ${n} credits`, illustrated: 'Illustrated', realistic: 'Realistic', remove: 'Remove', checking: 'Checking the picture…', drawing: 'The AI is drawing… (about 30s)', needInfo: 'Write the name, genre and place first — the AI draws from them.', tooBig: 'The picture is too large. Pick a smaller one.', minor: 'Pictures that suggest a minor cannot be used.', real: 'Photos of real people or real-person lookalikes cannot be used.', fail: 'Something went wrong. Please try again.', short: 'Not enough credits.', off: 'AI pictures are not connected yet. Please upload a picture.', done: 'Cover added. Save to keep it.', mock: 'Developer test mode: a test picture is used instead of real art.' },
  ja: { sub: 'マーケットのカードと世界観ページの一番上に表示されます。写真をアップするかAIで描いてください。', upload: '写真をアップ', draw: (n: number) => `AIで描く · ${n} クレジット`, illustrated: 'イラスト', realistic: 'リアル', remove: '外す', checking: '写真を確認中…', drawing: 'AIが描いています…（30秒ほど）', needInfo: '名前・ジャンル・場所を先に書くと、その内容で描きます。', tooBig: '写真が大きすぎます。小さい写真を選んでください。', minor: '未成年に見える画像は使えません。', real: '実在の人物の写真やそっくりな画像は使えません。', fail: '処理できませんでした。しばらくしてからお試しください。', short: 'クレジットが足りません。', off: 'AI画像はまだ連携されていません。写真をアップしてください。', done: 'カバー画像を入れました。保存すると反映されます。', mock: '開発用テストモード：実際の画像の代わりにテスト画像が入ります。' },
  zh: { sub: '会显示在市场卡片和世界观页面顶部。上传图片或用 AI 绘制。', upload: '上传图片', draw: (n: number) => `AI 绘制 · ${n} 积分`, illustrated: '插画', realistic: '写实', remove: '移除', checking: '正在检查图片…', drawing: 'AI 正在绘制…（约 30 秒）', needInfo: '先写好名称、类型和地点，AI 会据此绘制。', tooBig: '图片太大，请选择更小的图片。', minor: '不能使用疑似未成年人的图片。', real: '不能使用真实人物照片或酷似真人的图片。', fail: '处理失败，请稍后再试。', short: '积分不足。', off: 'AI 绘图尚未接入，请上传图片。', done: '已添加封面。保存后生效。', mock: '开发测试模式：将使用测试图片而非真实画作。' },
  ar: { sub: 'تظهر في بطاقة السوق وأعلى صفحة العالم. ارفع صورة أو ارسمها بالذكاء الاصطناعي.', upload: 'رفع صورة', draw: (n: number) => `ارسم بالذكاء الاصطناعي · ${n} رصيد`, illustrated: 'مرسوم', realistic: 'واقعي', remove: 'إزالة', checking: 'جارٍ فحص الصورة…', drawing: 'الذكاء الاصطناعي يرسم… (نحو 30 ثانية)', needInfo: 'اكتب الاسم والنوع والمكان أولًا ليرسم منها.', tooBig: 'الصورة كبيرة جدًا. اختر صورة أصغر.', minor: 'لا يمكن استخدام صور توحي بقاصر.', real: 'لا يمكن استخدام صور أشخاص حقيقيين أو ما يشبههم.', fail: 'حدث خطأ. حاول مرة أخرى.', short: 'الرصيد غير كافٍ.', off: 'الرسم بالذكاء الاصطناعي غير متصل بعد. ارفع صورة.', done: 'أُضيف الغلاف. احفظ لتثبيته.', mock: 'وضع اختبار: تُستخدم صورة اختبار.' },
};

/**
 * 세계관 대표 그림: 사진 올리기(사내 AI 검사 후 저장) 또는 AI 로 그리기(이미지 업체, 크레딧).
 * describe() = 지금까지 쓴 세계관 내용으로 그릴 장면 설명 (짧으면 그리기를 막는다).
 */
export function WorldCoverPicker({ id, url, onChange, describe }: { id: string; url?: string | undefined; onChange: (url: string | undefined) => void; describe: () => string }) {
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const qc = useQueryClient();
  const c = pick(locale, COPY);
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  const [busy, setBusy] = useState<'upload' | 'draw' | null>(null);
  const [style, setStyle] = useState<'ILLUSTRATED' | 'REALISTIC'>('ILLUSTRATED');
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const credits = useQuery({
    queryKey: creditsKey, retry: false,
    queryFn: async ({ signal }) => creditBalanceSchema.parse(await apiRequest('v1/me/credits', { signal })),
  });
  const provider = credits.data?.provider;
  const connected = !!provider && provider !== 'none';
  const cost = credits.data?.costs.image ?? 0;
  const blockedText = (b: string) => (b === 'minor' ? c.minor : b === 'real_person' ? c.real : c.fail);

  const upload = async () => {
    const data = await pickStudioPhoto();
    if (!data) return;
    if (data === 'tooBig') { setNote({ text: c.tooBig, bad: true }); return; }
    setBusy('upload'); setNote({ text: c.checking });
    try {
      const res = await apiRequest<UserWorldCoverResponse>('/v1/worlds/cover/upload', { method: 'POST', body: JSON.stringify({ image: data, locale }) });
      if ('blocked' in res) { setNote({ text: blockedText(res.blocked), bad: true }); return; }
      onChange(res.coverUrl); setNote({ text: c.done });
    } catch { setNote({ text: c.fail, bad: true }); } finally { setBusy(null); }
  };
  const draw = async () => {
    const description = describe().trim();
    if ([...description].length < 12) { setNote({ text: c.needInfo, bad: true }); return; }
    setBusy('draw'); setNote({ text: c.drawing });
    try {
      const requestId = `wcv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      const res = await apiRequest<UserWorldCoverResponse>('/v1/worlds/cover/generate', { method: 'POST', body: JSON.stringify({ description: description.slice(0, 600), style, requestId }) });
      if ('blocked' in res) { setNote({ text: blockedText(res.blocked), bad: true }); return; }
      onChange(res.coverUrl); setNote({ text: c.done });
      void qc.invalidateQueries({ queryKey: creditsKey });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      setNote({ text: code === 'INSUFFICIENT_CREDITS' ? c.short : code === 'MEDIA_PROVIDER_NOT_CONNECTED' ? c.off : c.fail, bad: true });
    } finally { setBusy(null); }
  };

  const btn = (testID: string, icon: keyof typeof Ionicons.glyphMap, label: string, onPress: () => void, primary = false, disabled = false) => (
    <Pressable testID={testID} accessibilityRole="button" disabled={!!busy || disabled} onPress={onPress}
      style={[styles.btn, row, { borderColor: primary ? colors.primary : colors.glassLine, backgroundColor: primary ? colors.primary : colors.glass, opacity: busy || disabled ? 0.6 : 1 }]}>
      <Ionicons name={icon} size={15} color={primary ? colors.primaryForeground : colors.foreground} />
      <Text style={{ color: primary ? colors.primaryForeground : colors.foreground, fontSize: 13, fontWeight: W.bold }}>{label}</Text>
    </Pressable>
  );

  return (
    <View testID="world-cover">
      <Text style={{ color: colors.mutedForeground, fontSize: 12, marginBottom: 8, textAlign: ta }}>{c.sub}</Text>
      <View style={[styles.preview, { borderColor: colors.glassLine }]}>
        <UserWorldCover id={id} url={url} scrim={0} />
        {busy ? <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: 'rgba(0,0,0,0.45)' }]}><ActivityIndicator color="#fff" /></View> : null}
        {url && !busy ? (
          <Pressable testID="world-cover-remove" accessibilityRole="button" accessibilityLabel={c.remove} onPress={() => { onChange(undefined); setNote(null); }} style={styles.remove}>
            <Ionicons name="close" size={16} color="#fff" />
          </Pressable>
        ) : null}
      </View>
      <View style={[row, { gap: 8, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }]}>
        {btn('world-cover-upload', 'image-outline', c.upload, () => void upload())}
        {connected ? btn('world-cover-draw', 'color-wand-outline', c.draw(cost), () => void draw(), true) : null}
        {connected ? (
          <View style={[styles.seg, row, { borderColor: colors.glassLine }]}>
            {(['ILLUSTRATED', 'REALISTIC'] as const).map((s) => (
              <Pressable key={s} testID={`world-cover-style-${s.toLowerCase()}`} accessibilityRole="radio" accessibilityState={{ selected: style === s }} onPress={() => setStyle(s)}
                style={[styles.segBtn, style === s && { backgroundColor: colors.primarySoft }]}>
                <Text style={{ color: style === s ? colors.primary : colors.secondaryForeground, fontSize: 12, fontWeight: W.semibold }}>{s === 'ILLUSTRATED' ? c.illustrated : c.realistic}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      {provider === 'mock' ? <Text style={{ color: colors.mutedForeground, fontSize: 11.5, marginTop: 6, textAlign: ta }}>{c.mock}</Text> : null}
      {note ? <Text testID="world-cover-note" accessibilityLiveRegion="polite" style={{ color: note.bad ? colors.destructive : colors.secondaryForeground, fontSize: 12.5, marginTop: 8, textAlign: ta }}>{note.text}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { width: '100%', aspectRatio: 16 / 9, borderRadius: 14, overflow: 'hidden', borderWidth: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  btn: { alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1 },
  seg: { borderWidth: 1, borderRadius: 999, padding: 2, gap: 2 },
  segBtn: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
});
