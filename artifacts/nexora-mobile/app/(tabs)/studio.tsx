import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn } from 'react-native-reanimated';
import { localizeCharacter, charactersForAudience, worldCopy, type AiCharacter } from '@nexora/shared';
import { useAudience } from '@/contexts/AudienceContext';
import { useMyCharacters } from '@/contexts/MyCharactersContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { useCreatorStatsQuery, useDiscoveryQuery, useMyAuthorQuery, useMyWorldsQuery, usePublicCreatorsQuery, usePublicWorldsQuery } from '@/lib/api-hooks';
import { WORLD_COPY } from '@/components/world-copy';
import { UserWorldCover } from '@/components/UserWorldArt';
import { AUTHOR_COPY } from '@/components/author-copy';
import { useAuth } from '@/contexts/AuthContext';
import { WorldCover } from '@/components/WorldCover';
import { useContent } from '@/contexts/ContentContext';
import { FeatureOffScreen } from '@/components/FeatureOff';
import { characterImageUri } from '@/lib/media';
import { Avatar, Portrait, Shade, Skeleton, StatePanel, W, brandIcon, brandIconBlue } from '@/components/NexoraUI';
import { mediaUri } from '@/components/AiLookMaker';

/**
 * 스튜디오: 운영자(JUSTU 스튜디오)가 직접 만든 오리지널 세계관과 캐릭터를 진열한다.
 * 캐릭터·세계관은 카탈로그(discovery/catalog, shared/worlds)에 추가하면 여기에도 자동으로 나온다.
 */
const PAD = 16;
const GAP = 12;
const MAX = 640;
const MAX_WIDE = 960;

/** 스튜디오 위쪽 두 칸과 '내 활동' 제목 (5개 언어) */
const STUDIO_TABS = {
  ko: { make: '내 작업실', browse: '둘러보기', activity: '내 활동', activitySub: '작가 페이지와 내 캐릭터 성과' },
  en: { make: 'My workspace', browse: 'Explore', activity: 'My activity', activitySub: 'Author page and how your characters are doing' },
  ja: { make: 'マイ作業室', browse: '見てまわる', activity: 'マイ活動', activitySub: '作家ページとキャラクターの成果' },
  zh: { make: '我的工作台', browse: '逛一逛', activity: '我的动态', activitySub: '作者页面和角色数据' },
  ar: { make: 'مساحة عملي', browse: 'استكشف', activity: 'نشاطي', activitySub: 'صفحة المؤلف وأداء شخصياتك' },
};
const HANDLE = '@justu.studio';

export default function StudioScreen() {
  const { features } = useContent();
  if (!features.studio) return <FeatureOffScreen testID="studio-off" />;
  return <StudioInner />;
}

function StudioInner() {
  const discovery = useDiscoveryQuery(true);
  const audience = useAudience();
  const mine = useMyCharacters();
  const stats = useCreatorStatsQuery(mine.list.length > 0);
  // 내 작가 페이지 (회원만)
  const { user } = useAuth();
  const myAuthor = useMyAuthorQuery(!!user);
  // 내 세계관 · 공개된 크리에이터 세계관
  const myWorlds = useMyWorldsQuery(!!user);
  const publicWorlds = usePublicWorldsQuery();
  const otherWorlds = (publicWorlds.data?.worlds ?? []).filter((w) => !(myWorlds.data?.worlds ?? []).some((m) => m.id === w.id));
  const { worlds } = useContent();
  const router = useRouter();
  /** 편집기에서 저장하고 오면 ?saved=<id>: 위쪽에 저장 알림, 그 카드 강조 */
  const savedId = useLocalSearchParams<{ saved?: string }>().saved;
  const savedChar = savedId ? mine.get(savedId) : undefined;
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const ac = pick(locale, AUTHOR_COPY);
  const wc = pick(locale, WORLD_COPY);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  // PC 웹: 넓게 쓰고 카드 열 수를 늘린다
  const maxW = width >= 1000 ? MAX_WIDE : MAX;
  const cols = width >= 1000 ? 4 : width >= 700 ? 3 : 2;
  const innerW = Math.min(width, maxW) - PAD * 2;
  const cardW = (innerW - GAP * (cols - 1)) / cols;
  const worldW = width >= 1000 ? (innerW - GAP) / 2 : innerW;
  /** 내 작업실(기본) / 둘러보기 */
  const [tab, setTab] = useState<'make' | 'browse'>('make');
  useEffect(() => { if (savedId) setTab('make'); }, [savedId]);
  const tc = pick(locale, STUDIO_TABS);
  const blue = audience.mode === 'FOR_HIM';

  const copy = pick(locale, {
    ko: { savedTitle: (n: string) => `‘${n}’ 저장했어요`, savedSub: '내가 만든 캐릭터에 있어요. 공개하려면 계속 수정에서 공개 신청을 해 주세요.', savedChat: '대화해 보기', savedEdit: '계속 수정', close: '닫기', statsTitle: '내 캐릭터 성과', statsSub: '공개된 캐릭터와 다른 사람이 나눈 대화', chats: '대화', chatters: '대화한 사람', remixes: '리믹스', reports: (n: number) => `처리 전 신고 ${n}건`, origin: (n: string) => `원작 ${n}`, moveUp: '앞으로', moveDown: '뒤로', heroKicker: 'CREATOR STUDIO', heroTitle: '나만의 AI 캐릭터를\n만들어 보세요', heroSub: '한 문장이면 충분해요. 성격·서사·첫 대사까지 AI가 채워 줘요.', heroCta: '지금 만들기', heroSteps: ['한 문장 쓰기', 'AI가 완성', '바로 대화'], heroCount: (n: number) => `내 캐릭터 ${n}명`, creators: '크리에이터 캐릭터', creatorsSub: '사용자가 만들고 운영팀이 확인했어요', mature: '19+', mine: '내가 만든 캐릭터', mineSub: '공개 신청 전까지는 나만 볼 수 있어요', create: '새로 만들기', edit: '수정', private: '비공개', status: { PRIVATE: '비공개', PENDING: '심사 중', PUBLISHED: '공개', REJECTED: '반려' }, unsynced: '업로드 대기', title: '스튜디오', studio: 'JUSTU 스튜디오', bio: 'JUSTU가 직접 만든 오리지널 세계관과 캐릭터예요.', works: '작품', chars: '캐릭터', worlds: '오리지널 세계관', worldsSub: '이야기 속으로 들어가 보세요', ranking: '스튜디오 캐릭터', rankingSub: '내 취향 순', error: '스튜디오를 불러오지 못했어요', retry: '다시 시도', open: '세계관 열기', profile: '프로필' },
    ja: { savedTitle: (n: string) => `「${n}」を保存しました`, savedSub: 'マイキャラクターにあります。公開するには「編集を続ける」から公開申請してください。', savedChat: '話してみる', savedEdit: '編集を続ける', close: '閉じる', statsTitle: 'マイキャラの成果', statsSub: '公開キャラと他の人の会話', chats: '会話', chatters: '話した人', remixes: 'リミックス', reports: (n: number) => `未処理の通報 ${n}件`, origin: (n: string) => `原作 ${n}`, moveUp: '前へ', moveDown: '後ろへ', heroKicker: 'CREATOR STUDIO', heroTitle: 'あなただけの\nAIキャラクターを作ろう', heroSub: '一文で十分。性格・物語・最初のセリフまでAIが仕上げます。', heroCta: '今すぐ作る', heroSteps: ['一文を書く', 'AIが完成', 'すぐ会話'], heroCount: (n: number) => `マイキャラ ${n}人`, creators: 'クリエイターのキャラクター', creatorsSub: 'ユーザーが作り、運営が確認しました', mature: '19+', mine: 'マイキャラクター', mineSub: '公開申請するまで自分だけに表示されます', create: '新規作成', edit: '編集', private: '非公開', status: { PRIVATE: '非公開', PENDING: '審査中', PUBLISHED: '公開', REJECTED: '差し戻し' }, unsynced: 'アップロード待ち', title: 'スタジオ', studio: 'JUSTU スタジオ', bio: 'JUSTUが手がけたオリジナルの世界観とキャラクター。', works: '作品', chars: 'キャラクター', worlds: 'オリジナル世界観', worldsSub: '物語の中へ飛び込もう', ranking: 'スタジオのキャラクター', rankingSub: 'あなた好み順', error: 'スタジオを読み込めませんでした', retry: '再試行', open: '世界観を開く', profile: 'プロフィール' },
    zh: { savedTitle: (n: string) => `已保存「${n}」`, savedSub: '可以在“我创建的角色”里找到。想公开的话，请在“继续编辑”中申请公开。', savedChat: '聊聊看', savedEdit: '继续编辑', close: '关闭', statsTitle: '我的角色数据', statsSub: '其他人与公开角色的对话', chats: '对话', chatters: '聊过的人', remixes: '二次创作', reports: (n: number) => `待处理举报 ${n} 条`, origin: (n: string) => `原作 ${n}`, moveUp: '前移', moveDown: '后移', heroKicker: 'CREATOR STUDIO', heroTitle: '创造属于你的\nAI 角色', heroSub: '一句话就够了。性格、故事和第一句台词都由 AI 完成。', heroCta: '立即创建', heroSteps: ['写一句话', 'AI 完成', '马上聊天'], heroCount: (n: number) => `我的角色 ${n} 个`, creators: '创作者角色', creatorsSub: '由用户创作，经运营团队审核', mature: '19+', mine: '我创建的角色', mineSub: '申请公开前仅自己可见', create: '新建', edit: '编辑', private: '私密', status: { PRIVATE: '私密', PENDING: '审核中', PUBLISHED: '已公开', REJECTED: '已驳回' }, unsynced: '等待上传', title: '工作室', studio: 'JUSTU 工作室', bio: '由 JUSTU 亲自打造的原创世界观和角色。', works: '作品', chars: '角色', worlds: '原创世界观', worldsSub: '走进故事里吧', ranking: '工作室角色', rankingSub: '按你的喜好排序', error: '工作室加载失败', retry: '重试', open: '打开世界观', profile: '资料' },
    ar: { savedTitle: (n: string) => `تم حفظ «${n}»`, savedSub: 'تجدها في شخصياتي. للنشر، اختر «متابعة التعديل» ثم اطلب النشر.', savedChat: 'جرّب المحادثة', savedEdit: 'متابعة التعديل', close: 'إغلاق', statsTitle: 'أداء شخصياتي', statsSub: 'محادثات الآخرين مع شخصياتك المنشورة', chats: 'رسائل', chatters: 'أشخاص', remixes: 'إعادة مزج', reports: (n: number) => `${n} بلاغات بانتظار المراجعة`, origin: (n: string) => `الأصل ${n}`, moveUp: 'تقديم', moveDown: 'تأخير', heroKicker: 'CREATOR STUDIO', heroTitle: 'اصنع شخصيتك\nبالذكاء الاصطناعي', heroSub: 'جملة واحدة تكفي. الذكاء الاصطناعي يكمل الشخصية والقصة وأول جملة.', heroCta: 'ابدأ الآن', heroSteps: ['اكتب جملة', 'الذكاء يكملها', 'تحدث فورًا'], heroCount: (n: number) => `شخصياتي ${n}`, creators: 'شخصيات المبدعين', creatorsSub: 'صنعها المستخدمون وراجعها فريقنا', mature: '19+', mine: 'شخصياتي', mineSub: 'مرئية لك فقط حتى تطلب النشر', create: 'أنشئ جديدة', edit: 'تعديل', private: 'خاص', status: { PRIVATE: 'خاص', PENDING: 'قيد المراجعة', PUBLISHED: 'منشورة', REJECTED: 'مرفوضة' }, unsynced: 'بانتظار الرفع', title: 'الاستوديو', studio: 'استوديو JUSTU', bio: 'عوالم وشخصيات أصلية صنعها فريق JUSTU.', works: 'أعمال', chars: 'شخصيات', worlds: 'عوالم أصلية', worldsSub: 'ادخل إلى القصة', ranking: 'شخصيات الاستوديو', rankingSub: 'حسب تفضيلك', error: 'تعذّر تحميل الاستوديو', retry: 'إعادة المحاولة', open: 'افتح العالم', profile: 'الملف' },
    en: { savedTitle: (n: string) => `Saved “${n}”`, savedSub: 'It’s in My characters. To publish it, choose Keep editing and send it for review.', savedChat: 'Try a chat', savedEdit: 'Keep editing', close: 'Close', statsTitle: 'How my characters are doing', statsSub: 'Chats other people had with your public characters', chats: 'Messages', chatters: 'People', remixes: 'Remixes', reports: (n: number) => `${n} open report(s)`, origin: (n: string) => `Original: ${n}`, moveUp: 'Move earlier', moveDown: 'Move later', heroKicker: 'CREATOR STUDIO', heroTitle: 'Create your own\nAI character', heroSub: 'One sentence is enough. The AI fills in personality, story and the first line.', heroCta: 'Create now', heroSteps: ['Write a line', 'AI builds it', 'Start chatting'], heroCount: (n: number) => `${n} of mine`, creators: 'Creator characters', creatorsSub: 'Made by users, checked by our team', mature: '19+', mine: 'My characters', mineSub: 'Only you can see these until you publish', create: 'Create new', edit: 'Edit', private: 'Private', status: { PRIVATE: 'Private', PENDING: 'In review', PUBLISHED: 'Public', REJECTED: 'Rejected' }, unsynced: 'Not uploaded', title: 'Studio', studio: 'JUSTU Studio', bio: 'Original worlds and characters made by JUSTU.', works: 'Works', chars: 'Characters', worlds: 'Original worlds', worldsSub: 'Step into the story', ranking: 'Studio characters', rankingSub: 'Picked for you', error: 'Studio could not load', retry: 'Try again', open: 'Open world', profile: 'Profile' },
  });

  const creators = usePublicCreatorsQuery();
  const others = useMemo(() => (creators.data?.characters ?? []).filter((c) => !mine.get(c.id)), [creators.data, mine]);
  const characters = useMemo(() => charactersForAudience(discovery.data ?? [], audience.mode), [discovery.data, audience.mode]);
  const byWorld = (id: string) => characters.filter((c) => c.worldId === id);

  const header = (
    <View>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground, textAlign: ta }]}>{copy.title}</Text>
      {/* 내 작업실(내가 만드는 것) / 둘러보기(남이 만든 것·오리지널) */}
      <View testID="studio-tabs" style={[row, styles.tabs, { backgroundColor: colors.glass, borderColor: colors.glassLine }]}>
        {(['make', 'browse'] as const).map((k) => (
          <Pressable key={k} testID={`studio-tab-${k}`} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)}
            style={[row, styles.tab, tab === k && { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>
            <Ionicons name={k === 'make' ? 'construct-outline' : 'compass-outline'} size={15} color={tab === k ? colors.primary : colors.mutedForeground} />
            <Text style={{ color: tab === k ? colors.primary : colors.secondaryForeground, fontSize: 14, fontWeight: W.bold }}>{k === 'make' ? tc.make : tc.browse}</Text>
          </Pressable>
        ))}
      </View>
      {tab === 'make' ? (
        <>
      {savedChar ? (
        <View testID="studio-saved" style={[styles.saved, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>
          <View style={[row, { alignItems: 'center', gap: 8 }]}>
            <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
            <Text numberOfLines={1} style={{ flex: 1, color: colors.foreground, fontSize: 15, fontWeight: W.bold, textAlign: ta }}>{copy.savedTitle(savedChar.name)}</Text>
            <Pressable testID="studio-saved-close" accessibilityRole="button" accessibilityLabel={copy.close} hitSlop={8} onPress={() => router.setParams({ saved: undefined })}>
              <Ionicons name="close" size={18} color={colors.mutedForeground} />
            </Pressable>
          </View>
          <Text style={{ color: colors.secondaryForeground, fontSize: 12.5, lineHeight: 18, marginTop: 4, textAlign: ta }}>{copy.savedSub}</Text>
          <View style={[row, { gap: 8, marginTop: 10 }]}>
            <Pressable testID="studio-saved-chat" accessibilityRole="button" onPress={() => router.push(`/chat/${savedChar.id}`)} style={[row, styles.savedBtn, { backgroundColor: colors.primary }]}>
              <Ionicons name="chatbubble-ellipses" size={15} color={colors.primaryForeground} />
              <Text style={{ color: colors.primaryForeground, fontSize: 13, fontWeight: W.bold }}>{copy.savedChat}</Text>
            </Pressable>
            <Pressable testID="studio-saved-edit" accessibilityRole="button" onPress={() => router.push(`/studio-edit?id=${encodeURIComponent(savedChar.id)}`)} style={[row, styles.savedBtn, { borderWidth: 1, borderColor: colors.glassLine, backgroundColor: colors.glass }]}>
              <Ionicons name="pencil" size={14} color={colors.foreground} />
              <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: W.semibold }}>{copy.savedEdit}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {/* 만들기 배너: 스튜디오에서 가장 먼저 눈에 띄게 */}
      <Pressable testID="studio-hero" accessibilityRole="button" accessibilityLabel={copy.heroCta} onPress={() => router.push('/studio-create')}
        style={({ pressed }) => [styles.hero, { borderColor: colors.primaryLine, transform: [{ scale: pressed ? 0.985 : 1 }] }]}>
        <LinearGradient colors={[colors.primary, '#7b3fe4', '#1b1030']} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={[styles.heroGlow, { backgroundColor: colors.accent }, isRTL ? { left: -40 } : { right: -40 }]} />
        <View pointerEvents="none" style={[styles.heroGlow2, isRTL ? { right: -30 } : { left: -30 }]} />
        <View style={[row, { alignItems: 'center', gap: 6 }]}>
          <Ionicons name="sparkles" size={14} color="#fff" />
          <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11.5, fontWeight: W.bold, letterSpacing: 2 }}>{copy.heroKicker}</Text>
          {mine.list.length ? <View style={[styles.heroCount, isRTL ? { marginRight: 'auto' } : { marginLeft: 'auto' }]}><Text style={{ color: '#fff', fontSize: 11, fontWeight: W.bold }}>{copy.heroCount(mine.list.length)}</Text></View> : null}
        </View>
        <Text style={{ color: '#fff', fontSize: 25, lineHeight: 32, fontWeight: W.bold, letterSpacing: -0.6, marginTop: 10, textAlign: ta }}>{copy.heroTitle}</Text>
        <Text style={{ color: 'rgba(255,255,255,0.82)', fontSize: 13, lineHeight: 19, marginTop: 6, textAlign: ta }}>{copy.heroSub}</Text>
        <View style={[row, { gap: 6, marginTop: 14, flexWrap: 'wrap' }]}>
          {copy.heroSteps.map((t, i) => (
            <View key={t} style={[row, styles.heroStep]}>
              <View style={styles.heroStepNum}><Text style={{ color: '#2a0f1a', fontSize: 10.5, fontWeight: W.bold }}>{i + 1}</Text></View>
              <Text style={{ color: '#fff', fontSize: 12, fontWeight: W.semibold }}>{t}</Text>
            </View>
          ))}
        </View>
        <View style={[row, styles.heroCta]}>
          <Ionicons name="add-circle" size={20} color="#2a0f1a" />
          <Text style={{ color: '#2a0f1a', fontSize: 15.5, fontWeight: W.bold }}>{copy.heroCta}</Text>
          <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={18} color="#2a0f1a" />
        </View>
      </Pressable>
      {/* 내가 만든 캐릭터: 계정(서버)에 저장, 공개 신청 전까지는 나만 보기 */}
      <View style={[row, styles.sectionHead]}>
        <Text style={[styles.section, { color: colors.foreground }]}>{copy.mine}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{copy.mineSub}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[row, { gap: 10 }]}>
        <Pressable testID="studio-create" accessibilityRole="button" accessibilityLabel={copy.create} onPress={() => router.push('/studio-create')}
          style={({ pressed }) => [styles.mineCard, styles.createCard, { borderColor: colors.primaryLine, backgroundColor: colors.primarySoft, transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
          <View style={[styles.plus, { backgroundColor: colors.primary }]}>
            <Ionicons name="add" size={26} color={colors.primaryForeground} />
          </View>
          <Text style={{ color: colors.accent, fontSize: 13, fontWeight: W.bold, marginTop: 10, textAlign: 'center' }}>{copy.create}</Text>
        </Pressable>
        {mine.list.map((m, mi) => (
          <View key={m.id} style={[styles.mineCard, { backgroundColor: colors.card }, m.id === savedId && { borderWidth: 2, borderColor: colors.primary }]}>
            <Pressable testID={`studio-mine-${m.id}`} accessibilityRole="button" accessibilityLabel={m.name} onPress={() => router.push(`/chat/${m.id}`)} style={StyleSheet.absoluteFill}>
              <Portrait portrait={m.portrait ?? ''} name={m.name} uri={mediaUri(m.imageUrl)} />
              <Shade />
            </Pressable>
            <Pressable testID={`studio-edit-${m.id}`} accessibilityRole="button" accessibilityLabel={copy.edit} hitSlop={6} onPress={() => router.push(`/studio-edit?id=${encodeURIComponent(m.id)}`)}
              style={[styles.editBtn, { backgroundColor: colors.imageBadge, borderColor: colors.glassLine }, isRTL ? { left: 6 } : { right: 6 }]}>
              <Ionicons name="pencil" size={13} color={colors.onImage} />
            </Pressable>
            <View testID={`studio-status-${m.id}`} pointerEvents="none" style={[styles.badge, { backgroundColor: m.status === 'PUBLISHED' ? colors.primary : m.status === 'REJECTED' ? colors.destructive : colors.imageBadge, borderColor: colors.glassLine }, isRTL ? { right: 6 } : { left: 6 }]}>
              <Text style={{ color: colors.onImage, fontSize: 10, fontWeight: W.bold }}>{m.dirty ? copy.unsynced : (copy.status as Record<string, string>)[m.status ?? 'PRIVATE'] ?? copy.private}</Text>
            </View>
            {mine.list.length > 1 ? (
              <View style={[styles.orderBtns, isRTL ? { left: 6 } : { right: 6 }]}>
                {mi > 0 ? <Pressable testID={`studio-order-up-${m.id}`} accessibilityRole="button" accessibilityLabel={copy.moveUp} hitSlop={4} onPress={() => mine.move(m.id, -1)} style={[styles.orderBtn, { backgroundColor: colors.imageBadge }]}><Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={13} color={colors.onImage} /></Pressable> : null}
                {mi < mine.list.length - 1 ? <Pressable testID={`studio-order-down-${m.id}`} accessibilityRole="button" accessibilityLabel={copy.moveDown} hitSlop={4} onPress={() => mine.move(m.id, 1)} style={[styles.orderBtn, { backgroundColor: colors.imageBadge }]}><Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={13} color={colors.onImage} /></Pressable> : null}
              </View>
            ) : null}
            <View pointerEvents="none" style={{ position: 'absolute', left: 8, right: 8, bottom: 8 }}>
              <Text numberOfLines={1} style={{ color: colors.onImage, fontSize: 13.5, fontWeight: W.bold, textAlign: ta }}>{m.name}</Text>
              <Text numberOfLines={1} style={{ color: colors.onImageMuted, fontSize: 11, textAlign: ta }}>{m.status === 'REJECTED' && m.reviewNote ? m.reviewNote : m.remixOf ? copy.origin(m.remixOf.name) : m.occupation || copy.private}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
      {/* 내 세계관: 회원이 만드는 설정집 (공개 신청 전까지는 나만 쓴다) */}
      <View style={[row, styles.sectionHead]}>
        <Text style={[styles.section, { color: colors.foreground }]}>{wc.myWorlds}</Text>
        <Pressable testID="studio-world-market" accessibilityRole="link" accessibilityLabel={wc.market} onPress={() => router.push({ pathname: '/world-market' })} style={[row, { alignItems: 'center', gap: 3 }]}>
          <Ionicons name="storefront-outline" size={14} color={colors.primary} />
          <Text style={{ color: colors.primary, fontSize: 13, fontWeight: W.semibold }}>{wc.market}</Text>
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={14} color={colors.primary} />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[row, { gap: 10 }]}>
        <Pressable testID="studio-world-create" accessibilityRole="button" accessibilityLabel={wc.newWorld} onPress={() => router.push(user ? '/world-edit' : '/auth?mode=login')}
          style={({ pressed }) => [styles.worldCard, { alignItems: 'center', justifyContent: 'center', borderStyle: 'dashed', borderColor: colors.primaryLine, backgroundColor: colors.primarySoft, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
          <Ionicons name="planet-outline" size={22} color={colors.primary} />
          <Text style={{ color: colors.primary, fontSize: 13, fontWeight: W.bold, marginTop: 6 }}>{wc.newWorld}</Text>
          {!user ? <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 4, textAlign: 'center', paddingHorizontal: 8 }}>{wc.memberOnly}</Text> : null}
        </Pressable>
        {(myWorlds.data?.worlds ?? []).map((w) => (
          <Pressable key={w.id} testID={`studio-myworld-${w.id}`} accessibilityRole="button" accessibilityLabel={w.data.name} onPress={() => router.push(`/world-edit?id=${encodeURIComponent(w.id)}`)}
            style={({ pressed }) => [styles.worldCard, { borderColor: colors.glassLine, backgroundColor: colors.card, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
            <UserWorldCover id={w.id} url={w.data.coverUrl} />
            <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 11.5, fontWeight: W.semibold, textAlign: ta }}>{w.data.genre}</Text>
            <Text numberOfLines={2} style={{ color: colors.onImage, fontSize: 15, fontWeight: W.bold, marginTop: 3, textAlign: ta }}>{w.data.name}</Text>
            <Text numberOfLines={2} style={{ color: colors.onImageMuted, fontSize: 12, lineHeight: 16, marginTop: 4, textAlign: ta }}>{w.data.tagline || w.data.place}</Text>
            <Text style={{ color: w.status === 'PUBLISHED' ? colors.primary : w.status === 'REJECTED' ? colors.destructive : colors.onImage, fontSize: 11.5, fontWeight: W.bold, textAlign: ta }}>{wc.status[w.status]}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {/* 내 활동: 작가 페이지와 내 캐릭터 성과 */}
      <View style={[row, styles.sectionHead]}>
        <Text style={[styles.section, { color: colors.foreground }]}>{tc.activity}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{tc.activitySub}</Text>
      </View>
      <View testID="studio-author" style={[styles.statsCard, { marginTop: 0 }, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
        <View style={[row, { alignItems: 'center', gap: 8 }]}>
          <Ionicons name="person-circle-outline" size={20} color={colors.primary} />
          <Text numberOfLines={1} style={{ flex: 1, color: colors.foreground, fontSize: 15, fontWeight: W.bold, textAlign: ta }}>{myAuthor.data?.author ? myAuthor.data.author.name : ac.myTitle}</Text>
          {myAuthor.data?.author ? <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{ac.followers(myAuthor.data.author.followers)}</Text> : null}
        </View>
        <Text style={{ color: colors.mutedForeground, fontSize: 12.5, lineHeight: 18, marginTop: 4, textAlign: ta }}>{!user ? ac.myGuest : myAuthor.data?.author?.hidden ? ac.hidden : ac.mySub}</Text>
        {user ? (
          <Pressable testID="studio-author-open" accessibilityRole="button" onPress={() => router.push(myAuthor.data?.author ? `/author/${myAuthor.data.author.id}` : '/author-edit')}
            style={[row, styles.savedBtn, { alignSelf: isRTL ? 'flex-end' : 'flex-start', marginTop: 10, backgroundColor: myAuthor.data?.author ? colors.glass : colors.primary, borderWidth: 1, borderColor: myAuthor.data?.author ? colors.glassLine : colors.primary }]}>
            <Text style={{ color: myAuthor.data?.author ? colors.foreground : colors.primaryForeground, fontSize: 13, fontWeight: W.bold }}>{myAuthor.data?.author ? ac.myOpen : ac.myCreate}</Text>
          </Pressable>
        ) : null}
      </View>
      {stats.data && stats.data.items.some((i) => i.status === 'PUBLISHED' || i.chats > 0 || i.remixes > 0 || i.openReports > 0) ? (
        <View testID="studio-stats" style={[styles.statsCard, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
          <Text style={{ color: colors.foreground, fontSize: 15, fontWeight: W.bold, textAlign: ta }}>{copy.statsTitle}</Text>
          <Text style={{ color: colors.mutedForeground, fontSize: 11.5, marginTop: 2, textAlign: ta }}>{copy.statsSub}</Text>
          <View style={[row, { gap: 8, marginTop: 12 }]}>
            {([[stats.data.totals.chats, copy.chats, 'chatbubbles-outline'], [stats.data.totals.chatters, copy.chatters, 'people-outline'], [stats.data.totals.remixes, copy.remixes, 'git-branch-outline']] as const).map(([n, l, icon]) => (
              <View key={l} style={[styles.statBox, { backgroundColor: colors.glass, borderColor: colors.glassLine }]}>
                <Ionicons name={icon} size={16} color={colors.accent} />
                <Text style={{ color: colors.foreground, fontSize: 19, fontWeight: W.bold, marginTop: 4 }}>{n.toLocaleString()}</Text>
                <Text style={{ color: colors.mutedForeground, fontSize: 11 }}>{l}</Text>
              </View>
            ))}
          </View>
          {stats.data.items.filter((i) => i.status === 'PUBLISHED' || i.chats > 0 || i.openReports > 0).slice(0, 6).map((i) => (
            <View key={i.id} testID={`studio-stats-${i.id}`} style={[row, styles.statRow, { borderColor: colors.glassLine }]}>
              <Text numberOfLines={1} style={{ flex: 1, color: colors.foreground, fontSize: 13.5, fontWeight: W.semibold, textAlign: ta }}>{i.name}</Text>
              {i.openReports > 0 ? <Text style={{ color: colors.destructive, fontSize: 11.5, fontWeight: W.semibold }}>{copy.reports(i.openReports)}</Text> : null}
              <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{copy.chats} {i.chats} · {copy.chatters} {i.chatters} · {copy.remixes} {i.remixes}</Text>
            </View>
          ))}
        </View>
      ) : null}
        </>
      ) : (
        <>
      <View style={[styles.profile, row, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
        <View style={[styles.mark, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>
          <Image source={blue ? brandIconBlue : brandIcon} style={{ width: 30, height: 30 }} contentFit="contain" />
        </View>
        <View style={{ flex: 1 }}>
          <View style={[row, { alignItems: 'center', gap: 5 }]}>
            <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: W.bold }}>{copy.studio}</Text>
            <Ionicons name="checkmark-circle" size={15} color={colors.primary} />
          </View>
          <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 1, textAlign: ta }}>{HANDLE}</Text>
          <Text style={{ color: colors.secondaryForeground, fontSize: 12.5, lineHeight: 17, marginTop: 5, textAlign: ta }}>{copy.bio}</Text>
        </View>
      </View>
      <View style={[row, styles.stats]}>
        {[[worlds.length, copy.works], [characters.length, copy.chars]].map(([n, l]) => (
          <View key={String(l)} style={[styles.stat, { backgroundColor: colors.glass, borderColor: colors.glassLine }]}>
            <Text style={{ color: colors.foreground, fontSize: 18, fontWeight: W.bold }}>{discovery.isPending && l === copy.chars ? '–' : n}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{l}</Text>
          </View>
        ))}
      </View>
      {others.length > 0 ? (
        <>
          <View style={[row, styles.sectionHead]}>
            <Text style={[styles.section, { color: colors.foreground }]}>{copy.creators}</Text>
            <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{copy.creatorsSub}</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[row, { gap: 10 }]}>
            {others.map((m) => (
              <Pressable key={m.id} testID={`studio-public-${m.id}`} accessibilityRole="button" accessibilityLabel={m.name} onPress={() => router.push(`/chat/${m.id}`)}
                style={({ pressed }) => [styles.publicCard, { backgroundColor: colors.card, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
                <Portrait portrait={m.portrait ?? ''} name={m.name} uri={mediaUri(m.imageUrl)} />
                <Shade />
                {m.rating === 'MATURE' ? (
                  <View pointerEvents="none" style={[styles.badge, { backgroundColor: colors.destructive, borderColor: colors.glassLine }, isRTL ? { right: 6 } : { left: 6 }]}>
                    <Text style={{ color: colors.onImage, fontSize: 10, fontWeight: W.bold }}>{copy.mature}</Text>
                  </View>
                ) : null}
                <View pointerEvents="none" style={{ position: 'absolute', left: 9, right: 9, bottom: 9 }}>
                  <Text numberOfLines={1} style={{ color: colors.onImage, fontSize: 14, fontWeight: W.bold, textAlign: ta }}>{m.name} <Text style={{ fontWeight: W.regular, color: colors.onImageMuted }}>{m.age}</Text></Text>
                  <Text numberOfLines={m.author ? 1 : 2} style={{ color: colors.onImageMuted, fontSize: 11.5, lineHeight: 15, marginTop: 2, textAlign: ta }}>{m.tagline || m.occupation}</Text>
                  {m.author ? <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 11, marginTop: 2, textAlign: ta }}>{ac.by(m.author.name)}</Text> : null}
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}
      {otherWorlds.length > 0 ? (
        <>
          <View style={[row, styles.sectionHead]}>
            <Text style={[styles.section, { color: colors.foreground }]}>{wc.creatorWorlds}</Text>
            <Pressable testID="studio-world-seeall" accessibilityRole="link" onPress={() => router.push({ pathname: '/world-market' })}><Text style={{ color: colors.primary, fontSize: 13, fontWeight: W.semibold }}>{wc.seeAll}</Text></Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[row, { gap: 10 }]}>
            {otherWorlds.map((w) => (
              <Pressable key={w.id} testID={`studio-uworld-${w.id}`} accessibilityRole="button" accessibilityLabel={w.name} onPress={() => router.push({ pathname: '/uworld/[id]', params: { id: w.id } })}
                style={({ pressed }) => [styles.worldCard, { borderColor: colors.glassLine, backgroundColor: colors.card, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
                <UserWorldCover id={w.id} url={w.coverUrl} />
                <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 11.5, fontWeight: W.semibold, textAlign: ta }}>{w.genre}</Text>
                <Text numberOfLines={2} style={{ color: colors.onImage, fontSize: 15, fontWeight: W.bold, marginTop: 3, textAlign: ta }}>{w.name}</Text>
                <Text numberOfLines={2} style={{ color: colors.onImageMuted, fontSize: 12, lineHeight: 16, marginTop: 4, textAlign: ta }}>{w.tagline ?? ''}</Text>
                {w.author ? <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 11, textAlign: ta }}>{ac.by(w.author.name)}</Text> : null}
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}
      <View style={[row, styles.sectionHead]}>
        <Text style={[styles.section, { color: colors.foreground }]}>{copy.worlds}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{copy.worldsSub}</Text>
      </View>
      <View style={[row, { flexWrap: 'wrap', gap: GAP }]}>
        {worlds.map((w, i) => {
          const t = worldCopy(w, locale);
          const cast = byWorld(w.id);
          return (
            <Animated.View key={w.id} entering={FadeIn.delay(i * 60).duration(350)} style={{ width: worldW }}>
              <Pressable testID={`studio-world-${w.id}`} accessibilityRole="button" accessibilityLabel={`${copy.open}, ${t.name}`} onPress={() => router.push(`/world/${w.id}`)}
                style={({ pressed }) => [styles.world, { height: worldW * 0.52, backgroundColor: colors.card, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
                <WorldCover world={w} iconSize={40} />
                <Shade strength={1.2} />
                <View style={[styles.genre, { backgroundColor: colors.imageBadge, borderColor: colors.glassLine }, isRTL ? { right: 12 } : { left: 12 }]}>
                  <Text style={{ color: colors.onImage, fontSize: 11.5, fontWeight: W.semibold }}>{t.genre}</Text>
                </View>
                <View style={styles.worldBody}>
                  <Text numberOfLines={1} style={{ color: colors.onImage, fontSize: 20, fontWeight: W.bold, textAlign: ta }}>{t.name}</Text>
                  <Text numberOfLines={2} style={{ color: colors.onImageMuted, fontSize: 12.5, lineHeight: 17, marginTop: 3, textAlign: ta }}>{t.tagline}</Text>
                  {cast.length > 0 && (
                    <View style={[row, { alignItems: 'center', gap: 6, marginTop: 8 }]}>
                      {cast.map((c) => <Avatar key={c.id} portrait={c.portrait} name={localizeCharacter(c, locale).name} size={26} uri={characterImageUri(c)} />)}
                      <Text style={{ color: colors.onImageMuted, fontSize: 12 }}>{cast.map((c) => localizeCharacter(c, locale).name.split(' ')[0]).join(' · ')}</Text>
                    </View>
                  )}
                </View>
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
      <View style={[row, styles.sectionHead, { marginTop: 22 }]}>
        <Text style={[styles.section, { color: colors.foreground }]}>{copy.ranking}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{copy.rankingSub}</Text>
      </View>
        </>
      )}
    </View>
  );

  let empty: React.ReactNode = null;
  if (discovery.isPending) {
    empty = (
      <View style={[row, { flexWrap: 'wrap', gap: GAP }]}>
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} style={{ width: cardW, height: cardW * 1.45, borderRadius: 16 }} />)}
      </View>
    );
  } else if (discovery.isError) {
    empty = <StatePanel icon={<Ionicons name="cloud-offline-outline" size={22} color={colors.primary} />} title={copy.error} body={(discovery.error as Error)?.message || copy.retry} action={copy.retry} onAction={() => void discovery.refetch()} testID="studio-retry" />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      <FlatList
        key={`studio-${cols}`}
        data={tab !== 'browse' || empty ? [] : characters}
        keyExtractor={(c) => c.id}
        numColumns={cols}
        columnWrapperStyle={[{ gap: GAP }, isRTL && { flexDirection: 'row-reverse' }]}
        ItemSeparatorComponent={() => <View style={{ height: GAP }} />}
        ListHeaderComponent={header}
        ListEmptyComponent={tab === 'browse' && empty ? <View>{empty}</View> : undefined}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.list, { maxWidth: maxW }]}
        renderItem={({ item, index }) => (
          <RankCard character={item} rank={index + 1} width={cardW} label={copy.profile} onPress={() => router.push(`/profile/${item.id}`)} />
        )}
      />
    </View>
  );
}

function RankCard({ character: raw, rank, width, label, onPress }: { character: AiCharacter; rank: number; width: number; label: string; onPress: () => void }) {
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const c = localizeCharacter(raw, locale);
  const ta = isRTL ? 'right' as const : 'left' as const;
  return (
    <Pressable testID={`studio-character-${c.id}`} accessibilityRole="button" accessibilityLabel={`${rank}. ${label}, ${c.name}`} onPress={onPress}
      style={({ pressed }) => [styles.card, { width, height: width * 1.45, backgroundColor: colors.card, transform: [{ scale: pressed ? 0.975 : 1 }] }]}>
      <Portrait portrait={c.portrait} name={c.name} uri={characterImageUri(raw)} />
      <Shade />
      <Text style={[styles.rank, isRTL ? { right: 10 } : { left: 10 }]}>{rank}</Text>
      <View style={styles.cardInfo}>
        <Text numberOfLines={1} style={{ color: colors.onImage, fontSize: 15.5, fontWeight: W.bold, textAlign: ta }}>{c.name}</Text>
        <Text numberOfLines={2} style={{ color: colors.onImageMuted, fontSize: 12, lineHeight: 16, marginTop: 3, textAlign: ta }}>{c.openingLine ?? c.bio}</Text>
        <Text numberOfLines={1} style={{ color: colors.onImageMuted, opacity: 0.75, fontSize: 11, marginTop: 6, textAlign: ta }}>{HANDLE}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  saved: { borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 12 },
  savedBtn: { alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18 },
  statsCard: { marginTop: 16, borderWidth: 1, borderRadius: 18, padding: 14 },
  statBox: { flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingVertical: 10 },
  statRow: { alignItems: 'center', gap: 8, borderTopWidth: 1, paddingTop: 9, marginTop: 9, flexWrap: 'wrap' },
  orderBtns: { position: 'absolute', top: 40, flexDirection: 'column', gap: 4 },
  orderBtn: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  hero: { marginTop: 18, borderRadius: 24, borderWidth: 1, padding: 18, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -60, width: 180, height: 180, borderRadius: 90, opacity: 0.35 },
  heroGlow2: { position: 'absolute', bottom: -70, width: 160, height: 160, borderRadius: 80, opacity: 0.25, backgroundColor: '#4f7bff' },
  heroCount: { backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  heroStep: { alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.14)', borderColor: 'rgba(255,255,255,0.22)', borderWidth: 1, borderRadius: 999, paddingStart: 4, paddingEnd: 10, paddingVertical: 4 },
  heroStepNum: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  heroCta: { marginTop: 16, height: 50, borderRadius: 25, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 8, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  list: { paddingHorizontal: PAD, paddingTop: 4, paddingBottom: 28, width: '100%', maxWidth: MAX, alignSelf: 'center' },
  title: { fontSize: 26, fontWeight: W.bold, letterSpacing: -0.5, marginTop: 4, marginBottom: 12 },
  profile: { borderWidth: 1, borderRadius: 20, padding: 14, gap: 12, alignItems: 'flex-start' },
  mark: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stats: { gap: 10, marginTop: 10 },
  stat: { flex: 1, borderWidth: 1, borderRadius: 16, paddingVertical: 10, alignItems: 'center' },
  sectionHead: { alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 10, rowGap: 2, marginTop: 24, marginBottom: 10 },
  tabs: { gap: 4, borderWidth: 1, borderRadius: 999, padding: 4, marginBottom: 14 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, height: 38, borderRadius: 999, borderWidth: 1, borderColor: 'transparent' },
  section: { fontSize: 17, fontWeight: W.bold },
  world: { borderRadius: 20, overflow: 'hidden' },
  genre: { position: 'absolute', top: 12, borderWidth: 1, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4 },
  worldBody: { position: 'absolute', left: 14, right: 14, bottom: 12 },
  card: { borderRadius: 16, overflow: 'hidden' },
  publicCard: { width: 140, height: 190, borderRadius: 16, overflow: 'hidden' },
  worldCard: { width: 168, height: 132, borderRadius: 16, borderWidth: 1, padding: 12, overflow: 'hidden', justifyContent: 'flex-end' },
  mineCard: { width: 108, height: 144, borderRadius: 16, overflow: 'hidden' },
  createCard: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', padding: 8 },
  plus: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 7, borderWidth: 1, borderRadius: 9, paddingHorizontal: 6, paddingVertical: 2 },
  editBtn: { position: 'absolute', top: 6, width: 26, height: 26, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  rank: { position: 'absolute', top: 6, color: '#fff', fontSize: 34, fontWeight: W.bold, fontStyle: 'italic', textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
  cardInfo: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 11 },
});
