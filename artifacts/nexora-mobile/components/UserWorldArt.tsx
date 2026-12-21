import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { mediaUri } from '@/lib/media';

/** 대표 그림이 없는 세계관의 배경색 (세계관 id 로 하나를 정한다 — 같은 세계관은 항상 같은 색) */
const PALETTES: [string, string][] = [
  ['#3b1d6e', '#c0266d'], ['#0f3057', '#008891'], ['#2d1b4e', '#7b2cbf'], ['#1b3a2f', '#5b8c5a'],
  ['#3d1f0f', '#b5651d'], ['#101935', '#3e5c9a'], ['#401526', '#d1495b'], ['#1d2d44', '#748cab'],
];
const paletteOf = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PALETTES[h % PALETTES.length]!;
};

/**
 * 부모를 채우는 세계관 대표 그림: 회원이 올린 사진이나 AI 로 그린 그림(url). 없으면 색 배경.
 * scrim 을 주면 아래쪽을 어둡게 해 그 위의 글자가 읽히게 한다.
 */
export function UserWorldCover({ id, url, scrim = 0.78 }: { id: string; url?: string | undefined; scrim?: number }) {
  const src = mediaUri(url);
  const [a, b] = paletteOf(id);
  return (
    <>
      {src ? <Image source={{ uri: src }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : (
        <View style={StyleSheet.absoluteFill}>
          <LinearGradient colors={[a, b]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <Ionicons name="planet-outline" size={64} color="rgba(255,255,255,0.14)" style={{ position: 'absolute', right: 10, top: 8 }} />
        </View>
      )}
      {scrim > 0 ? <LinearGradient pointerEvents="none" colors={['rgba(8,6,14,0.15)', `rgba(8,6,14,${scrim})`]} locations={[0, 0.72]} style={StyleSheet.absoluteFill} /> : null}
    </>
  );
}
