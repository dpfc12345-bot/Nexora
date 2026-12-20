import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { localizeCharacter, worldCopy, type AiCharacter, type SwipeAction } from '@nexora/shared';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Portrait, Shade, W } from '@/components/NexoraUI';
import { characterVideoSrc, useVideoAvailable } from '@/components/CharacterVideo';
import { useContent } from '@/contexts/ContentContext';
import { characterImageUri } from '@/lib/media';

const THRESHOLD = 110;
const FLY = 640;

// 웹(마우스): 카드 위 <img> 를 끌면 브라우저 기본 '이미지 드래그'가 시작돼 포인터 이벤트가 취소되고
// 스와이프가 끊긴다. 카드 안에서는 기본 드래그·텍스트 선택을 막고 잡는 커서를 보여 준다.
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('justu-deck-css')) {
  const css = document.createElement('style');
  css.id = 'justu-deck-css';
  css.textContent = `[data-testid^="deck-card-"]{cursor:grab;user-select:none;-webkit-user-select:none;touch-action:none}
[data-testid^="deck-card-"]:active{cursor:grabbing}
[data-testid^="deck-card-"] img{-webkit-user-drag:none;user-drag:none;pointer-events:none}`;
  document.head.appendChild(css);
  document.addEventListener('dragstart', (e) => {
    if (e.target instanceof Element && e.target.closest('[data-testid^="deck-card-"]')) e.preventDefault();
  }, true);
}

type Props = {
  characters: AiCharacter[];
  width: number;
  height: number;
  onDecide: (character: AiCharacter, action: SwipeAction) => void;
  onOpenProfile: (character: AiCharacter) => void;
  /** 소개 영상 ▶ (프로필로 가서 재생) */
  onPlayVideo?: (character: AiCharacter) => void;
};

/**
 * Tinder식 카드 덱. 오른쪽으로 넘기면 Like, 왼쪽은 Pass, 위로 넘기면 Super Like.
 * 버튼으로도 같은 동작을 할 수 있다 (웹·접근성).
 */
export function SwipeDeck({ characters, width, height, onDecide, onOpenProfile, onPlayVideo }: Props) {
  const top = characters[0];
  const next = characters[1];
  const colors = useColors();
  const { locale } = useLocale();
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const [busy, setBusy] = useState(false);

  // 새 카드가 맨 위로 오면 위치를 초기화한다.
  useEffect(() => {
    tx.value = 0;
    ty.value = 0;
    setBusy(false);
  }, [top?.id, tx, ty]);

  const copy = pick(locale, {
    ar: { video: 'فيديو', play: 'تشغيل الفيديو', like: 'إعجاب', pass: 'تخطٍّ', super: 'مميز', info: 'الملف الشخصي', likeStamp: 'إعجاب', passStamp: 'تخطٍّ', superStamp: 'مميز' },
    ko: { video: '영상', play: '영상 재생', like: '좋아요', pass: '넘기기', super: '슈퍼 좋아요', info: '프로필', likeStamp: '좋아요', passStamp: '패스', superStamp: '슈퍼' },
    ja: { video: '動画', play: '動画を再生', like: 'いいね', pass: 'スキップ', super: 'スーパーいいね', info: 'プロフィール', likeStamp: 'いいね', passStamp: 'パス', superStamp: 'スーパー' },
    zh: { video: '视频', play: '播放视频', like: '喜欢', pass: '跳过', super: '超级喜欢', info: '资料', likeStamp: '喜欢', passStamp: '跳过', superStamp: '超级' },
    en: { video: 'Video', play: 'Play video', like: 'Like', pass: 'Pass', super: 'Super like', info: 'Profile', likeStamp: 'LIKE', passStamp: 'NOPE', superStamp: 'SUPER' },
  });
  const topName = top ? localizeCharacter(top, locale).name : '';
  const topVideo = useVideoAvailable(characterVideoSrc(top));

  const finish = (action: SwipeAction) => {
    if (!top) return;
    if (Platform.OS !== 'web') {
      void (action === 'PASS'
        ? Haptics.selectionAsync()
        : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      ).catch(() => undefined);
    }
    onDecide(top, action);
  };

  const fly = (action: SwipeAction) => {
    if (!top || busy) return;
    setBusy(true);
    const toX = action === 'LIKE' ? FLY : action === 'PASS' ? -FLY : 0;
    const toY = action === 'SUPER_LIKE' ? -FLY * 1.4 : 40;
    ty.value = withTiming(toY, { duration: 260 });
    tx.value = withTiming(toX, { duration: 260 }, (done) => {
      if (done) runOnJS(finish)(action);
    });
  };

  const pan = Gesture.Pan()
    .enabled(!!top && !busy)
    .onUpdate((e) => {
      tx.value = e.translationX;
      ty.value = e.translationY;
    })
    .onEnd((e) => {
      const action: SwipeAction | null =
        e.translationY < -THRESHOLD && Math.abs(e.translationX) < THRESHOLD
          ? 'SUPER_LIKE'
          : e.translationX > THRESHOLD || e.velocityX > 900
            ? 'LIKE'
            : e.translationX < -THRESHOLD || e.velocityX < -900
              ? 'PASS'
              : null;
      if (!action) {
        tx.value = withSpring(0);
        ty.value = withSpring(0);
        return;
      }
      runOnJS(fly)(action);
    });

  const topStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: tx.value },
      { translateY: ty.value },
      { rotate: `${interpolate(tx.value, [-width, 0, width], [-14, 0, 14], Extrapolation.CLAMP)}deg` },
    ],
  }));
  const nextStyle = useAnimatedStyle(() => {
    const p = Math.min(1, (Math.abs(tx.value) + Math.abs(ty.value)) / THRESHOLD);
    return { transform: [{ scale: 0.94 + 0.06 * p }], opacity: 0.6 + 0.4 * p };
  });
  const likeStamp = useAnimatedStyle(() => ({ opacity: interpolate(tx.value, [20, THRESHOLD], [0, 1], Extrapolation.CLAMP) }));
  const passStamp = useAnimatedStyle(() => ({ opacity: interpolate(tx.value, [-THRESHOLD, -20], [1, 0], Extrapolation.CLAMP) }));
  const superStamp = useAnimatedStyle(() => ({ opacity: interpolate(ty.value, [-THRESHOLD, -20], [1, 0], Extrapolation.CLAMP) }));

  if (!top) return null;

  return (
    <View style={{ width, alignSelf: 'center' }}>
      <View style={{ width, height }}>
        {next && (
          <Animated.View pointerEvents="none" style={[styles.card, { width, height, backgroundColor: colors.card }, nextStyle]}>
            <CardFace character={next} />
          </Animated.View>
        )}
        <GestureDetector gesture={pan}>
          <Animated.View testID={`deck-card-${top.id}`} style={[styles.card, { width, height, backgroundColor: colors.card }, topStyle]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${copy.info}, ${topName}`}
              // 드래그 후 손을 뗄 때 눌림으로 처리되지 않게 한다.
              onPress={() => { if (Math.abs(tx.value) < 6 && Math.abs(ty.value) < 6) onOpenProfile(top); }}
              style={StyleSheet.absoluteFill}
            >
              <CardFace character={top} />
            </Pressable>
            {topVideo ? (
              <>
                <View pointerEvents="none" style={[styles.clipBadge, { backgroundColor: colors.imageBadge, borderColor: colors.glassLine }]}>
                  <Ionicons name="videocam" size={13} color={colors.onImage} />
                  <Text style={{ color: colors.onImage, fontSize: 12, fontWeight: W.semibold }}>{copy.video}</Text>
                </View>
                <Pressable testID={`deck-play-${top.id}`} accessibilityRole="button" accessibilityLabel={`${copy.play}, ${topName}`} hitSlop={8}
                  onPress={() => { if (Math.abs(tx.value) < 6 && Math.abs(ty.value) < 6) (onPlayVideo ?? onOpenProfile)(top); }}
                  style={({ pressed }) => [styles.clipPlay, { left: width / 2 - 36, top: height * 0.36 - 36, backgroundColor: colors.imageBadge, borderColor: colors.glassLine, transform: [{ scale: pressed ? 0.9 : 1 }] }]}>
                  <Ionicons name="play" size={34} color={colors.onImage} style={{ marginLeft: 4 }} />
                </Pressable>
              </>
            ) : null}
            <Animated.View pointerEvents="none" style={[styles.stamp, styles.stampLeft, { borderColor: '#4ade80' }, likeStamp]}>
              <Text style={[styles.stampText, { color: '#4ade80' }]}>{copy.likeStamp}</Text>
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.stamp, styles.stampRight, { borderColor: colors.destructive }, passStamp]}>
              <Text style={[styles.stampText, { color: colors.destructive }]}>{copy.passStamp}</Text>
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.stamp, styles.stampCenter, { borderColor: '#60a5fa' }, superStamp]}>
              <Text style={[styles.stampText, { color: '#60a5fa' }]}>{copy.superStamp}</Text>
            </Animated.View>
          </Animated.View>
        </GestureDetector>
      </View>

      <View style={styles.actions}>
        <RoundBtn testID="deck-pass" icon="close" label={copy.pass} size={58} color={colors.destructive} disabled={busy} onPress={() => fly('PASS')} />
        <RoundBtn testID="deck-super" icon="star" label={copy.super} size={46} color="#60a5fa" disabled={busy} onPress={() => fly('SUPER_LIKE')} />
        <RoundBtn testID="deck-like" icon="heart" label={copy.like} size={58} color={colors.primary} disabled={busy} onPress={() => fly('LIKE')} />
        <RoundBtn testID="deck-info" icon="information" label={copy.info} size={46} color={colors.mutedForeground} onPress={() => onOpenProfile(top)} />
      </View>
    </View>
  );
}

function CardFace({ character: raw }: { character: AiCharacter }) {
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const ta = isRTL ? ('right' as const) : ('left' as const);
  const c = localizeCharacter(raw, locale);
  const { findWorld } = useContent();
  const world = findWorld(c.worldId);
  const worldName = world ? worldCopy(world, locale).name : null;
  // Opening lines are written in English (plus optional Korean); Arabic shows the bio instead.
  const showOpening = !!c.openingLine && (locale === 'en' || (locale === 'ko' && !!raw.ko?.openingLine) || (locale === 'ja' && !!raw.ja?.openingLine) || (locale === 'zh' && !!raw.zh?.openingLine) || (locale === 'ar' && !!raw.ar?.openingLine));
  return (
    <>
      <Portrait portrait={c.portrait} name={c.name} uri={characterImageUri(raw)} />
      <Shade />
      <View style={styles.info} pointerEvents="none">
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'baseline', gap: 8 }}>
          <Text numberOfLines={1} style={{ color: colors.onImage, fontWeight: W.bold, fontSize: 28, letterSpacing: -0.6, flexShrink: 1 }}>{c.name}</Text>
          <Text style={{ color: colors.onImageMuted, fontSize: 22 }}>{c.age}</Text>
        </View>
        <Text numberOfLines={1} style={{ color: colors.accent, fontSize: 14, fontWeight: W.medium, marginTop: 2, textAlign: ta }}>
          {c.occupation} · {worldName ?? c.city}
        </Text>
        <Text numberOfLines={3} style={{ color: colors.onImageMuted, fontSize: 14, lineHeight: 20, marginTop: 6, textAlign: ta }}>
          {showOpening ? `“${c.openingLine}”` : c.bio}
        </Text>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          {c.interests.slice(0, 3).map((i) => (
            <View key={i} style={[styles.tag, { backgroundColor: colors.imageBadge, borderColor: colors.glassLine }]}>
              <Text style={{ color: colors.onImage, fontSize: 12 }}>{i}</Text>
            </View>
          ))}
        </View>
      </View>
    </>
  );
}

function RoundBtn({ testID, icon, label, size, color, disabled, onPress }: {
  testID: string; icon: keyof typeof Ionicons.glyphMap; label: string; size: number; color: string; disabled?: boolean; onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.round,
        { width: size, height: size, borderRadius: size / 2, borderColor: colors.glassLine, backgroundColor: colors.card, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.9 : 1 }] },
      ]}
    >
      <Ionicons name={icon} size={size * 0.46} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  clipBadge: { position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  clipPlay: { position: 'absolute', width: 72, height: 72, borderRadius: 36, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  card: { position: 'absolute', top: 0, left: 0, borderRadius: 22, overflow: 'hidden' },
  info: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 18 },
  tag: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  stamp: { position: 'absolute', top: 28, borderWidth: 3, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4 },
  stampLeft: { left: 20, transform: [{ rotate: '-14deg' }] },
  stampRight: { right: 20, transform: [{ rotate: '14deg' }] },
  stampCenter: { left: '32%', top: undefined, bottom: 190 },
  stampText: { fontSize: 26, fontWeight: '800', letterSpacing: 1 },
  actions: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 18, marginTop: 16 },
  round: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
