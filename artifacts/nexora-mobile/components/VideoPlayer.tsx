import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, Modal, PanResponder, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { VideoView, useVideoPlayer } from 'expo-video';
import { W } from '@/components/NexoraUI';
import { useColors } from '@/hooks/useColors';

/**
 * 채팅 영상 재생 (웹·iOS·Android 모두 expo-video).
 * - inline: 채팅 말풍선 안에서 소리 없이 반복 재생
 * - full: 전체화면, 소리 켜고 재생 컨트롤 표시
 * - thumb: 영상모음 목록의 첫 장면 (재생하지 않음)
 * mock 결과(움직이는 SVG)는 영상이 아니라서 그림으로 보여 준다.
 */

const isSvg = (src: string) => /\.svg(\?|$)/.test(src);

export function VideoPlayer({ src, mode, style }: { src: string; mode: 'inline' | 'full' | 'thumb'; style?: object }) {
  if (isSvg(src)) {
    return <Image source={{ uri: src }} style={[{ width: '100%', height: '100%' }, style]} resizeMode={mode === 'full' ? 'contain' : 'cover'} />;
  }
  return <RealVideo src={src} mode={mode} style={style} />;
}

function RealVideo({ src, mode, style }: { src: string; mode: 'inline' | 'full' | 'thumb'; style?: object }) {
  const player = useVideoPlayer(src, (p) => {
    p.loop = true;
    p.muted = mode !== 'full';
  });
  // 화면에 붙은 뒤에 재생한다 (웹은 영상 요소가 생기기 전에 play 하면 무시된다).
  // 목록 썸네일은 첫 장면만 (여러 개가 한꺼번에 재생되지 않게)
  useEffect(() => {
    if (mode === 'thumb') return;
    const id = setTimeout(() => {
      try { player.play(); } catch { /* 자동 재생이 막히면 재생 버튼으로 */ }
    }, 50);
    return () => clearTimeout(id);
  }, [player, mode]);
  return (
    <VideoView
      player={player}
      style={[{ width: '100%', height: '100%' }, style]}
      contentFit={mode === 'full' ? 'contain' : 'cover'}
      nativeControls={mode === 'full'}
      fullscreenOptions={{ enable: mode === 'full' }}
    />
  );
}

/**
 * 숏츠 피드용: 화면에 보이는 영상(active)만 재생하고 나머지는 멈춘다. 반복 재생, 소리는 muted 로 켜고 끈다.
 * (웹은 사용자가 누르기 전에는 소리 있는 자동 재생이 막히므로 처음에는 소리를 끈 채로 시작한다)
 */
export function FeedVideo({ src, active, muted }: { src: string; active: boolean; muted: boolean }) {
  if (isSvg(src)) return <Image source={{ uri: src }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />;
  return <FeedRealVideo src={src} active={active} muted={muted} />;
}
function FeedRealVideo({ src, active, muted }: { src: string; active: boolean; muted: boolean }) {
  const player = useVideoPlayer(src, (p) => { p.loop = true; p.muted = true; });
  useEffect(() => { try { player.muted = muted; } catch { /* 플레이어가 이미 해제됨 */ } }, [player, muted]);
  useEffect(() => {
    const id = setTimeout(() => {
      try { if (active) player.play(); else player.pause(); } catch { /* 자동 재생이 막히면 화면을 눌러 재생 */ }
    }, 60);
    return () => clearTimeout(id);
  }, [player, active]);
  return <VideoView player={player} style={{ width: '100%', height: '100%' }} contentFit="contain" nativeControls={false} />;
}

/** 전체화면으로 보기 */
export function VideoViewer({ src, title, onClose }: { src: string | null; title?: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!src} animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <View testID="video-viewer" style={styles.viewer}>
        {src ? <VideoPlayer src={src} mode="full" /> : null}
        <View style={[styles.viewerBar, { top: Math.max(insets.top, 12) }]}>
          <Text numberOfLines={1} style={{ flex: 1, color: '#fff', fontSize: 15, fontWeight: W.semibold }}>{title ?? ''}</Text>
          <Pressable testID="video-viewer-close" accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={10} style={styles.viewerClose}>
            <Ionicons name="close" size={24} color="#fff" />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const FAB = 56;
const FAB_KEY = 'justu.videoFab.pos.v1';

/**
 * 채팅 화면 위에 떠 있는 동그란 '영상 만들기' 버튼. 끌어서 옮길 수 있고 위치는 기억한다.
 * 살짝 움직인 건 누른 것으로 본다.
 */
export function VideoFab({ onPress, disabled, label, bottomGap }: { onPress: () => void; disabled?: boolean; label: string; bottomGap: number }) {
  const colors = useColors();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const bounds = useRef({ minX: 8, maxX: width - FAB - 8, minY: insets.top + 70, maxY: height - FAB - bottomGap });
  bounds.current = { minX: 8, maxX: width - FAB - 8, minY: insets.top + 70, maxY: height - FAB - bottomGap };
  const clamp = (x: number, y: number) => ({
    x: Math.min(Math.max(x, bounds.current.minX), bounds.current.maxX),
    y: Math.min(Math.max(y, bounds.current.minY), bounds.current.maxY),
  });
  const pos = useRef(new Animated.ValueXY(clamp(width - FAB - 14, height - FAB - bottomGap - 16))).current;
  const last = useRef(clamp(width - FAB - 14, height - FAB - bottomGap - 16));
  const [ready, setReady] = useState(false);
  const press = useRef(onPress);
  press.current = onPress;
  const off = useRef(disabled);
  off.current = disabled;

  useEffect(() => {
    AsyncStorage.getItem(FAB_KEY).then((v) => {
      if (v) {
        const p = JSON.parse(v) as { x: number; y: number };
        if (Number.isFinite(p.x) && Number.isFinite(p.y)) { last.current = clamp(p.x, p.y); pos.setValue(last.current); }
      }
    }).catch(() => undefined).finally(() => setReady(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 화면 크기가 바뀌면(회전·키보드) 화면 안으로 다시 넣는다
  useEffect(() => {
    last.current = clamp(last.current.x, last.current.y);
    pos.setValue(last.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, bottomGap]);

  const responder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
    onPanResponderMove: (_e, g) => pos.setValue(clamp(last.current.x + g.dx, last.current.y + g.dy)),
    onPanResponderRelease: (_e, g) => {
      if (Math.abs(g.dx) + Math.abs(g.dy) < 6) {
        pos.setValue(last.current);
        if (!off.current) press.current();
        return;
      }
      last.current = clamp(last.current.x + g.dx, last.current.y + g.dy);
      pos.setValue(last.current);
      void AsyncStorage.setItem(FAB_KEY, JSON.stringify(last.current)).catch(() => undefined);
    },
  })).current;

  if (!ready) return null;
  return (
    <Animated.View
      testID="chat-make-video"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      {...responder.panHandlers}
      style={[styles.fab, { backgroundColor: colors.primary, opacity: disabled ? 0.45 : 1, transform: pos.getTranslateTransform() }, Platform.OS === 'web' ? ({ cursor: 'grab', touchAction: 'none' } as object) : null]}
    >
      <Ionicons name="videocam" size={24} color={colors.primaryForeground} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  viewer: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  viewerBar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  viewerClose: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)' },
  fab: {
    position: 'absolute', left: 0, top: 0, width: FAB, height: FAB, borderRadius: FAB / 2, zIndex: 50,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8,
  },
});
