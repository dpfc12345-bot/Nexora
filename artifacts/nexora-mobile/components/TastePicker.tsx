import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { worldCopy, type AudienceMode } from '@nexora/shared';
import { useContent } from '@/contexts/ContentContext';
import { useAudience } from '@/contexts/AudienceContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { W, portraitSource } from '@/components/NexoraUI';

/**
 * 처음 들어올 때 한 번: "누구를 만나고 싶나요?" → Her(여자 캐릭터 먼저) / Him(남자 캐릭터 먼저).
 * 카드를 누르면 바로 저장하고 닫힌다. 아래 칩은 실제 필터(그림체·세계관)로 발견 화면을 연다.
 * 고른 값은 상단 Her / Him 토글과 같은 값이라 언제든 바꿀 수 있다.
 */
const ASKED_KEY = 'justu:taste-asked.v1';
// 카드 사진: 카탈로그 캐릭터 portrait 키. 전용 키 아트가 생기면 여기만 바꾸면 된다.
const HER_PORTRAIT = 'yuna';
const HIM_PORTRAIT = 'lucien';

type Vibe = { key: string; label: string; params: Record<string, string> };

export function TastePicker() {
  const audience = useAudience();
  const { worlds } = useContent();
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const { width, height } = useWindowDimensions();
  const [asked, setAsked] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(ASKED_KEY).then((v) => setAsked(v === '1')).catch(() => setAsked(true));
  }, []);

  const copy = pick(locale, {
    ko: { eyebrow: '나의 캐릭터 찾기', title: '누구를 만나고 싶나요?', her: '여자 캐릭터와 대화해요', him: '남자 캐릭터와 대화해요', vibe: '분위기로 둘러보기', realistic: '실사', illustrated: '일러스트', skip: '나중에 고를게요' },
    ja: { eyebrow: 'キャラクターを探す', title: '誰に会いたい？', her: '女性キャラと話す', him: '男性キャラと話す', vibe: '雰囲気で探す', realistic: 'リアル', illustrated: 'イラスト', skip: 'あとで選ぶ' },
    zh: { eyebrow: '找到你的角色', title: '你想遇见谁？', her: '和女性角色聊天', him: '和男性角色聊天', vibe: '按氛围浏览', realistic: '写实', illustrated: '插画', skip: '以后再选' },
    ar: { eyebrow: 'اكتشف شخصيتك', title: 'من تريد أن تقابل؟', her: 'تحدّث مع شخصيات نسائية', him: 'تحدّث مع شخصيات رجالية', vibe: 'تصفّح حسب الأجواء', realistic: 'واقعي', illustrated: 'مرسوم', skip: 'لاحقًا' },
    en: { eyebrow: 'Discover your character', title: 'Who do you want to meet?', her: 'Meet female characters', him: 'Meet male characters', vibe: 'Explore by vibe', realistic: 'Realistic', illustrated: 'Illustrated', skip: 'Decide later' },
  });
  const herLabel = pick(locale, { ko: 'Her', ja: 'Her', zh: 'Her', ar: 'هي', en: 'Her' });
  const himLabel = pick(locale, { ko: 'Him', ja: 'Him', zh: 'Him', ar: 'هو', en: 'Him' });

  // 이미 물어봤거나, 이미 Her/Him 을 정해 둔 사람(회원 포함)에게는 다시 묻지 않는다.
  if (asked !== false || audience.loading || audience.mode !== null) return null;

  const done = async (mode: AudienceMode | null, params?: Record<string, string>) => {
    if (busy) return;
    setBusy(true);
    try { if (mode) await audience.setMode(mode); } catch { /* 상단 토글의 오류 안내가 대신 보여 준다 */ }
    await AsyncStorage.setItem(ASKED_KEY, '1').catch(() => undefined);
    setAsked(true);
    setBusy(false);
    if (params) router.navigate({ pathname: '/', params });
  };

  const vibes: Vibe[] = [
    { key: 'realistic', label: copy.realistic, params: { style: 'REALISTIC' } },
    { key: 'illustrated', label: copy.illustrated, params: { style: 'ILLUSTRATED' } },
    ...worlds.map((w) => ({ key: w.id, label: worldCopy(w, locale).genre, params: { world: w.id } })),
  ];

  const boxW = Math.min(width - 24, 460);
  const cardW = (boxW - 32 - 10) / 2;
  const cardH = Math.min(cardW * 1.33, height * 0.42);
  const ta = isRTL ? 'right' as const : 'left' as const;

  const person = (mode: AudienceMode, portrait: string, label: string, sub: string, testID: string) => (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`${label}, ${sub}`} disabled={busy} onPress={() => void done(mode)}
      style={({ pressed }) => [{ width: cardW, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
      <View style={[styles.photo, { height: cardH, backgroundColor: colors.skeleton }]}>
        <Image source={portraitSource(portrait, 'avatar')} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={200} />
        <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.35)']} locations={[0.6, 1]} style={StyleSheet.absoluteFill} />
      </View>
      <Text style={[styles.who, { color: colors.foreground, textAlign: ta }]}>{label}</Text>
      <Text style={{ color: colors.mutedForeground, fontSize: 12.5, marginTop: 2, textAlign: ta }}>{sub}</Text>
    </Pressable>
  );

  return (
    <Animated.View entering={FadeIn.duration(250)} exiting={FadeOut.duration(200)} style={[StyleSheet.absoluteFill, styles.backdrop]} testID="taste-picker">
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.box, { width: boxW, backgroundColor: colors.card, borderColor: colors.glassLine }]}>
          <Text style={[styles.eyebrow, { color: colors.secondaryForeground, textAlign: ta }]}>{copy.eyebrow.toUpperCase()}</Text>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground, textAlign: ta }]}>{copy.title}</Text>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10, marginTop: 14 }}>
            {person('FOR_HER', HIM_PORTRAIT, himLabel, copy.him, 'taste-him')}
            {person('FOR_HIM', HER_PORTRAIT, herLabel, copy.her, 'taste-her')}
          </View>
          <View style={[styles.divider, { backgroundColor: colors.glassLine }]} />
          <Text style={[styles.vibeTitle, { color: colors.foreground, textAlign: ta }]}>{copy.vibe}</Text>
          <View style={[styles.chips, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {vibes.map((v) => (
              <Pressable key={v.key} testID={`taste-vibe-${v.key}`} accessibilityRole="button" disabled={busy} onPress={() => void done(null, v.params)}
                style={({ pressed }) => [styles.chip, { backgroundColor: colors.glass, borderColor: colors.glassLine, transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
                <Text style={{ color: colors.secondaryForeground, fontSize: 12.5, fontWeight: W.medium }}>{v.label}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable testID="taste-skip" accessibilityRole="button" disabled={busy} onPress={() => void done(null)} hitSlop={8} style={{ alignSelf: 'center', marginTop: 14 }}>
            <Text style={{ color: colors.mutedForeground, fontSize: 12.5, fontWeight: W.medium }}>{copy.skip}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(5,4,10,0.85)', zIndex: 900 },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 24 },
  box: { borderRadius: 22, borderWidth: 1, padding: 16, paddingTop: 18 },
  eyebrow: { fontSize: 12, fontWeight: W.bold, letterSpacing: 0.6 },
  title: { fontSize: 21, fontWeight: W.bold, letterSpacing: -0.3, marginTop: 8 },
  photo: { borderRadius: 16, overflow: 'hidden' },
  who: { fontSize: 16, fontWeight: W.bold, marginTop: 10 },
  divider: { height: StyleSheet.hairlineWidth, marginTop: 16, marginBottom: 14 },
  vibeTitle: { fontSize: 14.5, fontWeight: W.bold, marginBottom: 10 },
  chips: { flexWrap: 'wrap', gap: 7 },
  chip: { borderWidth: 1, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 5 },
});
