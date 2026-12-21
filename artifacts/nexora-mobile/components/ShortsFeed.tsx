import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { CREATOR_REPORT_REASONS, CUSTOM_CHARACTER_PREFIX, type CreatorReportReason, type ShortFeedResponse, type ShortItem, type ShortLikeResponse, type ShortReportResponse, type ShortViewResponse } from '@nexora/shared';
import { SHORTS_COPY } from '@/components/shorts-copy';
import { StatePanel, W } from '@/components/NexoraUI';
import { FeedVideo } from '@/components/VideoPlayer';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { mediaUri } from '@/lib/media';
import { ApiError, apiRequest } from '@/lib/query-client';

/**
 * 숏츠 피드: 공개된 영상을 세로로 한 편씩 넘겨 본다. 화면에 보이는 영상만 재생한다.
 * PC 웹에서는 가운데 세로 칸(9:16)에 보여 준다. 조회는 영상이 화면에 1초 넘게 머물면 한 번 센다.
 */
/** firstId: 이 숏츠부터 보여 준다 (홈의 숏츠 줄에서 누른 영상) */
export function ShortsFeed({ focused = true, firstId }: { focused?: boolean; firstId?: string }) {
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const c = pick(locale, SHORTS_COPY);
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  const [items, setItems] = useState<ShortItem[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [more, setMore] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(true);
  const [reporting, setReporting] = useState<ShortItem | null>(null);
  const [notice, setNotice] = useState('');
  const liking = useRef(new Set<string>());
  // 좋아요: 먼저 화면에 반영하고, 실패하면 되돌린다
  const toggleLike = useCallback((item: ShortItem) => {
    if (liking.current.has(item.id)) return;
    liking.current.add(item.id);
    const on = !item.liked;
    const patch = (liked: boolean, likes: number) => setItems((old) => old.map((s) => (s.id === item.id ? { ...s, liked, likes } : s)));
    patch(on, Math.max(0, item.likes + (on ? 1 : -1)));
    apiRequest<ShortLikeResponse>(`/v1/shorts/${encodeURIComponent(item.id)}/like`, { method: on ? 'PUT' : 'DELETE' })
      .then((res) => patch(res.liked, res.likes))
      .catch((e: unknown) => {
        patch(item.liked, item.likes);
        setNotice(e instanceof ApiError && e.status === 401 ? c.signInFirst : c.fail);
        setTimeout(() => setNotice(''), 2500);
      })
      .finally(() => liking.current.delete(item.id));
  }, [c]);
  const counted = useRef(new Set<string>());
  // 피드 칸 크기. 웹에서는 onLayout 이 오지 않는 경우가 있어 직접 잰다 (창 크기를 바꿔도 다시 잰다)
  const boxRef = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || state !== 'ready') return;
    const el = boxRef.current as unknown as { getBoundingClientRect?: () => { width: number; height: number } } | null;
    if (!el?.getBoundingClientRect || typeof ResizeObserver === 'undefined') return;
    const read = () => {
      const r = el.getBoundingClientRect!();
      setBox((old) => (old.w === Math.round(r.width) && old.h === Math.round(r.height) ? old : { w: Math.round(r.width), h: Math.round(r.height) }));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el as unknown as Element);
    return () => observer.disconnect();
  }, [state, items.length]);

  const load = useCallback(async (from?: string) => {
    try {
      const res = await apiRequest<ShortFeedResponse>(`/v1/shorts${from ? `?cursor=${encodeURIComponent(from)}` : ''}`);
      setItems((old) => (from ? [...old, ...res.shorts.filter((s) => !old.some((o) => o.id === s.id))] : res.shorts));
      setCursor(res.nextCursor);
      setState('ready');
    } catch { if (!from) setState('error'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  // 조회수: 화면에 1초 넘게 머문 영상만, 이 화면에서 영상마다 한 번
  const current = items[active];
  useEffect(() => {
    if (!focused || !current || counted.current.has(current.id)) return;
    const id = current.id;
    const timer = setTimeout(() => {
      counted.current.add(id);
      apiRequest<ShortViewResponse>(`/v1/shorts/${encodeURIComponent(id)}/view`, { method: 'POST' })
        .then((res) => setItems((old) => old.map((s) => (s.id === id ? { ...s, views: res.views } : s))))
        .catch(() => undefined);
    }, 1000);
    return () => clearTimeout(timer);
  }, [current, focused]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: { isViewable: boolean; index?: number | null | undefined }[] }) => {
    const first = viewableItems.find((v) => v.isViewable && v.index != null);
    if (first?.index != null) setActive(first.index);
  }).current;
  const viewability = useRef({ itemVisiblePercentThreshold: 60 }).current;

  // 고른 숏츠를 맨 앞으로 옮기고 처음으로 되감는다
  const listRef = useRef<FlatList<ShortItem>>(null);
  useEffect(() => {
    if (!firstId || state !== 'ready') return;
    setItems((old) => {
      const hit = old.find((s) => s.id === firstId);
      return hit && old[0]?.id !== firstId ? [hit, ...old.filter((s) => s.id !== firstId)] : old;
    });
    setActive(0);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [firstId, state]);

  const loadMore = () => {
    if (!cursor || more) return;
    setMore(true);
    void load(cursor).finally(() => setMore(false));
  };

  if (state === 'loading') return <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>;
  if (state === 'error') return <View style={styles.center}><StatePanel title={c.error} body={c.retry} action={c.retry} onAction={() => { setState('loading'); void load(); }} testID="shorts-retry" /></View>;
  if (!items.length) return <View style={styles.center}><StatePanel icon={<Ionicons name="play-circle-outline" size={22} color={colors.primary} />} title={c.empty} body={c.emptyBody} testID="shorts-empty" /></View>;

  // 세로 칸 폭: 높이에 맞춘 9:16 을 넘지 않게 (PC 에서 좌우로 너무 퍼지지 않게)
  const colW = box.h ? Math.min(box.w, Math.round((box.h * 9) / 16)) : box.w;

  return (
    <View ref={boxRef} testID="shorts-feed" style={{ flex: 1, backgroundColor: '#000' }} onLayout={(e) => setBox({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })}>
      {box.h > 0 ? (
        <FlatList
          ref={listRef}
          data={items}
          keyExtractor={(s) => s.id}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          snapToInterval={box.h}
          decelerationRate="fast"
          getItemLayout={(_d, index) => ({ length: box.h, offset: box.h * index, index })}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={viewability}
          onEndReached={loadMore}
          onEndReachedThreshold={1.5}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          renderItem={({ item, index }) => {
            const on = focused && index === active;
            const near = Math.abs(index - active) <= 1;
            const src = mediaUri(item.url);
            return (
              <View testID={`short-${item.id}`} style={{ height: box.h, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: colW, height: box.h, backgroundColor: '#000' }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={muted ? c.soundOn : c.soundOff} onPress={() => setMuted((m) => !m)} style={StyleSheet.absoluteFill}>
                    {near && src ? <FeedVideo src={src} active={on} muted={muted} /> : null}
                  </Pressable>
                  <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.75)']} style={styles.shade} />
                  <View pointerEvents="box-none" style={[styles.side, isRTL ? { left: 10 } : { right: 10 }]}>
                    <Pressable testID={`short-like-${item.id}`} accessibilityRole="button" accessibilityState={{ selected: item.liked }} accessibilityLabel={item.liked ? c.unlike : c.like} onPress={() => toggleLike(item)} style={styles.likeBtn}>
                      <View style={styles.round}>
                        <Ionicons name={item.liked ? 'heart' : 'heart-outline'} size={22} color={item.liked ? '#ff4d7d' : '#fff'} />
                      </View>
                      <Text testID={`short-likes-${item.id}`} style={styles.likeCount}>{item.likes.toLocaleString()}</Text>
                    </Pressable>
                    <Pressable testID={`short-sound-${item.id}`} accessibilityRole="button" accessibilityLabel={muted ? c.soundOn : c.soundOff} onPress={() => setMuted((m) => !m)} style={styles.round}>
                      <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={20} color="#fff" />
                    </Pressable>
                    <Pressable testID={`short-report-${item.id}`} accessibilityRole="button" accessibilityLabel={c.report} onPress={() => setReporting(item)} style={styles.round}>
                      <Ionicons name="flag-outline" size={19} color="#fff" />
                    </Pressable>
                  </View>
                  <View pointerEvents="box-none" style={[styles.info, isRTL ? { right: 14, left: 64 } : { left: 14, right: 64 }]}>
                    <Text numberOfLines={2} style={{ color: '#fff', fontSize: 16, fontWeight: W.bold, textAlign: ta }}>{item.title}</Text>
                    {item.caption ? <Text numberOfLines={2} style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13, lineHeight: 18, marginTop: 4, textAlign: ta }}>{item.caption}</Text> : null}
                    <View style={[row, { flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 8 }]}>
                      {item.author ? (
                        <Pressable testID={`short-author-${item.id}`} accessibilityRole="link" onPress={() => router.push(`/author/${item.author!.id}`)} style={styles.chip}>
                          <Ionicons name="person-circle-outline" size={14} color="#fff" />
                          <Text numberOfLines={1} style={styles.chipText}>{c.by(item.author.name)}</Text>
                        </Pressable>
                      ) : null}
                      <Pressable testID={`short-character-${item.id}`} accessibilityRole="link" onPress={() => router.push(item.character.id.startsWith(CUSTOM_CHARACTER_PREFIX) ? `/chat/${item.character.id}` : `/profile/${item.character.id}`)} style={styles.chip}>
                        <Ionicons name="chatbubble-ellipses-outline" size={13} color="#fff" />
                        <Text numberOfLines={1} style={styles.chipText}>{c.withCharacter(item.character.name)}</Text>
                      </Pressable>
                      <Text testID={`short-views-${item.id}`} style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12 }}>{c.views(item.views)}</Text>
                    </View>
                  </View>
                </View>
              </View>
            );
          }}
        />
      ) : null}
      {notice ? <View pointerEvents="none" style={styles.notice}><Text testID="short-notice" accessibilityLiveRegion="polite" style={{ color: '#fff', fontSize: 13 }}>{notice}</Text></View> : null}
      <ReportSheet endpoint={reporting ? `/v1/shorts/${encodeURIComponent(reporting.id)}/report` : null} onClose={() => setReporting(null)} />
    </View>
  );
}

/** 신고: 사유를 고르고 보낸다 (한 사람 한 번). endpoint = 신고를 보낼 API 주소 (null 이면 닫힘) */
export function ReportSheet({ endpoint, onClose, alreadyText }: { endpoint: string | null; onClose: () => void; alreadyText?: string }) {
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const c = pick(locale, SHORTS_COPY);
  const ta = isRTL ? 'right' as const : 'left' as const;
  const [reason, setReason] = useState<CreatorReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const close = () => { setReason(null); setDetails(''); setMessage(null); setDone(false); onClose(); };
  const send = async () => {
    if (!endpoint || !reason || busy) return;
    setBusy(true); setMessage(null);
    try {
      const res = await apiRequest<ShortReportResponse>(endpoint, { method: 'POST', body: JSON.stringify({ reason, ...(details.trim() ? { details: details.trim() } : {}) }) });
      setMessage(res.already ? (alreadyText ?? c.already) : c.thanks); setDone(true);
    } catch (e) { setMessage(e instanceof ApiError && e.status === 401 ? c.signInFirst : c.fail); } finally { setBusy(false); }
  };
  return (
    <Modal visible={!!endpoint} transparent animationType="fade" onRequestClose={close}>
      <Pressable accessibilityLabel={c.close} onPress={close} style={styles.backdrop}>
        <Pressable testID="short-report-sheet" onPress={() => undefined} style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
          <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: W.bold, textAlign: ta }}>{c.report}</Text>
          <Text style={{ color: colors.mutedForeground, fontSize: 12.5, lineHeight: 18, marginTop: 4, textAlign: ta }}>{c.reportSub}</Text>
          {done ? null : (
            <>
              <Text style={{ color: colors.secondaryForeground, fontSize: 13, fontWeight: W.semibold, marginTop: 14, marginBottom: 6, textAlign: ta }}>{c.reasonQ}</Text>
              {CREATOR_REPORT_REASONS.map((r) => (
                <Pressable key={r} testID={`short-reason-${r}`} accessibilityRole="radio" accessibilityState={{ selected: reason === r }} onPress={() => setReason(r)}
                  style={[styles.reason, { borderColor: reason === r ? colors.primary : colors.glassLine, backgroundColor: reason === r ? colors.primarySoft : colors.glass, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Ionicons name={reason === r ? 'radio-button-on' : 'radio-button-off'} size={16} color={reason === r ? colors.primary : colors.mutedForeground} />
                  <Text style={{ flex: 1, color: colors.foreground, fontSize: 14, textAlign: ta }}>{c.reasons[r]}</Text>
                </Pressable>
              ))}
              <TextInput value={details} onChangeText={setDetails} maxLength={500} placeholder={c.detailsPh} placeholderTextColor={colors.mutedForeground} multiline
                style={[styles.input, { color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.glass, textAlign: ta }]} />
            </>
          )}
          {message ? <Text testID="short-report-message" accessibilityLiveRegion="polite" style={{ color: colors.secondaryForeground, fontSize: 13, marginTop: 10, textAlign: ta }}>{message}</Text> : null}
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
            <Pressable testID="short-report-close" accessibilityRole="button" onPress={close} style={[styles.btn, { borderColor: colors.glassLine }]}>
              <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: W.medium }}>{c.close}</Text>
            </Pressable>
            {done ? null : (
              <Pressable testID="short-report-send" accessibilityRole="button" disabled={!reason || busy} onPress={() => void send()} style={[styles.btn, { borderColor: colors.destructive, backgroundColor: colors.destructive, opacity: !reason || busy ? 0.5 : 1 }]}>
                <Text style={{ color: colors.destructiveForeground, fontSize: 14, fontWeight: W.bold }}>{c.send}</Text>
              </Pressable>
            )}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 240 },
  side: { position: 'absolute', bottom: 120, gap: 12, alignItems: 'center' },
  likeBtn: { alignItems: 'center', gap: 3 },
  likeCount: { color: '#fff', fontSize: 12, fontWeight: W.semibold, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 3 },
  notice: { position: 'absolute', top: 16, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.75)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  info: { position: 'absolute', bottom: 18 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 190, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  chipText: { color: '#fff', fontSize: 12, fontWeight: W.semibold, flexShrink: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 440, borderWidth: 1, borderRadius: 20, padding: 16 },
  reason: { alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, minHeight: 60, textAlignVertical: 'top', marginTop: 4 },
  btn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, borderWidth: 1 },
});
