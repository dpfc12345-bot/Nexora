import React from 'react';
import { StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { USER_WORLD_COVERS, type UserWorldCoverKey } from '@nexora/shared';

/** 사용자가 만든 세계관의 대표 그림 (앱에 들어 있는 장르별 배경 그림 8장) */
export const USER_WORLD_ART: Record<UserWorldCoverKey, number> = {
  murim: require('../assets/images/uworld-murim.jpg'),
  neon: require('../assets/images/uworld-neon.jpg'),
  campus: require('../assets/images/uworld-campus.jpg'),
  castle: require('../assets/images/uworld-castle.jpg'),
  space: require('../assets/images/uworld-space.jpg'),
  sea: require('../assets/images/uworld-sea.jpg'),
  forest: require('../assets/images/uworld-forest.jpg'),
  city: require('../assets/images/uworld-city.jpg'),
};

/** 고른 그림이 없으면 세계관 id 로 하나를 정한다 (같은 세계관은 항상 같은 그림) */
export function userWorldCoverKey(id: string, cover?: string): UserWorldCoverKey {
  if (cover && (USER_WORLD_COVERS as readonly string[]).includes(cover)) return cover as UserWorldCoverKey;
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return USER_WORLD_COVERS[h % USER_WORLD_COVERS.length]!;
}

/** 부모를 채우는 대표 그림. scrim 을 주면 아래쪽을 어둡게 해 그 위의 글자가 읽히게 한다 */
export function UserWorldCover({ id, cover, scrim = 0.78 }: { id: string; cover?: string | undefined; scrim?: number }) {
  return (
    <>
      <Image source={USER_WORLD_ART[userWorldCoverKey(id, cover)]} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      {scrim > 0 ? <LinearGradient pointerEvents="none" colors={['rgba(8,6,14,0.15)', `rgba(8,6,14,${scrim})`]} locations={[0, 0.72]} style={StyleSheet.absoluteFill} /> : null}
    </>
  );
}
