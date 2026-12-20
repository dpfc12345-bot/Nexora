import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming, Easing } from 'react-native-reanimated';
import type { AiCharacter } from '@nexora/shared';
import { useColors } from '@/hooks/useColors';
import { pick, useLocale, type AppLocale } from '@/contexts/LocaleContext';
import { useAudienceMode } from '@/contexts/AudienceContext';
import { portraitScenes } from './portrait-scenes';

export const brandIcon = require('../assets/images/justu-mark.png');
export const brandIconBlue = require('../assets/images/justu-mark-blue.png');
export const nightArt = require('../assets/images/justu-new-york-evening.webp');

/**
 * Preview artwork for all catalog portrait keys. Fictional
 * illustrations only; mapped once so discover, profile, avatar and chat agree.
 */
const PORTRAITS: Partial<Record<AiCharacter['portrait'], number>> = {
  nora: require('../assets/images/justu-nora-new-york.webp'),
  violet: require('../assets/images/justu-sana-amman.webp'),
  teal: require('../assets/images/justu-layla-dubai.webp'),
  elias: require('../assets/images/justu-elias-new-york.webp'),
  omar: require('../assets/images/justu-omar-dubai.webp'),
  liam: require('../assets/images/justu-liam.webp'),
  noah: require('../assets/images/justu-noah.webp'),
  mateo: require('../assets/images/justu-mateo.webp'),
  james: require('../assets/images/justu-james.webp'),
  theo: require('../assets/images/justu-theo.webp'),
  luca: require('../assets/images/justu-luca.webp'),
  kai: require('../assets/images/justu-kai.webp'),
  arjun: require('../assets/images/justu-arjun.webp'),
  daniel: require('../assets/images/justu-daniel.webp'),
  ben: require('../assets/images/justu-ben.webp'),
  ava: require('../assets/images/justu-ava.webp'),
  chloe: require('../assets/images/justu-chloe.webp'),
  zoe: require('../assets/images/justu-zoe.webp'),
  isabella: require('../assets/images/justu-isabella.webp'),
  sophie: require('../assets/images/justu-sophie.webp'),
  maya: require('../assets/images/justu-maya.webp'),
  emma: require('../assets/images/justu-emma.webp'),
  aisha: require('../assets/images/justu-aisha.webp'),
  lucia: require('../assets/images/justu-lucia.webp'),
  grace: require('../assets/images/justu-grace.webp'),
  ruby: require('../assets/images/justu-ruby.webp'),
  nova: require('../assets/images/justu-nova.webp'),
  jax: require('../assets/images/justu-jax.webp'),
  willow: require('../assets/images/justu-willow.webp'),
  rowan: require('../assets/images/justu-rowan.webp'),
  skye: require('../assets/images/justu-skye.webp'),
  orion: require('../assets/images/justu-orion.webp'),
  echo: require('../assets/images/justu-echo.webp'),
  atlas: require('../assets/images/justu-atlas.webp'),
  // 웹툰풍 로맨스 캐릭터: 임시 실루엣 이미지 (정식 일러스트로 교체 예정)
  lucien: require('../assets/images/justu-lucien.png'),
  kaien: require('../assets/images/justu-kaien.png'),
  dante: require('../assets/images/justu-dante.png'),
  ezra: require('../assets/images/justu-ezra.png'),
  rian: require('../assets/images/justu-rian.png'),
  yuna: require('../assets/images/justu-yuna.png'),
  seren: require('../assets/images/justu-seren.png'),
  mira: require('../assets/images/justu-mira.png'),
  vega: require('../assets/images/justu-vega.png'),
  rhea: require('../assets/images/justu-rhea.png'),
  // 만화풍 Her/Him 2차
  coco: require('../assets/images/justu-coco.webp'),
  noel: require('../assets/images/justu-noel.webp'),
  nyla: require('../assets/images/justu-nyla.webp'),
  cassian: require('../assets/images/justu-cassian.webp'),
  odette: require('../assets/images/justu-odette.webp'),
  ren: require('../assets/images/justu-ren.webp'),
  nina: require('../assets/images/justu-nina.webp'),
  auden: require('../assets/images/justu-auden.webp'),
  elara: require('../assets/images/justu-elara.webp'),
  silas: require('../assets/images/justu-silas.webp'),
  // 실사풍 서바이벌 (가로 이미지 → 얼굴 쪽으로 맞춤)
  arin: require('../assets/images/justu-arin.webp'),
  sohyang: require('../assets/images/justu-sohyang.webp'),
  yurim: require('../assets/images/justu-yurim.webp'),
};
/** Focal point per artwork so small crops keep the face. */
const FOCUS: Partial<Record<AiCharacter['portrait'], { x: number; y: number }>> = {
  arin: { x: 0.6, y: 0.22 },
  sohyang: { x: 0.5, y: 0.2 },
  yurim: { x: 0.45, y: 0.22 },
  nora: { x: 0.5, y: 0.32 },
  violet: { x: 0.5, y: 0.26 },
  teal: { x: 0.51, y: 0.32 },
  elias: { x: 0.5, y: 0.3 },
  omar: { x: 0.5, y: 0.3 },
};
/** 앱에 포함된 이미지. 모르는 키(어드민이 만든 캐릭터 등)는 undefined → 이름 첫 글자로 표시한다. */
export const portraitSource = (p: string, variant: 'scene' | 'avatar' = 'scene'): number | undefined =>
  (variant === 'scene' ? portraitScenes[p as AiCharacter['portrait']] : undefined)
  ?? PORTRAITS[p as AiCharacter['portrait']];
const focusOf = (p: string) => FOCUS[p as AiCharacter['portrait']] ?? { x: 0.5, y: 0.3 };

/** System fonts have no named weights, so weight must be applied explicitly. */
export const W = { regular: '400', medium: '500', semibold: '600', bold: '700' } as const;

export function Brand({ compact = false }: { compact?: boolean }) {
  const colors = useColors();
  const mode = useAudienceMode();
  const { locale } = useLocale();
  const blue = mode === 'FOR_HIM';
  const label = pick(locale, {
    ar: blue ? 'شعار JUSTU، باللون الأزرق' : 'شعار JUSTU، باللون الوردي',
    ko: blue ? 'JUSTU 로고, 파란색' : 'JUSTU 로고, 분홍색',
    ja: blue ? 'JUSTU ロゴ（青）' : 'JUSTU ロゴ（ピンク）',
    zh: blue ? 'JUSTU 标志（蓝色）' : 'JUSTU 标志（粉色）',
    en: blue ? 'JUSTU logo, blue' : 'JUSTU logo, pink',
  });
  return (
    <View style={styles.brand} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Image testID={blue ? 'brand-mark-blue' : 'brand-mark-pink'} source={blue ? brandIconBlue : brandIcon} style={[styles.brandMark, compact && styles.brandMarkSmall]} contentFit="contain" accessible={false} />
      {!compact && <Text style={[styles.brandName, { color: colors.foreground, fontWeight: W.bold }]}>JUSTU</Text>}
    </View>
  );
}

/** Fills its container. Use inside a sized, overflow-hidden box. */
export function Portrait({ portrait, name, style, focus, variant = 'scene', uri }: { portrait: string; name: string; style?: object; focus?: { x: number; y: number }; variant?: 'scene' | 'avatar'; /** AI로 생성한 이미지 주소 (있으면 기본 이미지 대신 사용) */ uri?: string }) {
  const colors = useColors();
  const { locale } = useLocale();
  const f = focus ?? focusOf(portrait);
  const scene = variant === 'scene';
  const a11y = pick(locale, {
    ar: `${name}، ${scene ? 'مشهد' : 'صورة'} لشخصية خيالية بالذكاء الاصطناعي`,
    ko: `${name}, AI 가상 캐릭터 ${scene ? '장면' : '프로필 사진'}`,
    ja: `${name}、AI架空キャラクターの${scene ? 'シーン' : 'プロフィール写真'}`,
    zh: `${name}，AI 虚构角色${scene ? '场景' : '头像'}`,
    en: `${name}, fictional AI character ${scene ? 'scene' : 'portrait'}`,
  });
  // 이미지가 없는 캐릭터 (외모 미설정 내 캐릭터, 앱에 없는 이미지 키): 이름 첫 글자로 표시
  const bundled = uri ? undefined : portraitSource(portrait, variant);
  if (!uri && !bundled) {
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={a11y} style={[styles.portrait, { backgroundColor: colors.primarySoft ?? colors.skeleton, alignItems: 'center', justifyContent: 'center' }, style]}>
        <Text style={{ color: colors.accent, fontSize: 28, fontWeight: W.bold }}>{name.trim().charAt(0) || '?'}</Text>
      </View>
    );
  }
  return (
    <Image
      source={uri ? { uri } : bundled}
      style={[styles.portrait, { backgroundColor: colors.skeleton }, style]}
      contentFit="cover"
      contentPosition={{ left: `${f.x * 100}%`, top: `${f.y * 100}%` }}
      transition={220}
      accessibilityLabel={a11y}
    />
  );
}

export function Avatar({ portrait, name, size, radius, style, ring, uri }: { portrait: string; name: string; size: number; radius?: number; style?: StyleProp<ViewStyle>; ring?: boolean; uri?: string }) {
  const colors = useColors();
  const r = radius ?? size / 2;
  const img = (
    <View style={{ width: size, height: size, borderRadius: r, overflow: 'hidden' }}>
      <Portrait portrait={portrait} name={name} focus={focusOf(portrait)} variant="avatar" uri={uri} />
    </View>
  );
  if (!ring) return <View style={style}>{img}</View>;
  return (
    <View style={[{ padding: 2.5, borderRadius: r + 4, borderWidth: 1.5, borderColor: colors.primary }, style]}>{img}</View>
  );
}

/** Bottom scrim for text over photography. */
export function Shade({ strength = 1, style }: { strength?: number; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[colors.scrimClear, colors.scrimMid, colors.scrim]}
      locations={[0.35 / strength, 0.72, 1]}
      style={[StyleSheet.absoluteFill, style]}
    />
  );
}

export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  const o = useSharedValue(0.55);
  useEffect(() => { o.value = withRepeat(withTiming(1, { duration: 850, easing: Easing.inOut(Easing.quad) }), -1, true); }, [o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ backgroundColor: colors.skeleton, borderRadius: 10 }, style, a]} />;
}

export function StatePanel({ title, body, action, onAction, testID = 'state-action', icon }: {
  title: string; body: string; action?: string; onAction?: () => void; loading?: boolean; testID?: string; icon?: React.ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={styles.statePanel}>
      {icon ? (
        <View style={[styles.stateMark, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>{icon}</View>
      ) : null}
      <Text style={[styles.stateTitle, { color: colors.foreground, fontWeight: W.semibold }]}>{title}</Text>
      <Text style={[styles.stateBody, { color: colors.mutedForeground }]}>{body}</Text>
      {action && onAction && (
        <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={action} onPress={onAction} style={({ pressed }) => [styles.stateButton, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
          <Text style={{ color: colors.primaryForeground, fontWeight: W.semibold, fontSize: 15 }}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

const LOCALE_NAMES: { code: AppLocale; name: string }[] = [
  { code: 'ko', name: '한국어' },
  { code: 'en', name: 'English' },
  { code: 'ja', name: '日本語' },
  { code: 'zh', name: '中文' },
  { code: 'ar', name: 'العربية' },
];
const CHOOSE_LANGUAGE: Record<AppLocale, string> = { ko: '언어 선택', en: 'Choose language', ja: '言語を選択', zh: '选择语言', ar: 'اختر اللغة' };

/** 언어 버튼: 지금 쓰는 언어를 보여 주고, 누르면 5개 언어 목록에서 고른다. */
export function LocaleToggle() {
  const { locale, setLocale } = useLocale();
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const current = LOCALE_NAMES.find((l) => l.code === locale) ?? LOCALE_NAMES[0];
  return (
    <>
      <Pressable testID="locale-toggle" accessibilityRole="button" accessibilityLabel={`${CHOOSE_LANGUAGE[locale]} · ${current.name}`} onPress={() => setOpen(true)}
        style={[styles.localeButton, { borderColor: colors.glassLine, backgroundColor: colors.imageBadge, flexDirection: 'row', gap: 5 }]}>
        <Ionicons name="globe-outline" size={14} color={colors.onImage} />
        <Text style={{ color: colors.onImage, fontWeight: W.semibold, fontSize: 13 }}>{current.name}</Text>
        <Ionicons name="chevron-down" size={13} color={colors.onImage} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityRole="button" accessibilityLabel="close" onPress={() => setOpen(false)} style={styles.localeBackdrop}>
          <View testID="locale-menu" accessibilityRole="menu" style={[styles.localeMenu, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
            <Text style={{ color: colors.mutedForeground, fontSize: 12.5, fontWeight: W.semibold, marginBottom: 6, paddingHorizontal: 12 }}>{CHOOSE_LANGUAGE[locale]}</Text>
            {LOCALE_NAMES.map((l) => {
              const on = l.code === locale;
              return (
                <Pressable key={l.code} testID={`locale-option-${l.code}`} accessibilityRole="menuitem" accessibilityState={{ selected: on }}
                  onPress={() => { setLocale(l.code); setOpen(false); }}
                  style={({ pressed }) => [styles.localeItem, { backgroundColor: on ? colors.primarySoft : pressed ? colors.glass : 'transparent' }]}>
                  <Text style={{ flex: 1, color: on ? colors.accent : colors.foreground, fontSize: 15, fontWeight: on ? W.bold : W.medium }}>{l.name}</Text>
                  {on ? <Ionicons name="checkmark" size={18} color={colors.accent} /> : null}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

export function Chip({ label, selected, onPress, testID }: { label: string; selected?: boolean; onPress?: () => void; testID?: string }) {
  const colors = useColors();
  if (!onPress) {
    return (
      <View style={[styles.tag, { backgroundColor: colors.glass, borderColor: colors.glassLine }]}>
        <Text numberOfLines={1} style={{ color: colors.secondaryForeground, fontWeight: W.medium, fontSize: 12.5 }}>{label}</Text>
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      {...(Platform.OS === 'web' ? { 'aria-pressed': !!selected } : {})}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, {
        backgroundColor: selected ? colors.primarySoft : colors.glass,
        borderColor: selected ? colors.primaryLine : colors.glassLine,
        transform: [{ scale: pressed ? 0.96 : 1 }],
      }]}
    >
      <Text numberOfLines={1} style={{ color: selected ? colors.accent : colors.secondaryForeground, fontWeight: selected ? W.semibold : W.medium, fontSize: 13.5 }}>{label}</Text>
    </Pressable>
  );
}

/** BCP 47 tag for Date/Intl formatting in the current app language. */
export function dateLocale(locale: AppLocale): string {
  return pick(locale, { en: 'en', ar: 'ar', ko: 'ko-KR', ja: 'ja-JP', zh: 'zh-CN' });
}

export function relativeTime(ts: number, locale: AppLocale): string {
  const diff = Math.max(0, Date.now() - ts);
  const m = Math.floor(diff / 60000);
  if (m < 1) return pick(locale, { ar: 'الآن', ko: '방금', ja: 'たった今', zh: '刚刚', en: 'now' });
  if (m < 60) return pick(locale, { ar: `قبل ${m} د`, ko: `${m}분 전`, ja: `${m}分前`, zh: `${m}分钟前`, en: `${m}m` });
  const h = Math.floor(m / 60);
  if (h < 24) return pick(locale, { ar: `قبل ${h} س`, ko: `${h}시간 전`, ja: `${h}時間前`, zh: `${h}小时前`, en: `${h}h` });
  return new Date(ts).toLocaleDateString(dateLocale(locale), { month: 'short', day: 'numeric' });
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: { width: 28, height: 28 },
  brandMarkSmall: { width: 26, height: 26 },
  brandName: { fontSize: 14, letterSpacing: 3.2 },
  portrait: { width: '100%', height: '100%' },
  statePanel: { alignItems: 'center', paddingHorizontal: 28, paddingVertical: 36 },
  stateMark: { width: 56, height: 56, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  stateTitle: { fontSize: 18, marginBottom: 6, textAlign: 'center' },
  stateBody: { fontSize: 14, lineHeight: 21, marginBottom: 20, textAlign: 'center', maxWidth: 320 },
  stateButton: { minHeight: 46, borderRadius: 23, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
  localeBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  localeMenu: { width: '100%', maxWidth: 300, borderWidth: 1, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 6 },
  localeItem: { flexDirection: 'row', alignItems: 'center', minHeight: 46, borderRadius: 12, paddingHorizontal: 12 },
  localeButton: { minWidth: 44, height: 36, paddingHorizontal: 12, borderWidth: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 36, borderWidth: 1, borderRadius: 18, paddingHorizontal: 15, justifyContent: 'center' },
  tag: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
});
