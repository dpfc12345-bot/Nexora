import React from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/contexts/AuthContext';
import { useChat } from '@/contexts/ChatContext';
import { useContent } from '@/contexts/ContentContext';
import { pick, useLocale, type AppLocale } from '@/contexts/LocaleContext';
import { usePreferences } from '@/contexts/PreferencesContext';
import type { Gender } from '@nexora/shared';
import { useColors } from '@/hooks/useColors';
import { Brand, W } from '@/components/NexoraUI';

export default function AccountScreen() {
  const { user, busy, error, signOut, status, retrySession } = useAuth();
  const { guestTrial } = useChat();
  const { locale, setLocale, isRTL } = useLocale();
  const prefs = usePreferences();
  const [genderErr, setGenderErr] = React.useState(false);
  React.useEffect(() => { setGenderErr(false); }, [user?.id]);
  const colors = useColors();
  const router = useRouter();
  const { features, guestTrialUnlimited } = useContent();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  const copy = pick(locale, { ar: {
    title: 'الحساب', signedIn: 'مسجّل الدخول باسم', language: 'اللغة', about: 'عن هذه المعاينة', creator: 'مركز المبدعين', creatorSub: 'شروط مقترحة كمسودة ومثال حسابي', people: 'أشخاص حقيقيون', peopleSub: 'صداقة أو تعارف للبالغين عبر اهتمامات مشتركة · اختياري', signout: 'تسجيل الخروج',
    limits: ['كل الشخصيات خيالية ومُنشأة بالذكاء الاصطناعي.', 'ردود المحادثة تجريبية عامة وليست مبنية على الشخصية.', 'المحادثات تبقى في الذاكرة لهذه الجلسة فقط ولا تُحفظ على الخادم.', 'الإعجاب والتخطي يُحفظان في حسابك.'],
    guest: 'أنت تتصفح كضيف', guestBody: 'يمكنك التصفح والمحادثة التجريبية بدون حساب. أنشئ حسابًا متى أردت للمتابعة بعد انتهاء المعاينة أو لحفظ الإعجاب والتخطي.', signin: 'تسجيل الدخول', register: 'إنشاء حساب', trial: (r: number, l: number) => `ردود المعاينة المتبقية: ${r} من ${l}`, retry: 'إعادة التحقق من الجلسة',
    guestLimits: ['كل الشخصيات خيالية ومُنشأة بالذكاء الاصطناعي.', 'ردود المحادثة تجريبية عامة وليست مبنية على الشخصية.', 'محادثات الضيف في الذاكرة فقط وقد تُمسح عند إعادة التحميل. يحتفظ الخادم مؤقتًا بنص الرد لإعادة المحاولة بأمان.', 'لا توجد خطط مدفوعة أو رسوم في هذه المعاينة.'],
  }, ko: {
    title: '계정', signedIn: '로그인 계정', language: '언어', about: '이 미리보기에 대해', creator: '크리에이터 센터', creatorSub: '제안 약관 초안과 예시 계산기', people: '실제 사람', peopleSub: '공통 관심사로 이어지는 친구 또는 성인 데이팅 · 선택 사항', signout: '로그아웃',
    limits: ['모든 캐릭터는 AI가 만든 가상 인물이에요.', '채팅 답장은 캐릭터와 무관한 일반 미리보기 답장이에요.', '대화는 이번 세션 동안만 메모리에 남고 서버에 저장되지 않아요.', '좋아요와 넘기기는 계정에 저장돼요.'],
    guest: '게스트로 둘러보는 중이에요', guestBody: '계정 없이도 둘러보고 미리보기 채팅을 해 볼 수 있어요. 미리보기 이후에도 대화를 이어 가거나 좋아요와 넘기기를 저장하고 싶다면 언제든 계정을 만드세요.', signin: '로그인', register: '계정 만들기', trial: (r: number, l: number) => `남은 미리보기 답장: ${l}개 중 ${r}개`, retry: '세션 다시 확인',
    guestLimits: ['모든 캐릭터는 AI가 만든 가상 인물이에요.', '채팅 답장은 캐릭터와 무관한 일반 미리보기 답장이에요.', '게스트 채팅은 이 기기(브라우저)에 저장돼요. 다른 기기에서는 보이지 않아요.', '이 미리보기에는 유료 요금제나 결제가 없어요.'],
  }, ja: {
    title: 'アカウント', signedIn: 'ログイン中のアカウント', language: '言語', about: 'このプレビューについて', creator: 'クリエイターセンター', creatorSub: '規約案のドラフトと試算シミュレーター', people: 'リアルな人', peopleSub: '共通の趣味でつながる友達探し・恋人探し · 任意', signout: 'ログアウト',
    limits: ['キャラクターはすべてAIが作った架空の人物です。', 'チャットの返信はキャラクターに基づかない汎用のプレビュー返信です。', '会話はこのセッション中だけメモリに残り、サーバーには保存されません。', 'いいね・スキップはアカウントに保存されます。'],
    guest: 'ゲストとして閲覧中です', guestBody: 'アカウントがなくても閲覧やプレビューチャットを試せます。プレビュー後も会話を続けたいときや、いいね・スキップを保存したいときは、いつでもアカウントを作成できます。', signin: 'ログイン', register: 'アカウント作成', trial: (r: number, l: number) => `プレビュー返信の残り: ${l}回中${r}回`, retry: 'セッションを再確認',
    guestLimits: ['キャラクターはすべてAIが作った架空の人物です。', 'チャットの返信はキャラクターに基づかない汎用のプレビュー返信です。', 'ゲストのチャットはこの端末（ブラウザ）に保存されます。他の端末では表示されません。', 'このプレビューには有料プランや課金はありません。'],
  }, zh: {
    title: '我的', signedIn: '当前登录账号', language: '语言', about: '关于此预览版', creator: '创作者中心', creatorSub: '条款草案与收益示例计算器', people: '真人交友', peopleSub: '通过共同兴趣交朋友或找对象（仅限成年人）· 可选', signout: '退出登录',
    limits: ['所有角色均为 AI 生成的虚构人物。', '聊天回复为通用预览回复，与角色设定无关。', '对话仅在本次会话期间保存在内存中，不会上传到服务器。', '喜欢和跳过会保存到你的账号。'],
    guest: '你正在以游客身份浏览', guestBody: '无需账号也能浏览和体验预览聊天。如果想在预览结束后继续聊天，或保存喜欢和跳过记录，随时可以创建账号。', signin: '登录', register: '创建账号', trial: (r: number, l: number) => `剩余预览回复：${r}/${l} 条`, retry: '重新检查会话',
    guestLimits: ['所有角色均为 AI 生成的虚构人物。', '聊天回复为通用预览回复，与角色设定无关。', '游客聊天记录保存在此设备（浏览器）上，其他设备无法查看。', '此预览版没有付费套餐，也不会收取任何费用。'],
  }, en: {
    title: 'Account', signedIn: 'Signed in as', language: 'Language', about: 'About this preview', creator: 'Creator Center', creatorSub: 'Draft proposed terms and an example calculator', people: 'Real people', peopleSub: 'Friendship or adult dating through shared interests · optional', signout: 'Sign out',
    limits: ['Every character is fictional and AI-generated.', 'Chat replies are generic mock previews, not based on the character.', 'Conversations live in memory for this session only — not saved to a server.', 'Likes and passes are saved to your account.'],
    guest: 'You’re browsing as a guest', guestBody: 'Browse and try preview chats without an account. Create one whenever you like to continue after the preview or to save likes and passes.', signin: 'Sign in', register: 'Create account', trial: (r: number, l: number) => `Preview replies left: ${r} of ${l}`, retry: 'Retry session check',
    guestLimits: ['Every character is fictional and AI-generated.', 'Chat replies are generic mock previews, not based on the character.', 'Guest chats live in memory only and may reset on reload. The server briefly keeps reply text so retries are safe.', 'There are no paid plans or charges in this preview.'],
  } });
  const g = pick(locale, { ar: {
    title: 'جنسك (اختياري)', male: 'ذكر', female: 'أنثى', unset: 'غير محدد',
    note: 'معلومة اختيارية لملفك فقط. لا تغيّر الألوان ولا ترتيب الشخصيات ولا تُستخدم للمطابقة؛ اختر «هي» أو «هو» أعلى صفحة الاكتشاف لتفضيل المحتوى.',
    store: prefs.isGuest ? 'كضيف، يُحفظ اختيارك على هذا الجهاز فقط ولا يُنقل إلى أي حساب.' : 'يُحفظ في حسابك بشكل منفصل عن اختيار الضيف على هذا الجهاز.',
    err: 'تعذّر حفظ التفضيل أو تحميله.', retry: 'إعادة المحاولة', saving: 'جارٍ الحفظ',
  }, ko: {
    title: '내 성별 (선택)', male: '남성', female: '여성', unset: '선택 안 함',
    note: '프로필에만 쓰이는 선택 정보예요. 색상이나 캐릭터 순서는 바뀌지 않고, 매칭에도 절대 쓰이지 않아요. 보고 싶은 콘텐츠는 발견 화면 위쪽의 Her / Him에서 고를 수 있어요.',
    store: prefs.isGuest ? '게스트일 때는 이 기기에만 저장되고 계정으로 옮겨지지 않아요.' : '이 기기의 게스트 설정과는 별도로 계정에 저장돼요.',
    err: '설정을 저장하거나 불러오지 못했어요.', retry: '다시 시도', saving: '저장 중',
  }, ja: {
    title: 'あなたの性別（任意）', male: '男性', female: '女性', unset: '未設定',
    note: 'プロフィール用の任意情報です。色やキャラクターの並び順は変わらず、マッチングにも一切使われません。見たいコンテンツは「見つける」画面上部の Her / Him で選べます。',
    store: prefs.isGuest ? 'ゲストの間はこの端末にだけ保存され、アカウントには引き継がれません。' : 'この端末のゲスト設定とは別に、アカウントに保存されます。',
    err: '設定を保存または読み込めませんでした。', retry: '再試行', saving: '保存中',
  }, zh: {
    title: '你的性别（可选）', male: '男', female: '女', unset: '未设置',
    note: '仅用于个人资料的可选信息。不会改变颜色或角色排序，也绝不会用于匹配。想看的内容可以在「发现」页顶部的 Her / Him 中选择。',
    store: prefs.isGuest ? '游客状态下仅保存在此设备上，不会同步到账号。' : '保存在你的账号中，与此设备上的游客设置相互独立。',
    err: '无法保存或加载设置。', retry: '重试', saving: '保存中',
  }, en: {
    title: 'Your gender (optional)', male: 'Male', female: 'Female', unset: 'Not set',
    note: 'Optional profile detail only. It does not change colors or character order and is never used for matching. Use Her / Him at the top of Discover to set your content preference.',
    store: prefs.isGuest ? 'As a guest, this is saved on this device only and is never copied to an account.' : 'Saved to your account, separately from any guest choice on this device.',
    err: 'Your preference could not be saved or loaded.', retry: 'Retry', saving: 'Saving',
  } });
  const genders: { id: Gender | null; key: string; label: string }[] = [{ id: null, key: 'unset', label: g.unset }, { id: 'FEMALE', key: 'female', label: g.female }, { id: 'MALE', key: 'male', label: g.male }];
  const chooseGender = (v: Gender | null) => { setGenderErr(false); prefs.setGender(v).catch(() => setGenderErr(true)); };
  const busyG = prefs.loading || prefs.saving;
  const showErr = genderErr || !!prefs.error;
  const langs: { id: AppLocale; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'ko', label: '한국어' }, { id: 'ja', label: '日本語' }, { id: 'zh', label: '简体中文' },{ id: 'ar', label: 'العربية' }];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.wrap}>
        <Text style={[styles.title, { color: colors.foreground, textAlign: ta }]}>{copy.title}</Text>

        {user ? (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.glassLine }, row]}>
          <View style={[styles.initial, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>
            <Text style={{ color: colors.accent, fontWeight: W.bold, fontSize: 20 }}>{(user?.email ?? '?').slice(0, 1).toLocaleUpperCase()}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: colors.mutedForeground, fontSize: 12, textAlign: ta }}>{copy.signedIn}</Text>
            <Text testID="account-email" numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 16, marginTop: 2, textAlign: ta }}>{user?.email}</Text>
          </View>
        </View>
        ) : (
          <View testID="account-guest" style={[styles.guest, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
            <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 17, textAlign: ta }}>{copy.guest}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 13, lineHeight: 19, marginTop: 4, textAlign: ta }}>{copy.guestBody}</Text>
            {guestTrial && !guestTrialUnlimited ? <Text style={{ color: colors.accent, fontSize: 12.5, fontWeight: W.medium, marginTop: 8, textAlign: ta }}>{copy.trial(guestTrial.remaining, guestTrial.limit)}</Text> : null}
            {status === 'error' ? (
              <Pressable testID="session-retry" accessibilityRole="button" onPress={() => void retrySession()} style={{ marginTop: 8 }}>
                <Text style={{ color: colors.destructive, fontSize: 12.5, textAlign: ta }}>{error} · {copy.retry}</Text>
              </Pressable>
            ) : null}
            <View style={[row, { gap: 10, marginTop: 14 }]}>
              <Pressable testID="account-guest-register" accessibilityRole="button" accessibilityLabel={copy.register} onPress={() => router.push('/auth?mode=register&next=account')} style={({ pressed }) => [styles.gBtn, { backgroundColor: colors.primary, borderColor: colors.primary, opacity: pressed ? 0.9 : 1 }]}>
                <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold }}>{copy.register}</Text>
              </Pressable>
              <Pressable testID="account-guest-signin" accessibilityRole="button" accessibilityLabel={copy.signin} onPress={() => router.push('/auth?mode=login&next=account')} style={({ pressed }) => [styles.gBtn, { borderColor: colors.glassLine, backgroundColor: pressed ? colors.secondary : 'transparent' }]}>
                <Text style={{ color: colors.foreground, fontWeight: W.semibold }}>{copy.signin}</Text>
              </Pressable>
            </View>
          </View>
        )}

        <Pressable testID="account-creator-center" accessibilityRole="button" accessibilityLabel={copy.creator} onPress={() => router.push('/creator')} style={({ pressed }) => [styles.creator, { borderColor: colors.glassLine, backgroundColor: pressed ? colors.secondary : colors.card }, row]}>
          <Ionicons name="sparkles-outline" size={20} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 15, textAlign: ta }}>{copy.creator}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 12.5, marginTop: 2, textAlign: ta }}>{copy.creatorSub}</Text>
          </View>
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.mutedForeground} />
        </Pressable>

        {features.people ? <Pressable testID="account-real-people" accessibilityRole="button" accessibilityLabel={copy.people} onPress={() => router.push('/people')} style={({ pressed }) => [styles.creator, { marginTop: 10, borderColor: colors.glassLine, backgroundColor: pressed ? colors.secondary : colors.card }, row]}>
          <Ionicons name="people-outline" size={20} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 15, textAlign: ta }}>{copy.people}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 12.5, marginTop: 2, textAlign: ta }}>{copy.peopleSub}</Text>
          </View>
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.mutedForeground} />
        </Pressable> : null}

        <Text style={[styles.label, { color: colors.mutedForeground, textAlign: ta }]}>{g.title}</Text>
        <View style={[styles.segment, { backgroundColor: colors.card, borderColor: colors.glassLine, opacity: busyG ? 0.6 : 1 }, row]}>
          {genders.map((o) => {
            const sel = !prefs.loading && prefs.gender === o.id;
            return (
              <Pressable key={o.key} testID={`account-gender-${o.key}`} accessibilityRole="button" accessibilityLabel={`${g.title}: ${o.label}`} accessibilityState={{ selected: sel, disabled: busyG, busy: prefs.saving }} {...(Platform.OS === 'web' ? { 'aria-pressed': sel } : {})} disabled={busyG} onPress={() => chooseGender(o.id)} style={[styles.segItem, sel && { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>
                <Text style={{ color: sel ? colors.accent : colors.mutedForeground, fontWeight: sel ? W.semibold : W.medium }}>{o.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 17, marginTop: 8, textAlign: ta }}>{prefs.saving ? `${g.saving}… ` : ''}{g.note} {g.store}</Text>
        {showErr ? (
          <Pressable testID="account-gender-retry" accessibilityRole="button" accessibilityLabel={g.retry} disabled={busyG} onPress={() => { setGenderErr(false); prefs.retry().catch(() => setGenderErr(true)); }} style={{ marginTop: 6 }}>
            <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 12.5, textAlign: ta }}>{g.err} · {g.retry}</Text>
          </Pressable>
        ) : null}

        <Text style={[styles.label, { color: colors.mutedForeground, textAlign: ta }]}>{copy.language}</Text>
        <View style={[styles.segment, { backgroundColor: colors.card, borderColor: colors.glassLine }, row]}>
          {langs.map((l) => (
            <Pressable key={l.id} testID={`account-lang-${l.id}`} accessibilityRole="button" accessibilityState={{ selected: locale === l.id }} onPress={() => setLocale(l.id)} style={[styles.segItem, locale === l.id && { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>
              <Text style={{ color: locale === l.id ? colors.accent : colors.mutedForeground, fontWeight: locale === l.id ? W.semibold : W.medium }}>{l.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: colors.mutedForeground, textAlign: ta }]}>{copy.about}</Text>
        <View style={[styles.list, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
          {(user ? copy.limits : copy.guestLimits).map((l, i) => (
            <View key={l} style={[styles.limit, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }, row]}>
              <View style={[styles.dot, { backgroundColor: colors.primary }]} />
              <Text style={{ flex: 1, color: colors.secondaryForeground, fontSize: 14, lineHeight: 20, textAlign: ta }}>{l}</Text>
            </View>
          ))}
        </View>

        {user && error ? <Text accessibilityRole="alert" style={{ color: colors.destructive, marginTop: 14, fontSize: 13, textAlign: ta }}>{error}</Text> : null}
        {user && <Pressable testID="sign-out" accessibilityRole="button" accessibilityLabel={copy.signout} disabled={busy} onPress={() => { signOut().then(() => router.replace('/')).catch(() => undefined); }} style={({ pressed }) => [styles.signout, { borderColor: colors.glassLine, backgroundColor: pressed ? colors.secondary : colors.card, transform: [{ scale: pressed ? 0.98 : 1 }] }, row]}>
          {busy ? <ActivityIndicator color={colors.destructive} /> : <>
            <Ionicons name="log-out-outline" size={19} color={colors.destructive} />
            <Text style={{ color: colors.destructive, fontWeight: W.semibold, fontSize: 15 }}>{copy.signout}</Text>
          </>}
        </Pressable>}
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
  card: { borderWidth: 1, borderRadius: 20, padding: 16, alignItems: 'center', gap: 12 },
  initial: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 12, fontWeight: W.semibold, marginTop: 20, marginBottom: 8, letterSpacing: 0.3 },
  segment: { borderRadius: 24, padding: 4, borderWidth: 1 },
  segItem: { flex: 1, minHeight: 42, borderRadius: 20, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  list: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 14 },
  limit: { paddingVertical: 11, gap: 10, alignItems: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  guest: { borderWidth: 1, borderRadius: 20, padding: 16 },
  gBtn: { flex: 1, minHeight: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  creator: { marginTop: 20, minHeight: 60, borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12, alignItems: 'center', gap: 12 },
  signout: { marginTop: 22, minHeight: 50, borderWidth: 1, borderRadius: 25, alignItems: 'center', justifyContent: 'center', gap: 8 },
});
