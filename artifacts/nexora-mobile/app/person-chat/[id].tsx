import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import type { PeopleMessage } from '@nexora/shared';
import { useAuth } from '@/contexts/AuthContext';
import { useColors } from '@/hooks/useColors';
import { apiRequest } from '@/lib/query-client';
import { peopleAction, usePeopleConnections, usePeopleMessages } from '@/lib/people-api';
import { Skeleton, StatePanel, W } from '@/components/NexoraUI';
import { Btn, Note, PeopleShell, PersonMark, RealBadge, errText, isAccessError, newClientId, ps, usePeopleLayout } from '@/components/people-ui';

type Reason = 'HARASSMENT' | 'SEXUAL_CONTENT' | 'UNDERAGE' | 'OTHER';

const C = (ar: boolean) => ar ? {
  title: 'محادثة مع شخص حقيقي', back: 'رجوع', unavailable: 'المحادثة غير متاحة', unavailableBody: 'قد يكون الاتصال انتهى أو تم الحظر أو لم يعد لديك صلاحية. لم تعد الرسائل معروضة.', toPeople: 'العودة إلى الأشخاص',
  signin: 'سجّل الدخول لفتح هذه المحادثة.', signinBtn: 'تسجيل الدخول', loadErr: 'تعذّر تحميل الرسائل', retry: 'إعادة المحاولة',
  poll: 'تُحدّث الرسائل كل 3 ثوانٍ أثناء فتح الشاشة. لا إشعارات فورية ولا حالة اتصال.', earlier: 'تحميل رسائل أقدم',
  empty: 'لا رسائل بعد. ابدأ بتحية عن اهتمام مشترك. لا تشارك معلومات تواصل أو موقعك.', placeholder: 'اكتب رسالة…', send: 'إرسال',
  failed: 'لم تُرسل الرسالة. المسودة محفوظة؛ أعد المحاولة.', safety: 'الأمان', block: 'حظر', report: 'إبلاغ',
  blockBody: 'سيُخفى هذا الشخص والمحادثة فورًا ولا يمكنكما التواصل مجددًا. لا يمكن إلغاء الحظر.', blockConfirm: 'تأكيد الحظر',
  reportBody: 'الإبلاغ يحظر هذا الشخص أيضًا. لا توجد مراقبة آلية للمحادثات ولا نضمن مراجعة فورية من شخص.', reason: 'السبب',
  reasons: { HARASSMENT: 'تحرش أو إساءة', SEXUAL_CONTENT: 'محتوى جنسي', UNDERAGE: 'العمر غير صحيح', OTHER: 'سبب آخر' },
  details: 'تفاصيل (اختياري)', evidence: 'رسالة مرفقة كدليل', evidenceHint: 'اضغط مطولًا على رسالة منه لإرفاقها (اختياري).', clear: 'إزالة',
  submit: 'إرسال البلاغ', cancel: 'إلغاء', you: 'أنت',
} : {
  title: 'Chat with a real person', back: 'Back', unavailable: 'Conversation unavailable', unavailableBody: 'The connection may have ended, been blocked, or you no longer have access. Messages are no longer shown.', toPeople: 'Back to people',
  signin: 'Sign in to open this conversation.', signinBtn: 'Sign in', loadErr: 'Messages could not load', retry: 'Try again',
  poll: 'Messages refresh every 3 seconds while this screen is open. No push notifications or online status.', earlier: 'Load earlier messages',
  empty: 'No messages yet. Say hello about an interest you share. Don’t share contact details or your location.', placeholder: 'Message…', send: 'Send',
  failed: 'Message not sent. Your draft is kept — try again.', safety: 'Safety', block: 'Block', report: 'Report',
  blockBody: 'This person and conversation will be hidden immediately and neither of you can contact the other again. Blocking cannot be undone.', blockConfirm: 'Confirm block',
  reportBody: 'Reporting also blocks this person. There is no automated monitoring of chats and live human review is not guaranteed.', reason: 'Reason',
  reasons: { HARASSMENT: 'Harassment or abuse', SEXUAL_CONTENT: 'Sexual content', UNDERAGE: 'Age seems incorrect', OTHER: 'Something else' },
  details: 'Details (optional)', evidence: 'Attached message as evidence', evidenceHint: 'Long-press one of their messages to attach it (optional).', clear: 'Remove',
  submit: 'Submit report', cancel: 'Cancel', you: 'You',
};

export default function PersonChatRoute() {
  const { user, status } = useAuth();
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const { ar } = usePeopleLayout();
  const router = useRouter();
  const colors = useColors();
  const c = C(ar);
  if (!user) {
    return (
      <PeopleShell title={c.title}>
        {status === 'loading' ? <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} /> :
          <StatePanel testID="person-chat-signin" title={c.title} body={c.signin} action={c.signinBtn} onAction={() => router.push('/auth?mode=login')} />}
      </PeopleShell>
    );
  }
  return <PersonChat key={`${user.id}:${id}`} id={id} />;
}

function PersonChat({ id }: { id?: string }) {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;
  const { ar, ta, row, isRTL } = usePeopleLayout();
  const c = C(ar);
  const conns = usePeopleConnections(!!id);
  const conn = conns.data?.connections.find((x) => x.id === id);
  const connOk = !!conn && conn.status === 'ACCEPTED';
  const lost = (!!conns.data && !connOk) || isAccessError(conns.error);
  const msgs = usePeopleMessages(id, !!id && !lost);
  const denied = lost || isAccessError(msgs.error) || !id;

  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const [older, setOlder] = useState<PeopleMessage[]>([]);
  const [olderCursor, setOlderCursor] = useState<{ hasMore: boolean; oldest: number | null } | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderErr, setOlderErr] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [attempt, setAttempt] = useState<{ clientId: string; text: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [sendErr, setSendErr] = useState<string | null>(null);
  const [accessLost, setAccessLost] = useState(false);
  const [panel, setPanel] = useState<null | 'menu' | 'block' | 'report'>(null);
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState('');
  const [evidence, setEvidence] = useState<PeopleMessage | null>(null);
  const [safetyBusy, setSafetyBusy] = useState(false);
  const [safetyErr, setSafetyErr] = useState<string | null>(null);

  // Drop any retained data the moment access is lost.
  useEffect(() => { if (denied || accessLost) { setOlder([]); setOlderCursor(null); setEvidence(null); setPanel(null); } }, [denied, accessLost]);

  const latest = msgs.data;
  // Keep previously fetched messages when the polling window moves beyond 100.
  useEffect(() => {
    if (!latest || denied || accessLost) return;
    setOlder(previous => {
      const messages = new Map(previous.map(m => [m.id, m]));
      for (const message of latest.messages) messages.set(message.id, message);
      return [...messages.values()];
    });
  }, [latest, denied, accessLost]);
  const merged = useMemo(() => {
    const map = new Map<string, PeopleMessage>();
    for (const m of older) map.set(m.id, m);
    for (const m of latest?.messages ?? []) map.set(m.id, m);
    return [...map.values()].sort((a, b) => a.sequence - b.sequence);
  }, [older, latest]);
  const reversed = useMemo(() => [...merged].reverse(), [merged]);
  const hasMore = olderCursor ? olderCursor.hasMore : !!latest?.hasMore;
  const cursor = olderCursor ? olderCursor.oldest : latest?.oldestSequence ?? null;

  async function loadOlder() {
    if (!id || cursor == null) return;
    setLoadingOlder(true); setOlderErr(null);
    try {
      const r = await apiRequest<{ messages: PeopleMessage[]; hasMore: boolean; oldestSequence: number | null }>(`v1/people/conversations/${encodeURIComponent(id)}/messages?before=${cursor}`);
      if (!alive.current) return;
      setOlder((o) => [...r.messages, ...o]);
      setOlderCursor({ hasMore: r.hasMore, oldest: r.oldestSequence });
    } catch (e) { if (alive.current) { if (isAccessError(e)) setAccessLost(true); setOlderErr(errText(e, c.loadErr)); } }
    finally { if (alive.current) setLoadingOlder(false); }
  }

  async function send() {
    const text = draft.trim();
    if (!id || !text || sending) return;
    // Reuse the clientId only when retrying the identical text.
    const a = attempt && attempt.text === text ? attempt : { clientId: newClientId(), text };
    setAttempt(a); setSending(true); setSendErr(null);
    try {
      await peopleAction(`conversations/${encodeURIComponent(id)}/messages`, 'POST', { clientId: a.clientId, text });
      if (!alive.current) return;
      setDraft(''); setAttempt(null);
    } catch (e) { if (alive.current) { if (isAccessError(e)) setAccessLost(true); setSendErr(`${c.failed} ${errText(e, '')}`.trim()); } }
    finally { if (alive.current) setSending(false); }
  }

  async function safety(kind: 'block' | 'report') {
    if (!conn) return;
    setSafetyBusy(true); setSafetyErr(null);
    try {
      if (kind === 'block') await peopleAction('blocks', 'POST', { targetId: conn.other.userId });
      else await peopleAction('reports', 'POST', { targetId: conn.other.userId, reason, details: details.trim(), ...(evidence ? { messageId: evidence.id } : {}) });
      if (alive.current) router.replace('/people');
    } catch (e) { if (alive.current) { setSafetyErr(errText(e, 'Failed.')); setSafetyBusy(false); } }
  }


  if (denied || accessLost) {
    return <PeopleShell title={c.title}><StatePanel testID="person-chat-unavailable" icon={<Ionicons name="lock-closed-outline" size={22} color={colors.primary} />} title={c.unavailable} body={c.unavailableBody} action={c.toPeople} onAction={() => router.replace('/people')} /></PeopleShell>;
  }
  if (!conns.isFetchedAfterMount || !conn || msgs.isPending) {
    if (conns.isError && !conn) return <PeopleShell title={c.title}><StatePanel title={c.loadErr} body={errText(conns.error, '')} action={c.retry} onAction={() => void conns.refetch()} /></PeopleShell>;
    return <PeopleShell title={c.title}><View style={{ padding: 16, gap: 10 }}>{[0, 1, 2].map((i) => <Skeleton key={i} style={{ height: 44, width: i % 2 ? '60%' : '75%', alignSelf: i % 2 ? 'flex-end' : 'flex-start', borderRadius: 18 }} />)}</View></PeopleShell>;
  }

  const header = (
    <View style={[row, { alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.border }]}>
      <PersonMark name={conn.other.displayName} size={30} />
      <View style={{ flex: 1, gap: 3 }}>
        <RealBadge />
        <Text style={{ color: colors.mutedForeground, fontSize: 11.5, lineHeight: 16, textAlign: ta }}>{c.poll}</Text>
      </View>
    </View>
  );
  const safetyBtn = (
    <Pressable testID="person-chat-safety" accessibilityRole="button" accessibilityLabel={c.safety} accessibilityState={{ expanded: !!panel }} onPress={() => setPanel(panel ? null : 'menu')} style={ps.iconBtn}>
      <Ionicons name={panel ? 'shield' : 'shield-outline'} size={21} color={colors.primary} />
    </Pressable>
  );

  const safetyPanel = panel && (
    <ScrollView style={{ maxHeight: 420, borderBottomWidth: 1, borderColor: colors.border }} contentContainerStyle={{ padding: 14, gap: 10, backgroundColor: colors.card }} keyboardShouldPersistTaps="handled">
      {panel === 'menu' ? (
        <View style={[row, { gap: 8 }]}>
          <Btn testID="person-chat-report" kind="quiet" icon="flag-outline" label={c.report} onPress={() => setPanel('report')} style={{ flex: 1 }} />
          <Btn testID="person-chat-block" kind="danger" icon="ban-outline" label={c.block} onPress={() => setPanel('block')} style={{ flex: 1 }} />
        </View>
      ) : panel === 'block' ? (<>
        <Note icon="ban-outline" text={c.blockBody} />
        {safetyErr ? <Note tone="error" icon="alert-circle-outline" text={safetyErr} /> : null}
        <View style={[row, { gap: 8 }]}>
          <Btn testID="person-chat-block-confirm" kind="danger" label={c.blockConfirm} busy={safetyBusy} onPress={() => void safety('block')} style={{ flex: 1 }} />
          <Btn kind="quiet" label={c.cancel} disabled={safetyBusy} onPress={() => setPanel(null)} style={{ flex: 1 }} />
        </View>
      </>) : (<>
        <Note icon="flag-outline" text={c.reportBody} />
        <Text style={{ color: colors.secondaryForeground, fontSize: 13, fontWeight: W.medium, textAlign: ta }}>{c.reason}</Text>
        {(Object.keys(c.reasons) as Reason[]).map((r) => (
          <Pressable key={r} testID={`person-report-${r.toLowerCase()}`} accessibilityRole="radio" accessibilityState={{ checked: reason === r }} onPress={() => setReason(r)}
            style={[row, { alignItems: 'center', gap: 10, minHeight: 40, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: reason === r ? colors.primaryLine : colors.glassLine, backgroundColor: reason === r ? colors.primarySoft : 'transparent' }]}>
            <Ionicons name={reason === r ? 'radio-button-on' : 'radio-button-off'} size={16} color={reason === r ? colors.accent : colors.mutedForeground} />
            <Text style={{ color: colors.foreground, fontSize: 14 }}>{c.reasons[r]}</Text>
          </Pressable>
        ))}
        <TextInput testID="person-report-details" value={details} onChangeText={setDetails} placeholder={c.details} placeholderTextColor={colors.mutedForeground} multiline maxLength={500}
          style={[ps.input, { backgroundColor: colors.background, borderColor: colors.glassLine, color: colors.foreground, textAlign: ta, minHeight: 64, textAlignVertical: 'top' }]} />
        {evidence ? (
          <View style={[row, { gap: 8, alignItems: 'center' }]}>
            <Text numberOfLines={2} style={{ flex: 1, color: colors.secondaryForeground, fontSize: 12.5, textAlign: ta }}>{c.evidence}: “{evidence.text}”</Text>
            <Pressable accessibilityRole="button" onPress={() => setEvidence(null)}><Text style={{ color: colors.primary, fontWeight: W.semibold, fontSize: 12.5 }}>{c.clear}</Text></Pressable>
          </View>
        ) : <Note text={c.evidenceHint} />}
        {safetyErr ? <Note tone="error" icon="alert-circle-outline" text={safetyErr} /> : null}
        <View style={[row, { gap: 8 }]}>
          <Btn testID="person-report-submit" kind="danger" label={c.submit} disabled={!reason} busy={safetyBusy} onPress={() => void safety('report')} style={{ flex: 1 }} />
          <Btn kind="quiet" label={c.cancel} disabled={safetyBusy} onPress={() => setPanel(null)} style={{ flex: 1 }} />
        </View>
      </>)}
    </ScrollView>
  );

  const canSend = !!draft.trim() && !sending;
  return (
    <PeopleShell title={conn.other.displayName} subtitle={c.title} right={safetyBtn} testID="person-chat-screen">
      {header}
      {safetyPanel}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }} keyboardVerticalOffset={0}>
        {msgs.isError ? <View style={{ padding: 12 }}><Note tone="error" icon="alert-circle-outline" text={`${c.loadErr}: ${errText(msgs.error, '')}`} /></View> : null}
        <FlatList
          inverted data={reversed} keyExtractor={(m) => m.id} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 12, flexGrow: 1, justifyContent: 'flex-end' }}
          ItemSeparatorComponent={() => <View style={{ height: 6 }} />}
          ListEmptyComponent={<View style={{ transform: [{ scaleY: -1 }] }}><Note testID="person-chat-empty" icon="chatbubble-ellipses-outline" text={c.empty} /></View>}
          ListFooterComponent={hasMore ? (
            <View style={{ paddingBottom: 12, gap: 6 }}>
              <Btn testID="person-chat-earlier" kind="quiet" label={c.earlier} busy={loadingOlder} onPress={() => void loadOlder()} />
              {olderErr ? <Note tone="error" text={olderErr} /> : null}
            </View>
          ) : undefined}
          renderItem={({ item: m }) => {
            const alignEnd = m.isMine !== isRTL;
            const picked = evidence?.id === m.id;
            return (
              <Pressable testID={`person-msg-${m.id}`} disabled={m.isMine || panel !== 'report'} onLongPress={() => setEvidence(m)} delayLongPress={300} style={{ flexDirection: 'row', justifyContent: alignEnd ? 'flex-end' : 'flex-start' }}>
                <View style={{ maxWidth: '82%', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18, backgroundColor: m.isMine ? colors.primary : colors.secondary, borderWidth: picked ? 1.5 : 0, borderColor: colors.accent }}>
                  <Text selectable style={{ color: m.isMine ? colors.primaryForeground : colors.foreground, fontSize: 15.5, lineHeight: 21, writingDirection: 'auto' }}>{m.text}</Text>
                  <Text style={{ color: m.isMine ? colors.primaryForeground : colors.mutedForeground, opacity: 0.75, fontSize: 10.5, marginTop: 3, textAlign: 'right' }}>{new Date(m.createdAt).toLocaleTimeString(ar ? 'ar' : 'en', { hour: 'numeric', minute: '2-digit' })}</Text>
                </View>
              </Pressable>
            );
          }}
        />
        {sendErr ? <View style={{ paddingHorizontal: 12, paddingBottom: 6 }}><Note testID="person-chat-send-error" tone="error" icon="alert-circle-outline" text={sendErr} /></View> : null}
        <View style={[row, { alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 8, paddingBottom: bottomInset + 8, borderTopWidth: 1, borderColor: colors.border }]}>
          <TextInput testID="person-chat-input" value={draft} onChangeText={(v) => { setDraft(v); setSendErr(null); }} placeholder={c.placeholder} placeholderTextColor={colors.mutedForeground} multiline maxLength={2000} editable={!sending}
            style={[ps.input, { flex: 1, maxHeight: 130, borderRadius: 22, backgroundColor: colors.glass, borderColor: colors.glassLine, color: colors.foreground, textAlign: ta }]} selectionColor={colors.primary} />
          <Pressable testID="person-chat-send" accessibilityRole="button" accessibilityLabel={c.send} accessibilityState={{ disabled: !canSend, busy: sending }} disabled={!canSend} onPress={() => void send()}
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: canSend ? colors.primary : colors.muted }}>
            {sending ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : <Ionicons name={isRTL ? 'arrow-back' : 'arrow-up'} size={19} color={canSend ? colors.primaryForeground : colors.mutedForeground} />}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </PeopleShell>
  );
}
