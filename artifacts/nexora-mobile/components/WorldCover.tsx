import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { CharacterWorld } from '@nexora/shared';
import { WORLD_COVERS } from '@/components/WorldArt';
import { mediaUri } from '@/lib/media';

/** 표지가 없는 새 세계관용 그라데이션 (세계관 ID 로 색을 고정해 매번 같은 색이 나온다) */
const PLACEHOLDERS: [string, string][] = [
  ['#3a1c4a', '#120d16'],
  ['#1c2f4a', '#0d1016'],
  ['#4a1c2e', '#160d12'],
  ['#1c4a42', '#0d1614'],
  ['#4a3a1c', '#16120d'],
];
function placeholderFor(id: string): [string, string] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PLACEHOLDERS[h % PLACEHOLDERS.length];
}

/** 세계관 표지: 어드민이 올린 이미지 → 앱에 포함된 표지 → 그라데이션. 부모 크기를 채운다. */
export function WorldCover({ world, accessibilityLabel, transition = 200, iconSize = 22 }: {
  world: Pick<CharacterWorld, 'id' | 'imageUrl'>;
  accessibilityLabel?: string;
  transition?: number;
  iconSize?: number;
}) {
  const uri = mediaUri(world.imageUrl);
  const bundled = WORLD_COVERS[world.id];
  if (uri || bundled) {
    return <Image source={uri ? { uri } : bundled} style={StyleSheet.absoluteFill} contentFit="cover" transition={transition} accessibilityLabel={accessibilityLabel} />;
  }
  const [a, b] = placeholderFor(world.id);
  return (
    <View style={StyleSheet.absoluteFill} accessible={!!accessibilityLabel} accessibilityRole={accessibilityLabel ? 'image' : undefined} accessibilityLabel={accessibilityLabel}>
      <LinearGradient colors={[a, b]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', opacity: 0.35 }]}>
        <Ionicons name="planet-outline" size={iconSize} color="#fff7fa" />
      </View>
    </View>
  );
}
