import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { mediaUri } from '@/lib/media';

/**
 * 캐릭터 소개 영상 (약 10초).
 * 영상 주소는 서버가 캐릭터마다 준다 (character.videoUrl, 예: 'v1/files/justu-yuna.mp4').
 * 어드민에서 영상을 붙이거나 빼면 앱 업데이트 없이 바로 반영된다.
 * 영상이 없거나 열리지 않으면 영상·재생 버튼을 숨기고 평소처럼 이미지만 보여 준다.
 * (지금은 웹 전용. 휴대폰 앱은 expo-video 를 붙일 때 지원)
 */
export function characterVideoSrc(character: { videoUrl?: string | null } | null | undefined): string | undefined {
  if (!character?.videoUrl || Platform.OS !== 'web') return undefined;
  return mediaUri(character.videoUrl);
}

const availability = new Map<string, Promise<boolean>>();
/** 영상 파일이 실제로 있는지 확인 (서버는 video/* 를 돌려준다. 없으면 404 또는 HTML) */
export function useVideoAvailable(src: string | undefined): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!src) { setOk(false); return; }
    let alive = true;
    if (!availability.has(src)) {
      const check = fetch(src, { method: 'HEAD', credentials: 'include' })
        .then((r) => r.ok && (r.headers.get('content-type') ?? '').startsWith('video/'))
        .catch(() => false);
      availability.set(src, check);
      // 실패는 잠깐만 기억한다 (어드민이 영상을 올린 뒤 다시 확인할 수 있게)
      void check.then((v) => { if (!v) setTimeout(() => availability.delete(src), 60_000); });
    }
    void availability.get(src)!.then((v) => { if (alive) setOk(v); });
    return () => { alive = false; };
  }, [src]);
  return ok;
}

type Props = {
  src: string;
  /** preview: 소리 없이 자동 반복 (카드) / play: 소리와 함께 한 번 재생 (프로필) */
  mode: 'preview' | 'play';
  onEnded?: () => void;
  onError?: () => void;
  /** 재생 중 영상을 누르면 (예: 멈추기) */
  onPress?: () => void;
};

// 한 번에 하나의 영상만 소리 내며 재생한다 (다른 카드에서 재생하면 이전 것은 멈춘다)
let stopCurrent: (() => void) | null = null;
export function claimPlayback(stop: () => void) {
  if (stopCurrent && stopCurrent !== stop) stopCurrent();
  stopCurrent = stop;
  return () => { if (stopCurrent === stop) stopCurrent = null; };
}

/** 부모 크기를 채우는 영상. 웹에서만 그린다. */
export function CharacterVideo({ src, mode, onEnded, onError, onPress }: Props) {
  if (Platform.OS !== 'web') return null;
  const preview = mode === 'preview';
  return React.createElement('video', {
    src,
    autoPlay: true,
    muted: preview,
    loop: preview,
    playsInline: true,
    preload: preview ? 'metadata' : 'auto',
    controls: false,
    disablePictureInPicture: true,
    onEnded,
    onError,
    onClick: onPress ? (e: { stopPropagation: () => void }) => { e.stopPropagation(); onPress(); } : undefined,
    style: {
      position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover',
      // 세로(9:16) 영상은 가운데를 자르면 얼굴이 잘린다 → 위쪽 기준으로 맞춘다
      objectPosition: '50% 8%',
      pointerEvents: preview && !onPress ? 'none' : 'auto', backgroundColor: 'transparent', cursor: onPress ? 'pointer' : undefined,
    },
  });
}
