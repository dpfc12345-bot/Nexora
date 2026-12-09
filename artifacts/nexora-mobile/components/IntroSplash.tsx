import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useAudienceMode } from '@/contexts/AudienceContext';
import { useColors } from '@/hooks/useColors';
import { W, brandIcon, brandIconBlue } from '@/components/NexoraUI';

/** 앱을 처음 열 때 로고 + JUSTU 를 가운데 크게 약 2초 보여 준 뒤 사라진다 (앱 실행당 1번). */
const HOLD_MS = 1600;
const FADE_MS = 400;
let shownThisLaunch = false;

export function IntroSplash() {
  const [visible, setVisible] = useState(!shownThisLaunch);
  const colors = useColors();
  const blue = useAudienceMode() === 'FOR_HIM';
  const opacity = useSharedValue(1);
  const logo = useSharedValue(0);

  useEffect(() => {
    if (!visible) return;
    shownThisLaunch = true;
    logo.value = withTiming(1, { duration: 650, easing: Easing.out(Easing.back(1.6)) });
    opacity.value = withDelay(HOLD_MS, withTiming(0, { duration: FADE_MS }, (done) => {
      if (done) runOnJS(setVisible)(false);
    }));
  }, [visible, logo, opacity]);

  const rootStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const markStyle = useAnimatedStyle(() => ({ opacity: logo.value, transform: [{ scale: 0.6 + logo.value * 0.4 }] }));
  const nameStyle = useAnimatedStyle(() => ({ opacity: logo.value, transform: [{ translateY: (1 - logo.value) * 12 }] }));

  if (!visible) return null;
  return (
    <Animated.View testID="intro-splash" style={[StyleSheet.absoluteFill, styles.root, { backgroundColor: colors.background }, rootStyle]}>
      <View style={[styles.glow, { backgroundColor: colors.primarySoft }]} />
      <Animated.View style={markStyle}>
        <Image source={blue ? brandIconBlue : brandIcon} style={styles.mark} contentFit="contain" accessibilityLabel="JUSTU" />
      </Animated.View>
      <Animated.View style={nameStyle}>
        <Text style={[styles.name, { color: colors.foreground }]}>JUSTU</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', gap: 22, zIndex: 1000 },
  glow: { position: 'absolute', width: 260, height: 260, borderRadius: 130, opacity: 0.6 },
  mark: { width: 112, height: 112 },
  name: { fontSize: 34, fontWeight: W.bold, letterSpacing: 9, paddingLeft: 9 },
});
