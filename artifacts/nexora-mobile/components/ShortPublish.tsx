import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { SHORT_LIMITS, type MyShort, type MyShortsResponse, type ShortSubmitResponse } from '@nexora/shared';
import { SHORTS_COPY } from '@/components/shorts-copy';
import { W } from '@/components/NexoraUI';
import { useAuth } from '@/contexts/AuthContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { ApiError, apiRequest, queryClient } from '@/lib/query-client';

const MINE_KEY = ['/v1/shorts/mine'] as const;

/** 내가 게재 신청한 영상 (영상 작업 id → 상태). 회원만 */
export function useMyShorts() {
  const { user } = useAuth();
  const query = useQuery<MyShortsResponse>({ queryKey: MINE_KEY, enabled: !!user, staleTime: 20_000, retry: false });
  const instant = !!query.data?.instant;
  const byJob = new Map<string, MyShort>((query.data?.shorts ?? []).map((s) => [s.jobId, s]));
  return { byJob, member: !!user, instant };
}

/**
 * 내 영상 카드 아래의 공개 상태: 아직 안 올렸으면 '공개하기', 올렸으면 상태(심사 중·공개 중·반려됨)와 내리기.
 * jobId = 서버 영상 작업 id (앱의 ChatVideo.id).
 */
export function ShortPublishRow({ jobId, defaultTitle, mine, member }: { jobId: string; defaultTitle: string; mine: MyShort | undefined; member: boolean }) {
  const colors = useColors();
  const router = useRouter();
  const { locale, isRTL } = useLocale();
  const c = pick(locale, SHORTS_COPY);
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const takeDown = async () => {
    if (!mine || busy) return;
    setBusy(true);
    try {
      await apiRequest(`/v1/shorts/${encodeURIComponent(mine.id)}`, { method: 'DELETE' });
      await queryClient.invalidateQueries({ queryKey: MINE_KEY });
      setConfirm(false);
    } catch { setNote(c.fail); } finally { setBusy(false); }
  };

  if (!mine) {
    return (
      <View style={{ marginTop: 6 }}>
        <Pressable testID={`short-publish-${jobId}`} accessibilityRole="button" onPress={() => (member ? setOpen(true) : setNote(c.memberOnly))} style={[styles.pill, row, { borderColor: colors.primaryLine, backgroundColor: colors.primarySoft }]}>
          <Ionicons name="earth-outline" size={13} color={colors.primary} />
          <Text style={{ color: colors.primary, fontSize: 12, fontWeight: W.bold }}>{c.publish}</Text>
        </Pressable>
        {note ? (
          <View style={{ marginTop: 4 }}>
            <Text testID={`short-publish-note-${jobId}`} style={{ color: colors.mutedForeground, fontSize: 11.5, lineHeight: 16, textAlign: ta }}>{note}</Text>
            {!member ? <Pressable accessibilityRole="button" onPress={() => router.push('/auth?mode=login')}><Text style={{ color: colors.primary, fontSize: 12, fontWeight: W.semibold, marginTop: 2, textAlign: ta }}>{c.signIn}</Text></Pressable> : null}
          </View>
        ) : null}
        <PublishSheet visible={open} jobId={jobId} defaultTitle={defaultTitle} onClose={(msg) => { setOpen(false); if (msg) setNote(msg); }} />
      </View>
    );
  }
  const tone = mine.status === 'PUBLISHED' ? colors.primary : mine.status === 'REJECTED' ? colors.destructive : colors.accent;
  return (
    <View style={{ marginTop: 6, gap: 4 }}>
      <View style={[row, { alignItems: 'center', gap: 6, flexWrap: 'wrap' }]}>
        <View testID={`short-status-${jobId}`} style={[styles.pill, row, { borderColor: tone }]}>
          <Ionicons name={mine.status === 'PUBLISHED' ? 'earth' : mine.status === 'REJECTED' ? 'close-circle-outline' : 'time-outline'} size={12} color={tone} />
          <Text style={{ color: tone, fontSize: 11.5, fontWeight: W.bold }}>{c.status[mine.status]}</Text>
        </View>
        {mine.status === 'PUBLISHED' ? <Text style={{ color: colors.mutedForeground, fontSize: 11.5 }}>{c.views(mine.views)} · ♥ {mine.likes.toLocaleString()}</Text> : null}
      </View>
      {mine.status === 'REJECTED' && mine.reviewNote ? <Text numberOfLines={3} style={{ color: colors.mutedForeground, fontSize: 11.5, lineHeight: 16, textAlign: ta }}>{c.rejectedWhy(mine.reviewNote)}</Text> : null}
      {confirm ? (
        <View style={{ gap: 4 }}>
          <Text style={{ color: colors.secondaryForeground, fontSize: 11.5, lineHeight: 16, textAlign: ta }}>{c.unpublishAsk}</Text>
          <View style={[row, { gap: 10 }]}>
            <Pressable testID={`short-unpublish-go-${jobId}`} accessibilityRole="button" disabled={busy} onPress={() => void takeDown()}><Text style={{ color: colors.destructive, fontSize: 12, fontWeight: W.bold }}>{c.unpublish}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => setConfirm(false)}><Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{c.close}</Text></Pressable>
          </View>
        </View>
      ) : (
        <View style={[row, { gap: 12 }]}>
          {mine.status === 'REJECTED' ? <Pressable testID={`short-resubmit-${jobId}`} accessibilityRole="button" onPress={() => setOpen(true)}><Text style={{ color: colors.primary, fontSize: 12, fontWeight: W.semibold }}>{c.resubmit}</Text></Pressable> : null}
          <Pressable testID={`short-unpublish-${jobId}`} accessibilityRole="button" onPress={() => setConfirm(true)}><Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{c.unpublish}</Text></Pressable>
        </View>
      )}
      {note ? <Text style={{ color: colors.mutedForeground, fontSize: 11.5, textAlign: ta }}>{note}</Text> : null}
      <PublishSheet visible={open} jobId={jobId} defaultTitle={mine.title} defaultCaption={mine.caption} onClose={(msg) => { setOpen(false); if (msg) setNote(msg); }} />
    </View>
  );
}

function PublishSheet({ visible, jobId, defaultTitle, defaultCaption, onClose }: { visible: boolean; jobId: string; defaultTitle: string; defaultCaption?: string | undefined; onClose: (message?: string) => void }) {
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const c = pick(locale, SHORTS_COPY);
  const ta = isRTL ? 'right' as const : 'left' as const;
  const [title, setTitle] = useState(defaultTitle);
  const [caption, setCaption] = useState(defaultCaption ?? '');
  const { instant } = useMyShorts();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (visible) { setTitle(defaultTitle.slice(0, SHORT_LIMITS.title)); setCaption(defaultCaption ?? ''); setError(null); } }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    if (busy) return;
    if ([...title.trim()].length < 2) { setError(c.titleShort); return; }
    setBusy(true); setError(null);
    try {
      const res = await apiRequest<ShortSubmitResponse>('/v1/shorts', { method: 'POST', body: JSON.stringify({ jobId, title: title.trim(), ...(caption.trim() ? { caption: caption.trim() } : {}) }) });
      await queryClient.invalidateQueries({ queryKey: MINE_KEY });
      // 바로 공개(테스트 기간)면 피드도 새로 불러온다
      if (res.short.status === 'PUBLISHED') await queryClient.invalidateQueries({ queryKey: ['/v1/shorts'] });
      onClose(res.short.status === 'PUBLISHED' ? c.publishedNow : c.submitted);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      setError(code === 'SHORT_REAL_PERSON_BLOCKED' ? c.blockedReal : code === 'SHORT_MINOR_BLOCKED' ? c.blockedMinor : code === 'VIDEO_NOT_STORED' || code === 'VIDEO_NOT_READY' ? c.notStored
        : code === 'CHARACTER_VIDEO_NOT_ALLOWED' ? c.notAllowed : code === 'ALREADY_SUBMITTED' ? c.alreadySubmitted : code === 'MEMBER_REQUIRED' ? c.memberOnly : code === 'INVALID_SHORT' ? c.titleShort : c.fail);
    } finally { setBusy(false); }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => onClose()}>
      <Pressable accessibilityLabel={c.close} onPress={() => onClose()} style={styles.backdrop}>
        <Pressable testID="short-publish-sheet" onPress={() => undefined} style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.glassLine }]}>
          <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: W.bold, textAlign: ta }}>{c.publishTitle}</Text>
          <Text style={{ color: colors.mutedForeground, fontSize: 12.5, lineHeight: 18, marginTop: 4, textAlign: ta }}>{instant ? c.publishSubNow : c.publishSub}</Text>
          <Text style={[styles.label, { color: colors.foreground, textAlign: ta }]}>{c.titleLabel}</Text>
          <TextInput testID="short-title-input" value={title} onChangeText={setTitle} maxLength={SHORT_LIMITS.title} placeholder={c.titlePh} placeholderTextColor={colors.mutedForeground}
            style={[styles.input, { color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.glass, textAlign: ta }]} />
          <Text style={[styles.label, { color: colors.foreground, textAlign: ta }]}>{c.captionLabel}</Text>
          <TextInput testID="short-caption-input" value={caption} onChangeText={setCaption} maxLength={SHORT_LIMITS.caption} multiline placeholder={c.captionPh} placeholderTextColor={colors.mutedForeground}
            style={[styles.input, { minHeight: 64, textAlignVertical: 'top', color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.glass, textAlign: ta }]} />
          {error ? <Text testID="short-publish-error" accessibilityLiveRegion="polite" style={{ color: colors.destructive, fontSize: 13, marginTop: 10, textAlign: ta }}>{error}</Text> : null}
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
            <Pressable testID="short-publish-cancel" accessibilityRole="button" onPress={() => onClose()} style={[styles.btn, { borderColor: colors.glassLine }]}>
              <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: W.medium }}>{c.close}</Text>
            </Pressable>
            <Pressable testID="short-publish-submit" accessibilityRole="button" disabled={busy} onPress={() => void submit()} style={[styles.btn, { flexDirection: 'row', gap: 6, alignItems: 'center', borderColor: colors.primary, backgroundColor: colors.primary, opacity: busy ? 0.7 : 1 }]}>
              {busy ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : null}
              <Text style={{ color: colors.primaryForeground, fontSize: 14, fontWeight: W.bold }}>{busy ? c.submitting : instant ? c.publish : c.submit}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pill: { alignSelf: 'flex-start', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 440, borderWidth: 1, borderRadius: 20, padding: 16 },
  label: { fontSize: 13.5, fontWeight: W.semibold, marginTop: 14, marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14.5 },
  btn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, borderWidth: 1 },
});
