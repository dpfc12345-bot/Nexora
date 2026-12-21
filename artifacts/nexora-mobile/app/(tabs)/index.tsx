import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn } from 'react-native-reanimated';
import { localizeCharacter, charactersForAudience, pickText, worldCopy, type AiCharacter } from '@nexora/shared';
import { useAudience } from '@/contexts/AudienceContext';
import { AudienceToggle } from '@/components/AudienceToggle';
import { WorldCover } from '@/components/WorldCover';
import { NoticeStrip } from '@/components/NoticeStrip';
import { useContent } from '@/contexts/ContentContext';
import { characterImageUri } from '@/lib/media';
import { useAuth } from '@/contexts/AuthContext';
import { useChat } from '@/contexts/ChatContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { ShortsStrip, StudioBanner } from '@/components/HomeHighlights';
import { useColors } from '@/hooks/useColors';
import { useDiscoveryQuery } from '@/lib/api-hooks';
import { useDeckSwipes } from '@/lib/deck-swipes';
import { SwipeDeck } from '@/components/SwipeDeck';
import { MatchOverlay } from '@/components/MatchOverlay';
import { Avatar, Brand, Chip, Portrait, Shade, Skeleton, StatePanel, W, portraitSource } from '@/components/NexoraUI';
import { characterVideoSrc, useVideoAvailable } from '@/components/CharacterVideo';
import { langProps } from '@/lib/text-lang';
import { useLayout } from '@/hooks/useLayout';

const ALL = '__all__';
const GAP = 12;
const PAD = 16;
const MAX = 640;
/** PC 웹 본문 최대 폭·카드 최소 폭 */
const WIDE_MAX = 1280;
const WIDE_CARD = 230;
const TOP_INTERESTS = 14;

const tap = () => { if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined); };

export default function DiscoverScreen() {
  const { user } = useAuth();
  // Keyed by user so search and filters reset on account change. Guests see the public catalog.
  return <DiscoverInner key={user?.id ?? 'guest'} enabled />;
}

function DiscoverInner({ enabled }: { enabled: boolean }) {
  const discovery = useDiscoveryQuery(enabled);
  const audience = useAudience();
  const chat = useChat();
  const { user } = useAuth();
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  // 첫 화면은 '둘러보기'(목록). 카드 넘기기(Tinder식)는 '스와이프'로 전환.
  const [modeState, setMode] = useState<'swipe' | 'browse'>('browse');
  const content = useContent();
  const { worlds, findWorld } = content;
  // 어드민이 스와이프를 끄면 둘러보기만 보여 준다
  const mode = content.features.swipe ? modeState : 'browse';
  const deck = useDeckSwipes();
  const [match, setMatch] = useState<AiCharacter | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<string>(ALL);
  const [gender, setGenderFilter] = useState<'ALL' | 'FEMALE' | 'MALE'>('ALL');
  const [style, setStyle] = useState<'ALL' | 'REALISTIC' | 'ILLUSTRATED'>('ALL');
  const [worldF, setWorldF] = useState<string>(ALL);
  const [focused, setFocused] = useState(false);
  // 첫 진입 취향 화면의 '분위기' 칩 → ?style= / ?world= 로 필터를 열어 준다.
  useEffect(() => { setGenderFilter('ALL'); }, [audience.mode]);
  const params = useLocalSearchParams<{ style?: string; world?: string }>();
  useEffect(() => {
    if (params.style === 'REALISTIC' || params.style === 'ILLUSTRATED') { setStyle(params.style); setMode('browse'); }
    if (params.world && worlds.some((w) => w.id === params.world)) { setWorldF(params.world); setMode('browse'); }
  }, [params.style, params.world, worlds]);
  const ko = locale === 'ko';
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;
  // PC 웹은 본문이 넓어 3~5열, 모바일은 2열
  const { wide, contentWidth } = useLayout();
  const listMax = wide ? WIDE_MAX : MAX;
  const avail = Math.min(wide ? contentWidth : width, listMax) - PAD * 2;
  const cols = wide ? Math.max(3, Math.min(5, Math.floor((avail + GAP) / (WIDE_CARD + GAP)))) : 2;
  const cardW = (avail - GAP * (cols - 1)) / cols;
  const copy = pick(locale, { ar: {
    eyebrow: 'الليلة في JUSTU', hero: 'محادثة جديدة.\nإحساس بالألفة.', heroBody: 'اقرأ ملفاتهم، ثم ابدأ محادثة. كل الشخصيات خيالية ومُنشأة بالذكاء الاصطناعي.',
    search: 'ابحث بالاسم أو المهنة أو الاهتمام', all: 'الكل', gAll: 'الكل', gF: 'نساء', gM: 'رجال', gLabel: 'تصفية حسب جنس الشخصية', continue: 'تابع المحادثة', chat: 'محادثة', profile: 'الملف', video: 'فيديو', play: 'تشغيل الفيديو',
    loading: 'جارٍ العثور على الشخصيات', error: 'تعذّر تحميل الاكتشاف', retry: 'إعادة المحاولة',
    empty: 'لا توجد شخصيات جديدة الآن', emptyBody: 'الشخصيات التي اخترتها بإعجاب أو تخطٍّ لا تظهر هنا مجددًا. محادثاتك متاحة في المحادثات.',
    noMatch: 'لا توجد نتائج', noMatchBody: 'جرّب كلمة أخرى أو امسح عوامل التصفية.', clear: 'مسح البحث', chats: 'افتح المحادثات', clearSearch: 'مسح',
    section: (f: string | null, g: string) => (f ? `اهتمام: ${f}` : g === 'FEMALE' ? 'نساء' : g === 'MALE' ? 'رجال' : 'كل الشخصيات'),
    signin: 'تسجيل الدخول', welcome: 'جرّب بدون تسجيل', welcomeBody: 'جرّب محادثة شخصية خيالية بالذكاء الاصطناعي الآن، وسجّل لاحقًا.', count: (n: number) => `${n}`,
  }, ko: {
    eyebrow: '오늘 밤의 JUSTU', hero: '새로운 대화.\n익숙한 설렘.', heroBody: '어떤 사람인지 읽어 보고 먼저 인사해 보세요. 모든 캐릭터는 AI가 만든 가상 인물이에요.',
    search: '이름, 직업, 관심사로 검색', all: '전체', gAll: '전체', gF: '여성', gM: '남성', gLabel: '캐릭터 성별로 필터', continue: '이어서 대화', chat: '채팅', profile: '프로필', video: '영상', play: '영상 재생',
    loading: '캐릭터를 찾고 있어요', error: '발견 화면을 불러오지 못했어요', retry: '다시 시도',
    empty: '지금은 새로운 캐릭터가 없어요', emptyBody: '좋아요하거나 넘긴 캐릭터는 여기에 다시 나오지 않아요. 나눈 대화는 채팅에 그대로 있어요.',
    noMatch: '검색 결과가 없어요', noMatchBody: '다른 단어로 검색하거나 필터를 지워 보세요.', clear: '검색 지우기', chats: '채팅 열기', clearSearch: '지우기',
    section: (f: string | null, g: string) => (f ? f : g === 'FEMALE' ? '여성' : g === 'MALE' ? '남성' : '모든 캐릭터'),
    signin: '로그인', welcome: '가입 없이 체험해 보세요', welcomeBody: 'AI 가상 캐릭터와 지금 바로 대화해 보세요. 가입은 나중에 해도 돼요.', count: (n: number) => `${n}`,
  }, ja: {
    eyebrow: '今夜のJUSTU', hero: '新しい会話。\nなじみのときめき。', heroBody: 'どんな人か読んでから、声をかけてみよう。キャラクターはすべてAIが作った架空の人物です。',
    search: '名前・職業・趣味で検索', all: 'すべて', gAll: 'すべて', gF: '女性', gM: '男性', gLabel: 'キャラクターの性別で絞り込み', continue: '会話の続き', chat: 'チャット', profile: 'プロフィール', video: '動画', play: '動画を再生',
    loading: 'キャラクターを探しています', error: '「見つける」画面を読み込めませんでした', retry: '再試行',
    empty: '今は新しいキャラクターがいません', emptyBody: 'いいね・スキップしたキャラクターはここに再表示されません。会話はチャットにそのまま残っています。',
    noMatch: '検索結果がありません', noMatchBody: '別のキーワードで検索するか、絞り込みを解除してみてください。', clear: '検索をクリア', chats: 'チャットを開く', clearSearch: 'クリア',
    section: (f: string | null, g: string) => (f ? f : g === 'FEMALE' ? '女性' : g === 'MALE' ? '男性' : 'すべてのキャラクター'),
    signin: 'ログイン', welcome: '登録なしで体験しよう', welcomeBody: 'AIの架空キャラクターと今すぐ話してみよう。登録はあとからでOK。', count: (n: number) => `${n}`,
  }, zh: {
    eyebrow: '今夜的 JUSTU', hero: '全新的对话，\n熟悉的心动。', heroBody: '先看看 TA 是怎样的人，再打个招呼吧。所有角色均为 AI 生成的虚构人物。',
    search: '搜索名字、职业或兴趣', all: '全部', gAll: '全部', gF: '女生', gM: '男生', gLabel: '按角色性别筛选', continue: '继续聊天', chat: '聊天', profile: '资料', video: '视频', play: '播放视频',
    loading: '正在寻找角色', error: '「发现」页加载失败', retry: '重试',
    empty: '暂时没有新角色了', emptyBody: '喜欢或跳过的角色不会再出现在这里。聊过的对话都保存在「聊天」里。',
    noMatch: '没有搜索结果', noMatchBody: '换个关键词试试，或清除筛选条件。', clear: '清除搜索', chats: '打开聊天', clearSearch: '清除',
    section: (f: string | null, g: string) => (f ? f : g === 'FEMALE' ? '女生' : g === 'MALE' ? '男生' : '全部角色'),
    signin: '登录', welcome: '免注册体验', welcomeBody: '现在就和 AI 虚构角色聊聊吧，注册可以稍后再说。', count: (n: number) => `${n}`,
  }, en: {
    eyebrow: 'Tonight on JUSTU', hero: 'A new conversation.\nA familiar feeling.', heroBody: 'Read who they are, then say hello. Every character is fictional and AI-generated.',
    search: 'Search name, work or interest', all: 'All', gAll: 'All', gF: 'Women', gM: 'Men', gLabel: 'Filter by character gender', continue: 'Continue', chat: 'Chat', profile: 'Profile', video: 'Video', play: 'Play video',
    loading: 'Finding characters', error: 'Discovery could not load', retry: 'Try again',
    empty: 'No new characters right now', emptyBody: 'Characters you’ve liked or passed don’t reappear here. Your conversations stay in Chats.',
    noMatch: 'No matches', noMatchBody: 'Try another word or clear the filters.', clear: 'Clear search', chats: 'Open Chats', clearSearch: 'Clear',
    section: (f: string | null, g: string) => (f ? f : g === 'FEMALE' ? 'Women' : g === 'MALE' ? 'Men' : 'All characters'),
    signin: 'Sign in', welcome: 'Try it without signing up', welcomeBody: 'Try a fictional AI character now. Sign up later.', count: (n: number) => `${n}`,
  } });

  const characters = useMemo(() => charactersForAudience(discovery.data ?? [], audience.mode), [discovery.data, audience.mode]);
  // 배너 그림: 어드민이 고른 캐릭터 (Him / Her / 선택 전). 목록에서 찾지 못하면 기본 그림.
  const heroArt = useMemo(() => {
    const fallback = audience.mode === 'FOR_HER' ? ['lucien'] : audience.mode === 'FOR_HIM' ? ['yuna'] : ['yuna', 'lucien'];
    const ids = audience.mode === 'FOR_HER' ? content.home.heroCharacters.forHer : audience.mode === 'FOR_HIM' ? content.home.heroCharacters.forHim : content.home.heroCharacters.all;
    const all = discovery.data ?? [];
    const picked = ids.map((id) => all.find((c) => c.id === id)).filter((c): c is AiCharacter => !!c)
      .map((c) => ({ key: c.id, uri: characterImageUri(c), source: portraitSource(c.portrait, 'avatar') }))
      .filter((a) => a.uri || a.source);
    return picked.length ? picked : fallback.map((k) => ({ key: k, uri: undefined as string | undefined, source: portraitSource(k, 'avatar') }));
  }, [audience.mode, content.home.heroCharacters, discovery.data]);
  const heroEyebrow = pickText(content.home.eyebrow, locale);
  const heroTitle = pickText(content.home.title, locale);
  const heroSubtitle = pickText(content.home.subtitle, locale);
  // Display copy per locale. Filters and search use it; the list itself keeps the raw objects.
  const shown = useMemo(() => new Map(characters.map((c) => [c.id, localizeCharacter(c, locale)])), [characters, locale]);
  const facets = useMemo(() => {
    const counts = new Map<string, number>();
    characters.forEach((c) => (shown.get(c.id) ?? c).interests.forEach((i) => counts.set(i, (counts.get(i) ?? 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);
  }, [characters, shown]);
  const activeFilter = filter !== ALL && facets.includes(filter) ? filter : ALL;
  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return characters.filter((c) => {
      const lc = shown.get(c.id) ?? c;
      if (gender !== 'ALL' && c.gender !== gender) return false;
      if (activeFilter !== ALL && !lc.interests.includes(activeFilter)) return false;
      if (style !== 'ALL' && (c.visualStyle ?? 'REALISTIC') !== style) return false;
      if (worldF !== ALL && c.worldId !== worldF) return false;
      if (!q) return true;
      const w = findWorld(c.worldId);
      const wf = w ? [w.name, w.genre, w.ar.name, w.ar.genre, ...(w.ko ? [w.ko.name, w.ko.genre] : []), ...(w.ja ? [w.ja.name, w.ja.genre] : []), ...(w.zh ? [w.zh.name, w.zh.genre] : [])] : [];
      const lf = lc === c ? [] : [lc.name, lc.bio, lc.occupation, lc.city, ...lc.interests];
      return [c.name, c.bio, c.occupation, c.city, ...c.interests, ...lf, ...wf].some((f) => f.toLocaleLowerCase().includes(q));
    });
  }, [characters, shown, query, activeFilter, gender, style, worldF, findWorld]);
  const filtersActive = !!query || activeFilter !== ALL || gender !== 'ALL' || style !== 'ALL' || worldF !== ALL;
  const resetAll = () => { setQuery(''); setFilter(ALL); setGenderFilter('ALL'); setStyle('ALL'); setWorldF(ALL); };
  const worldCount = (id: string) => characters.filter((c) => c.worldId === id).length;

  // 필터 시트 (그림체 · 세계관 · 관심사)
  const [sheet, setSheet] = useState(false);
  const [allInterests, setAllInterests] = useState(false);
  const fCopy = pick(locale, {
    ar: { more: (n: number) => `+${n} المزيد`, less: 'أقل', title: 'التصفية', style: 'الأسلوب', world: 'العالم', interests: 'الاهتمامات', any: 'الكل', realistic: 'واقعي', illustrated: 'مرسوم', reset: 'إعادة ضبط', show: (n: number) => `عرض ${n}`, remove: 'إزالة', close: 'إغلاق' },
    ko: { more: (n: number) => `${n}개 더 보기`, less: '접기', title: '필터', style: '그림체', world: '세계관', interests: '관심사', any: '전체', realistic: '실사', illustrated: '일러스트', reset: '초기화', show: (n: number) => `${n}명 보기`, remove: '필터 해제', close: '닫기' },
    ja: { more: (n: number) => `あと${n}件`, less: '閉じる', title: '絞り込み', style: '画風', world: '世界観', interests: '趣味', any: 'すべて', realistic: 'リアル', illustrated: 'イラスト', reset: 'リセット', show: (n: number) => `${n}人を表示`, remove: '絞り込みを解除', close: '閉じる' },
    zh: { more: (n: number) => `还有 ${n} 个`, less: '收起', title: '筛选', style: '画风', world: '世界观', interests: '兴趣', any: '全部', realistic: '写实', illustrated: '插画', reset: '重置', show: (n: number) => `查看 ${n} 位`, remove: '取消筛选', close: '关闭' },
    en: { more: (n: number) => `${n} more`, less: 'Show less', title: 'Filters', style: 'Art style', world: 'World', interests: 'Interests', any: 'Any', realistic: 'Realistic', illustrated: 'Illustrated', reset: 'Reset', show: (n: number) => `Show ${n}`, remove: 'Remove filter', close: 'Close' },
  });
  const sheetCount = (style !== 'ALL' ? 1 : 0) + (worldF !== ALL ? 1 : 0) + (activeFilter !== ALL ? 1 : 0);
  const activeWorld = worldF !== ALL ? findWorld(worldF) : undefined;
  const activePills = [
    ...(style !== 'ALL' ? [{ key: 'style', label: style === 'REALISTIC' ? fCopy.realistic : fCopy.illustrated, clear: () => setStyle('ALL') }] : []),
    ...(activeWorld ? [{ key: 'world', label: worldCopy(activeWorld, locale).name, clear: () => setWorldF(ALL) }] : []),
    ...(activeFilter !== ALL ? [{ key: 'interest', label: activeFilter, clear: () => setFilter(ALL) }] : []),
  ];
  const filterSheet = (
    <Modal visible={sheet} transparent animationType="fade" onRequestClose={() => setSheet(false)}>
      <Pressable accessibilityRole="button" accessibilityLabel={fCopy.close} onPress={() => setSheet(false)} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }]} />
      <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <View testID="filter-sheet" style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.glassLine, paddingBottom: Math.max(insets.bottom, 14) }]}>
          <View style={[styles.sheetGrab, { backgroundColor: colors.glassLine }]} />
          <View style={[row, { alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }]}>
            <Text style={{ color: colors.foreground, fontSize: 17, fontWeight: W.bold }}>{fCopy.title}</Text>
            <Pressable testID="filter-sheet-close" accessibilityRole="button" accessibilityLabel={fCopy.close} onPress={() => setSheet(false)} hitSlop={10}>
              <Ionicons name="close" size={22} color={colors.mutedForeground} />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: height * 0.55 }} showsVerticalScrollIndicator={false}>
            <Text style={[styles.sheetLabel, { color: colors.mutedForeground, textAlign: ta }]}>{fCopy.style}</Text>
            <View style={[styles.wrap, row]}>
              {([['ALL', 'all', fCopy.any], ['REALISTIC', 'realistic', fCopy.realistic], ['ILLUSTRATED', 'illustrated', fCopy.illustrated]] as const).map(([v, k, l]) => (
                <Chip key={k} testID={`style-filter-${k}`} label={`${l} ${v === 'ALL' ? characters.length : characters.filter((c) => (c.visualStyle ?? 'REALISTIC') === v).length}`} selected={style === v} onPress={() => { tap(); setStyle(v); }} />
              ))}
            </View>
            <Text style={[styles.sheetLabel, { color: colors.mutedForeground, textAlign: ta }]}>{fCopy.world}</Text>
            <View style={[styles.wrap, row]}>
              <Chip testID="world-filter-all" label={fCopy.any} selected={worldF === ALL} onPress={() => { tap(); setWorldF(ALL); }} />
              {worlds.map((w) => <Chip key={w.id} testID={`world-filter-${w.id}`} label={`${worldCopy(w, locale).name} ${worldCount(w.id)}`} selected={worldF === w.id} onPress={() => { tap(); setWorldF(worldF === w.id ? ALL : w.id); }} />)}
            </View>
            {facets.length > 0 && (
              <>
                <Text style={[styles.sheetLabel, { color: colors.mutedForeground, textAlign: ta }]}>{fCopy.interests}</Text>
                <View style={[styles.wrap, row]}>
                  <Chip testID="filter-all" label={fCopy.any} selected={activeFilter === ALL} onPress={() => { tap(); setFilter(ALL); }} />
                  {(allInterests ? facets : facets.slice(0, TOP_INTERESTS).concat(activeFilter !== ALL && facets.indexOf(activeFilter) >= TOP_INTERESTS ? [activeFilter] : [])).map((f) => <Chip key={f} testID={`filter-${f}`} label={f} selected={activeFilter === f} onPress={() => { tap(); setFilter(activeFilter === f ? ALL : f); }} />)}
                  {facets.length > TOP_INTERESTS && (
                    <Pressable testID="filter-more" accessibilityRole="button" onPress={() => setAllInterests((v) => !v)} hitSlop={6} style={[styles.pill, row, { borderColor: 'transparent', height: 36 }]}>
                      <Text style={{ color: colors.primary, fontWeight: W.semibold, fontSize: 13.5 }}>{allInterests ? fCopy.less : fCopy.more(facets.length - TOP_INTERESTS)}</Text>
                      <Ionicons name={allInterests ? 'chevron-up' : 'chevron-down'} size={14} color={colors.primary} />
                    </Pressable>
                  )}
                </View>
              </>
            )}
          </ScrollView>
          <View style={[row, { gap: 10, marginTop: 14 }]}>
            <Pressable testID="filter-sheet-reset" accessibilityRole="button" disabled={!sheetCount} onPress={() => { tap(); setStyle('ALL'); setWorldF(ALL); setFilter(ALL); }} style={[styles.sheetBtn, { flex: 1, borderWidth: 1, borderColor: colors.glassLine, opacity: sheetCount ? 1 : 0.45 }]}>
              <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 15 }}>{fCopy.reset}</Text>
            </Pressable>
            <Pressable testID="filter-sheet-apply" accessibilityRole="button" onPress={() => setSheet(false)} style={({ pressed }) => [styles.sheetBtn, { flex: 2, backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}>
              <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold, fontSize: 15 }}>{fCopy.show(visible.length)}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );

  const modeLabels = pick(locale, { ar: { swipe: 'اكتشف', browse: 'تصفّح' }, ko: { swipe: '스와이프', browse: '둘러보기' }, ja: { swipe: 'スワイプ', browse: '一覧' }, zh: { swipe: '滑卡', browse: '浏览' }, en: { swipe: 'Swipe', browse: 'Browse' } });
  const modeToggle = (
    <View accessibilityRole="tablist" style={[styles.modeToggle, { backgroundColor: colors.glass, borderColor: colors.glassLine }, row]}>
      {(['swipe', 'browse'] as const).map((m) => (
        <Pressable key={m} testID={`discover-mode-${m}`} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} onPress={() => { tap(); setMode(m); }} style={[styles.modeBtn, mode === m && { backgroundColor: colors.primarySoft }]}>
          <Ionicons name={m === 'swipe' ? 'albums-outline' : 'grid-outline'} size={14} color={mode === m ? colors.primary : colors.mutedForeground} />
          <Text style={{ color: mode === m ? colors.primary : colors.mutedForeground, fontWeight: W.semibold, fontSize: 12.5 }}>{modeLabels[m]}</Text>
        </Pressable>
      ))}
    </View>
  );
  // 가입 버튼은 Account 탭에만 둔다. 첫 화면에서는 바로 카드부터 보여 준다.
  const topBar = (
    <View style={[styles.topRow, row]}>
      {wide ? <View style={{ width: 28 }} /> : <Brand compact />}
      <AudienceToggle compact={width < 400} />
      {content.features.swipe ? modeToggle : null}
    </View>
  );

  const header = (
    <View>
      {topBar}
      {(audience.error || audience.saving) && (
        <Animated.View entering={FadeIn.duration(200)} style={[styles.audienceNote, row, { borderColor: audience.error ? colors.destructive : colors.primaryLine }]}>
          <Text accessibilityRole={audience.error ? 'alert' : undefined} accessibilityLiveRegion="polite" style={{ flex: 1, color: audience.error ? colors.destructive : colors.mutedForeground, fontSize: 12, textAlign: ta }}>
            {audience.saving ? pick(locale, { ar: 'جارٍ حفظ وضع المحتوى…', ko: '콘텐츠 모드를 저장하는 중…', ja: 'コンテンツモードを保存中…', zh: '正在保存内容模式…', en: 'Saving content mode…' }) : audience.error}
          </Text>
          {audience.error && !audience.saving && (
            <Pressable testID="audience-retry" accessibilityRole="button" accessibilityLabel={pick(locale, { ar: 'إعادة محاولة وضع المحتوى', ko: '콘텐츠 모드 다시 시도', ja: 'コンテンツモードを再試行', zh: '重试内容模式', en: 'Retry content mode' })} disabled={audience.loading} onPress={() => { audience.retry().catch(() => undefined); }} hitSlop={8}>
              <Text style={{ color: colors.primary, fontWeight: W.semibold, fontSize: 12 }}>{copy.retry}</Text>
            </Pressable>
          )}
        </Animated.View>
      )}

      <NoticeStrip />
      <View style={[styles.hero, { backgroundColor: colors.card }]}>
        {/* 배너 그림: 선택한 Him/Her 에 맞춘 대표 캐릭터 (오른쪽), 선택 전에는 둘 다 */}
        {heroArt.map(({ key, uri, source }, i) => (
          <Image key={key} testID={`hero-art-${key}`} source={uri ? { uri } : source} contentFit="cover" contentPosition={{ left: '50%', top: '18%' }} transition={250}
            style={[styles.heroArt, { width: `${heroArt.length > 1 ? 30 : 52}%` }, isRTL ? { left: `${i * 30}%` } : { right: `${i * 30}%` }]} />
        ))}
        <LinearGradient
          pointerEvents="none"
          colors={[colors.scrim, colors.scrimMid, colors.scrimClear]}
          locations={[0, 0.55, 1]}
          start={{ x: isRTL ? 1 : 0, y: 0.5 }}
          end={{ x: isRTL ? 0 : 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.heroBody} testID={!user ? 'guest-welcome' : undefined}>
          <Text style={{ color: colors.primary, fontWeight: W.semibold, fontSize: 12, textAlign: ta }}>{heroEyebrow ?? (user ? copy.eyebrow : copy.welcome)}</Text>
          <Text numberOfLines={2} style={[styles.heroTitle, { color: colors.onImage, textAlign: ta }]}>{heroTitle ?? copy.hero.replace('\n', ' ')}</Text>
          <Text numberOfLines={2} style={{ color: colors.onImageMuted, fontSize: 12.5, lineHeight: 17, marginTop: 4, maxWidth: 260, textAlign: ta, alignSelf: isRTL ? 'flex-end' : 'flex-start' }}>{heroSubtitle ?? (user ? copy.heroBody : copy.welcomeBody)}</Text>
        </View>
      </View>

      <ShortsStrip />

      {chat.threads.length > 0 && (
        <View style={{ marginTop: 14 }}>
          <Text style={[styles.section, { color: colors.foreground, textAlign: ta }]}>{copy.continue}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.recentRow, row]}>
            {chat.threads.map((t) => {
              const last = t.turns[t.turns.length - 1];
              const tName = ko ? (t.character.ko?.name ?? t.character.name) : locale === 'ja' ? (t.character.ja?.name ?? t.character.name) : locale === 'zh' ? (t.character.zh?.name ?? t.character.name) : locale === 'ar' ? (t.character.ar?.name ?? t.character.name) : t.character.name;
              const pending = t.status === 'pending';
              return (
                <Pressable key={t.character.id} testID={`recent-chat-${t.character.id}`} accessibilityRole="button" accessibilityLabel={`${copy.continue}, ${tName}`} onPress={() => router.push(`/chat/${t.character.id}`)} style={({ pressed }) => [styles.recentCard, { backgroundColor: colors.card, borderColor: colors.glassLine, transform: [{ scale: pressed ? 0.97 : 1 }] }, row]}>
                  <Avatar portrait={t.character.portrait} name={tName} size={40} ring={pending} uri={characterImageUri(t.character.custom ?? t.character)} />
                  <View style={{ width: 148 }}>
                    <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 14, textAlign: ta }}>{tName}</Text>
                    <Text numberOfLines={1} style={{ color: colors.mutedForeground, fontSize: 12.5, marginTop: 1, textAlign: ta }} {...langProps(last?.content)}>{last?.content}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      <StudioBanner />

      {/* 검색 + 필터 버튼 한 줄. 그림체·세계관·관심사는 필터 시트로 옮겨 화면을 가볍게 유지한다. */}
      <View style={[row, { gap: 8, marginTop: 14, alignItems: 'center' }]}>
        <View style={[styles.search, { flex: 1, backgroundColor: colors.glass, borderColor: focused ? colors.primaryLine : colors.glassLine }, row]}>
          <Ionicons name="search" size={17} color={focused ? colors.primary : colors.mutedForeground} />
          <TextInput testID="discover-search" value={query} onChangeText={setQuery} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} placeholder={copy.search} placeholderTextColor={colors.mutedForeground} accessibilityLabel={copy.search} autoCorrect={false} returnKeyType="search" selectionColor={colors.primary} style={[styles.searchInput, { color: colors.foreground, textAlign: ta }]} />
          {query.length > 0 && (
            <Pressable testID="discover-search-clear" accessibilityRole="button" accessibilityLabel={copy.clearSearch} onPress={() => setQuery('')} hitSlop={10}>
              <Ionicons name="close-circle" size={18} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>
        {!!characters.length && (
          <Pressable testID="discover-filters" accessibilityRole="button" accessibilityLabel={fCopy.title} onPress={() => { tap(); setSheet(true); }} style={({ pressed }) => [styles.filterBtn, { backgroundColor: sheetCount ? colors.primarySoft : colors.glass, borderColor: sheetCount ? colors.primaryLine : colors.glassLine, transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
            <Ionicons name="options-outline" size={19} color={sheetCount ? colors.primary : colors.foreground} />
            {sheetCount > 0 && (
              <View style={[styles.badge, { backgroundColor: colors.primary, borderColor: colors.background }]}>
                <Text style={{ color: colors.primaryForeground, fontSize: 10.5, fontWeight: W.bold }}>{sheetCount}</Text>
              </View>
            )}
          </Pressable>
        )}
      </View>
      {/* Him/Her 를 고르면 이미 한쪽 성별만 보이므로 전체/여성/남성 탭은 숨긴다. */}
      {!!characters.length && !audience.mode && (
        <View accessibilityRole="tablist" accessibilityLabel={copy.gLabel} style={[styles.segment, row, { backgroundColor: colors.glass, borderColor: colors.glassLine }]}>
          {([['ALL', 'all', copy.gAll], ['FEMALE', 'female', copy.gF], ['MALE', 'male', copy.gM]] as const).map(([v, k, l]) => {
            const on = gender === v;
            const n = v === 'ALL' ? characters.length : characters.filter((c) => c.gender === v).length;
            return (
              <Pressable key={k} testID={`gender-filter-${k}`} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { tap(); setGenderFilter(v); }} style={[styles.segmentBtn, row, on && { backgroundColor: colors.primarySoft }]}>
                <Text style={{ color: on ? colors.accent : colors.secondaryForeground, fontWeight: on ? W.semibold : W.medium, fontSize: 13.5 }}>{l}</Text>
                <Text style={{ color: on ? colors.primary : colors.mutedForeground, fontSize: 12 }}>{n}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {sheetCount > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, row]}>
          {activePills.map((p) => (
            <Pressable key={p.key} testID={`active-filter-${p.key}`} accessibilityRole="button" accessibilityLabel={`${fCopy.remove}: ${p.label}`} onPress={() => { tap(); p.clear(); }} style={({ pressed }) => [styles.pill, row, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine, transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
              <Text numberOfLines={1} style={{ color: colors.accent, fontWeight: W.semibold, fontSize: 12.5 }}>{p.label}</Text>
              <Ionicons name="close" size={13} color={colors.accent} />
            </Pressable>
          ))}
        </ScrollView>
      )}
      <View style={{ marginTop: 14 }}>
        <View style={[row, { justifyContent: 'space-between', alignItems: 'baseline' }]}>
          <Text style={[styles.sectionSm, { color: colors.foreground, textAlign: ta }]}>{pick(locale, { ar: 'عوالم JUSTU', ko: 'JUSTU 세계관', ja: 'JUSTUの世界', zh: 'JUSTU 世界观', en: 'JUSTU worlds' })}</Text>
          <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{pick(locale, { ar: 'قصص أصلية', ko: '오리지널 스토리', ja: 'オリジナルストーリー', zh: '原创故事', en: 'Original stories' })}</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.recentRow, row]}>
          {worlds.map((w, i) => {
            const t = worldCopy(w, locale);
            const n = worldCount(w.id);
            return (
              <Animated.View key={w.id} entering={FadeIn.delay(i * 70).duration(380)}>
                <Pressable testID={`world-card-${w.id}`} accessibilityRole="button" accessibilityLabel={`${t.name}, ${t.genre}`} onPress={() => router.push(`/world/${w.id}`)} style={({ pressed }) => [styles.worldCard, { backgroundColor: colors.card, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
                  <WorldCover world={w} />
                  <Shade />
                  <View style={{ position: 'absolute', left: 12, right: 12, bottom: 10 }}>
                    <Text numberOfLines={1} style={{ color: colors.onImage, fontSize: 13.5, fontWeight: W.semibold, textAlign: ta }}>{t.name}</Text>
                    <Text numberOfLines={1} style={{ color: colors.onImageMuted, fontSize: 11.5, marginTop: 1, textAlign: ta }}>{`${t.genre} · ${n}`}</Text>
                  </View>
                </Pressable>
              </Animated.View>
            );
          })}
        </ScrollView>
      </View>
      {!!characters.length && (
        <View style={[styles.gridHead, row]}>
          <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 17 }}>{copy.section(activeFilter === ALL ? null : activeFilter, gender)}</Text>
          <View style={[row, { alignItems: 'baseline', gap: 12 }]}>
            {filtersActive && (
              <Pressable testID="discover-reset-filters" accessibilityRole="button" accessibilityLabel={pick(locale, { ar: 'إعادة ضبط الكل', ko: '필터 모두 초기화', ja: '絞り込みをすべてリセット', zh: '重置所有筛选', en: 'Reset all filters' })} onPress={() => { tap(); resetAll(); }} hitSlop={8}>
                <Text style={{ color: colors.primary, fontSize: 12.5, fontWeight: W.semibold }}>{pick(locale, { ar: 'إعادة ضبط', ko: '초기화', ja: 'リセット', zh: '重置', en: 'Reset' })}</Text>
              </Pressable>
            )}
            <Text style={{ color: colors.mutedForeground, fontSize: 12.5 }}>{visible.length === characters.length ? copy.count(characters.length) : `${visible.length} / ${characters.length}`}</Text>
          </View>
        </View>
      )}
    </View>
  );

  let body: React.ReactNode = null;
  if (discovery.isPending) {
    body = (
      <View accessibilityLabel={copy.loading} style={[styles.skelGrid, row]}>
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} style={{ width: cardW, height: cardW * 1.42, borderRadius: 18 }} />)}
      </View>
    );
  } else if (discovery.isError) {
    body = <StatePanel icon={<Ionicons name="cloud-offline-outline" size={22} color={colors.primary} />} title={copy.error} body={(discovery.error as Error)?.message || copy.retry} action={copy.retry} onAction={() => void discovery.refetch()} testID="discovery-retry" />;
  } else if (characters.length === 0) {
    body = <StatePanel icon={<Ionicons name="moon-outline" size={22} color={colors.primary} />} title={copy.empty} body={copy.emptyBody} action={chat.threads.length ? copy.chats : copy.retry} onAction={() => (chat.threads.length ? router.navigate('/chats') : void discovery.refetch())} testID="discovery-empty-action" />;
  } else if (visible.length === 0) {
    body = <StatePanel icon={<Ionicons name="search-outline" size={22} color={colors.primary} />} title={copy.noMatch} body={copy.noMatchBody} action={copy.clear} onAction={resetAll} testID="discover-clear" />;
  }

  if (mode === 'swipe') {
    const deckList = characters.filter((c) => !deck.decided.has(c.id));
    const cardW = Math.min(width - PAD * 2, 440);
    // 상단 바 + 버튼줄 + 하단 탭을 뺀 높이 안에 카드를 맞춘다.
    const cardH = Math.max(340, Math.min(cardW * 1.5, height - topInset - 64 - 90 - (Platform.OS === 'web' ? 70 + insets.bottom : 64 + insets.bottom) - 16));
    const swipeCopy = pick(locale, {
      ar: { doneTitle: 'شاهدت الجميع الآن', doneBody: 'محادثاتك مع من أعجبوك في المحادثات. يمكنك أيضًا تصفّح كل الشخصيات.', browse: 'تصفّح الكل', again: 'ابدأ من جديد', chats: 'افتح المحادثات' },
      ko: { doneTitle: '지금은 모두 둘러봤어요', doneBody: '매치된 캐릭터들이 채팅에서 기다리고 있어요. 전체 캐릭터를 둘러볼 수도 있어요.', browse: '전체 둘러보기', again: '처음부터 다시', chats: '채팅 열기' },
      ja: { doneTitle: '今はみんな見終わりました', doneBody: 'マッチしたキャラクターがチャットで待っています。全キャラクターを一覧で見ることもできます。', browse: '全員を見る', again: '最初からもう一度', chats: 'チャットを開く' },
      zh: { doneTitle: '暂时全部看完啦', doneBody: '配对成功的角色正在「聊天」里等你，你也可以浏览全部角色。', browse: '浏览全部', again: '从头再来', chats: '打开聊天' },
      en: { doneTitle: 'You’ve seen everyone for now', doneBody: 'Your matches are waiting in Chats. You can also browse every character.', browse: 'Browse all', again: 'Start over', chats: 'Open Chats' },
    });
    let deckBody: React.ReactNode;
    if (discovery.isPending || !deck.ready) {
      deckBody = <Skeleton style={{ width: cardW, height: cardH, borderRadius: 22, alignSelf: 'center' }} />;
    } else if (discovery.isError) {
      deckBody = <StatePanel icon={<Ionicons name="cloud-offline-outline" size={22} color={colors.primary} />} title={copy.error} body={(discovery.error as Error)?.message || copy.retry} action={copy.retry} onAction={() => void discovery.refetch()} testID="discovery-retry" />;
    } else if (deckList.length === 0) {
      deckBody = (
        <View style={{ gap: 10 }}>
          <StatePanel icon={<Ionicons name="sparkles-outline" size={22} color={colors.primary} />} title={swipeCopy.doneTitle} body={swipeCopy.doneBody} action={chat.threads.length ? swipeCopy.chats : swipeCopy.browse} onAction={() => (chat.threads.length ? router.navigate('/chats') : setMode('browse'))} testID="deck-empty" />
          {!user && (
            <Pressable testID="deck-reset" accessibilityRole="button" onPress={deck.reset} style={{ alignSelf: 'center', padding: 8 }}>
              <Text style={{ color: colors.mutedForeground, fontWeight: W.semibold }}>{swipeCopy.again}</Text>
            </Pressable>
          )}
        </View>
      );
    } else {
      deckBody = (
        <SwipeDeck
          characters={deckList}
          width={cardW}
          height={cardH}
          onOpenProfile={(c) => router.push(`/profile/${c.id}`)}
          onPlayVideo={(c) => router.push(`/profile/${c.id}?play=1`)}
          onDecide={(c, action) => {
            deck.record(c.id, action);
            if (action !== 'PASS') {
              chat.ensureThread(c); // 매치되면 Chats에 바로 생기고 캐릭터가 먼저 인사한다.
              setMatch(c);
            }
          }}
        />
      );
    }
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
        <StatusBar style="light" />
        <View style={[styles.list, { flex: 1, paddingBottom: 8 }]}>
          {topBar}
          <View style={{ flex: 1, justifyContent: 'center' }}>{deckBody}</View>
        </View>
        {match && (
          <MatchOverlay
            character={match}
            onChat={() => { const id = match.id; setMatch(null); router.push(`/chat/${id}`); }}
            onClose={() => setMatch(null)}
          />
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      <FlatList
        key={`grid-${cols}`}
        data={body ? [] : visible}
        keyExtractor={(c) => c.id}
        numColumns={cols}
        columnWrapperStyle={[{ gap: GAP }, isRTL && { flexDirection: 'row-reverse' }]}
        ListHeaderComponent={header}
        ListEmptyComponent={body ? <View>{body}</View> : undefined}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.list, { maxWidth: listMax }]}
        ItemSeparatorComponent={() => <View style={{ height: GAP }} />}
        renderItem={({ item, index }) => (
          <CharacterCard
            character={item}
            index={index}
            width={cardW}
            hasChat={!!chat.getThread(item.id)?.turns.length}
            onProfile={() => router.push(`/profile/${item.id}`)}
            onChat={() => router.push(`/chat/${item.id}`)}
            labels={{ chat: copy.chat, profile: copy.profile, resume: copy.continue, video: copy.video, play: copy.play }}
          />
        )}
      />
      {filterSheet}
    </View>
  );
}

function CharacterCard({ character: raw, index, width, hasChat, onProfile, onChat, labels }: {
  character: AiCharacter; index: number; width: number; hasChat: boolean; onProfile: () => void; onChat: () => void; labels: { chat: string; profile: string; resume: string; video: string; play: string };
}) {
  const colors = useColors();
  const { isRTL, locale } = useLocale();
  const c = localizeCharacter(raw, locale);
  const ta = isRTL ? 'right' as const : 'left' as const;
  const [pressed, setPressed] = useState(false);
  const videoSrc = characterVideoSrc(raw);
  const hasVideo = useVideoAvailable(videoSrc);
  // 둘러보기 카드: 영상은 클립처럼 ▶ 만 보여 주고, 누르면 프로필로 가서 재생한다
  const router = useRouter();
  return (
    <Animated.View entering={FadeIn.delay(Math.min(index, 8) * 60).duration(420)} style={[styles.card, { width, height: width * 1.42, backgroundColor: colors.card, transform: [{ scale: pressed ? 0.975 : 1 }] }]}>
      <Pressable testID={`open-profile-${c.id}`} accessibilityRole="button" accessibilityLabel={`${labels.profile}, ${c.name}`} onPress={onProfile} onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)} style={StyleSheet.absoluteFill}>
        <Portrait portrait={c.portrait} name={c.name} uri={characterImageUri(raw)} />
        <Shade />
      </Pressable>
      {hasVideo ? (
        <>
          <View pointerEvents="none" style={[styles.clipBadge, isRTL ? { right: 10 } : { left: 10 }, { backgroundColor: colors.imageBadge, borderColor: colors.glassLine }]}>
            <Ionicons name="videocam" size={12} color={colors.onImage} />
            <Text style={{ color: colors.onImage, fontSize: 11, fontWeight: W.semibold }}>{labels.video}</Text>
          </View>
          <Pressable testID={`play-${c.id}`} accessibilityRole="button" accessibilityLabel={`${labels.play}, ${c.name}`} onPress={() => router.push(`/profile/${raw.id}?play=1`)} hitSlop={8}
            style={({ pressed: p }) => [styles.clipPlay, { left: width / 2 - 30, top: width * 1.42 * 0.38 - 30, backgroundColor: colors.imageBadge, borderColor: colors.glassLine, transform: [{ scale: p ? 0.9 : 1 }] }]}>
            <Ionicons name="play" size={28} color={colors.onImage} style={{ marginLeft: 3 }} />
          </Pressable>
        </>
      ) : null}
      <Pressable testID={`chat-${c.id}`} accessibilityRole="button" accessibilityLabel={`${hasChat ? labels.resume : labels.chat}, ${c.name}`} onPress={onChat} hitSlop={6} style={({ pressed: p }) => [styles.chatFab, isRTL ? { left: 10 } : { right: 10 }, { backgroundColor: hasChat ? colors.primary : colors.imageBadge, borderColor: hasChat ? colors.primary : colors.glassLine, transform: [{ scale: p ? 0.9 : 1 }] }]}>
        <Ionicons name={hasChat ? 'chatbubble-ellipses' : 'chatbubble-ellipses-outline'} size={16} color={colors.onImage} />
      </Pressable>
      <Pressable testID={`profile-${c.id}`} accessibilityRole="button" accessibilityLabel={`${labels.profile}, ${c.name}`} onPress={onProfile} onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)} style={styles.cardInfo}>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'baseline', gap: 6 }}>
          <Text numberOfLines={1} style={{ color: colors.onImage, fontWeight: W.semibold, fontSize: 17, flexShrink: 1 }}>{c.name}</Text>
          <Text style={{ color: colors.onImageMuted, fontSize: 14 }}>{c.age}</Text>
        </View>
        <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 12, fontWeight: W.medium, marginTop: 2, textAlign: ta }}>{c.occupation} · {c.city}</Text>
        <Text numberOfLines={2} style={{ color: colors.onImageMuted, fontSize: 12.5, lineHeight: 17, marginTop: 4, textAlign: ta }}>{c.bio}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  list: { paddingHorizontal: PAD, paddingTop: 4, paddingBottom: 28, width: '100%', maxWidth: MAX, alignSelf: 'center' },
  topRow: { height: 48, alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  audienceNote: { marginBottom: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', gap: 10 },
  heroArt: { position: 'absolute', top: 0, bottom: 0 },
  hero: { borderRadius: 18, overflow: 'hidden', minHeight: 116, marginTop: 2 },
  heroBody: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 16, paddingVertical: 14 },
  heroTitle: { fontSize: 18, lineHeight: 23, fontWeight: W.bold, letterSpacing: -0.4, marginTop: 6 },
  modeToggle: { borderWidth: 1, borderRadius: 17, padding: 3, gap: 2 },
  modeBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, height: 28, borderRadius: 14 },
  welcome: { marginTop: 14, borderWidth: 1, borderRadius: 18, padding: 14, gap: 10, alignItems: 'flex-start' },
  section: { fontSize: 15, fontWeight: W.semibold, marginBottom: 10 },
  recentRow: { gap: 10 },
  worldCard: { width: 140, height: 64, borderRadius: 14, overflow: 'hidden' },
  recentCard: { alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 18, paddingVertical: 9, paddingHorizontal: 10 },
  search: { height: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 15, alignItems: 'center', gap: 9 },
  filterBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 2, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center' },
  segment: { marginTop: 10, height: 38, borderWidth: 1, borderRadius: 19, padding: 3 },
  segmentBtn: { flex: 1, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 5 },
  pill: { alignItems: 'center', gap: 5, height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: 1 },
  wrap: { flexWrap: 'wrap', gap: 8 },
  sheet: { width: '100%', maxWidth: MAX, alignSelf: 'center', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, paddingHorizontal: 18, paddingTop: 8 },
  sheetGrab: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12 },
  sheetLabel: { fontSize: 12.5, fontWeight: W.semibold, marginTop: 14, marginBottom: 8 },
  sheetBtn: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  searchInput: { flex: 1, fontSize: 15, height: '100%' },
  chips: { gap: 8, paddingTop: 8, paddingBottom: 2, alignItems: 'center' },
  sectionSm: { fontSize: 13.5, fontWeight: W.semibold, marginBottom: 8 },
  gridHead: { alignItems: 'baseline', justifyContent: 'space-between', marginTop: 14, marginBottom: 10 },
  skelGrid: { flexWrap: 'wrap', gap: GAP, marginTop: 8 },
  card: { borderRadius: 18, overflow: 'hidden' },
  clipBadge: { position: 'absolute', top: 10, flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  clipPlay: { position: 'absolute', width: 60, height: 60, borderRadius: 30, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  chatFab: { position: 'absolute', top: 10, width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cardInfo: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12 },
});
