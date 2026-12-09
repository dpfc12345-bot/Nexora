import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { PeopleMe } from '@nexora/shared';
import { useAuth } from '@/contexts/AuthContext';
import { useColors } from '@/hooks/useColors';
import { peopleAction, usePeopleMe } from '@/lib/people-api';
import { Skeleton, StatePanel, W, dateLocale } from '@/components/NexoraUI';
import { Btn, Note, PeopleShell, Section, errText, usePeopleLayout } from '@/components/people-ui';
import { peopleCopy, type PeopleCopy } from '@/components/people-copy';
import { PeopleProfileEditor } from '@/components/people-profile';
import { PeopleMatches } from '@/components/people-matches';
import { useContent } from '@/contexts/ContentContext';
import { FeatureOff } from '@/components/FeatureOff';

const ID = /^[A-Za-z0-9_-]{1,64}$/;

export default function PeopleRoute() {
  const { user, status } = useAuth();
  const { locale } = usePeopleLayout();
  const copy = peopleCopy(locale);
  const params = useLocalSearchParams<{ characterId?: string }>();
  const characterId = typeof params.characterId === 'string' && ID.test(params.characterId) ? params.characterId : undefined;
  const { features } = useContent();
  if (!features.people) return <PeopleShell title={copy.title} testID="people-screen"><FeatureOff testID="people-off" /></PeopleShell>;
  return (
    <PeopleShell title={copy.title} subtitle={copy.subtitle} testID="people-screen">
      {user ? <PeopleBody key={user.id} copy={copy} characterId={characterId} /> : status === 'loading' ? <Loading /> : <Guest copy={copy} />}
    </PeopleShell>
  );
}

function Loading() {
  return <View style={{ padding: 16, gap: 12 }}>{[90, 160, 220].map((h) => <Skeleton key={h} style={{ height: h, borderRadius: 18 }} />)}</View>;
}

function Guest({ copy }: { copy: PeopleCopy }) {
  const colors = useColors();
  const router = useRouter();
  return (
    <ScrollView contentContainerStyle={{ padding: 16, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
      <StatePanel testID="people-guest-signin" icon={<Ionicons name="people-outline" size={22} color={colors.primary} />} title={copy.guestTitle} body={copy.guestBody} action={copy.signin} onAction={() => router.push('/auth?mode=login&next=people')} />
      <Btn testID="people-guest-register" kind="quiet" label={copy.register} onPress={() => router.push('/auth?mode=register&next=people')} />
      <Btn testID="people-guest-back" kind="quiet" label={copy.backAi} onPress={() => router.navigate('/')} style={{ marginTop: 10, borderColor: 'transparent' }} />
    </ScrollView>
  );
}

function PeopleBody({ copy, characterId }: { copy: PeopleCopy; characterId?: string }) {
  const me = usePeopleMe();
  const colors = useColors();
  if (me.isPending) return <Loading />;
  if (me.isError || !me.data) {
    return <View style={{ flex: 1, justifyContent: 'center' }}><StatePanel testID="people-retry" icon={<Ionicons name="cloud-offline-outline" size={22} color={colors.primary} />} title={copy.loadErr} body={errText(me.error, '')} action={copy.retry} onAction={() => void me.refetch()} /></View>;
  }
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 48, maxWidth: 600, width: '100%', alignSelf: 'center' }}>
      <Intro copy={copy} />
      <AgeStatus me={me.data} copy={copy} refreshing={me.isFetching} onRefresh={() => void me.refetch()} />
      {/* Keyed by saved profile presence so a leave/erase resets local drafts. */}
      <PeopleProfileEditor key={me.data.profile ? 'p' : 'none'} me={me.data} copy={copy} characterId={characterId} />
      <PeopleMatches me={me.data} copy={copy} />
      {me.data.profile ? <Leave copy={copy} /> : null}
    </ScrollView>
  );
}

function Intro({ copy }: { copy: PeopleCopy }) {
  const colors = useColors();
  const { ta } = usePeopleLayout();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.foreground, fontSize: 19, fontWeight: W.semibold, textAlign: ta }}>{copy.introTitle}</Text>
      <Text style={{ color: colors.secondaryForeground, fontSize: 14, lineHeight: 21, textAlign: ta }}>{copy.intro}</Text>
    </View>
  );
}

function AgeStatus({ me, copy, refreshing, onRefresh }: { me: PeopleMe; copy: PeopleCopy; refreshing: boolean; onRefresh: () => void }) {
  const { locale } = usePeopleLayout();
  const band = me.age.band;
  const verified = me.age.verified && !!band;
  const text = !verified ? copy.ageUnverified : band === 'ADULT' ? copy.ageAdult : copy.ageTeen(copy.bands[band!]);
  return (
    <Section title={copy.age} testID="people-age">
      <Note icon={verified ? 'shield-checkmark-outline' : 'time-outline'} tone={verified ? 'accent' : 'muted'} text={text} />
      {verified && me.age.verifiedUntil ? <Note icon="calendar-outline" text={copy.until(new Date(me.age.verifiedUntil).toLocaleDateString(dateLocale(locale)))} /> : null}
      <Btn testID="people-refresh" kind="quiet" icon="refresh" label={copy.refresh} busy={refreshing} onPress={onRefresh} />
    </Section>
  );
}

function Leave({ copy }: { copy: PeopleCopy }) {
  const { row } = usePeopleLayout();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  async function leave() {
    setBusy(true); setErr(null);
    try { await peopleAction('me', 'DELETE'); } catch (e) { if (alive.current) setErr(errText(e, 'Failed.')); }
    finally { if (alive.current) { setBusy(false); setConfirm(false); } }
  }
  return (
    <Section title={copy.leave} testID="people-leave-section">
      <Note icon="exit-outline" text={copy.leaveBody} />
      {err ? <Note tone="error" icon="alert-circle-outline" text={err} /> : null}
      {confirm ? (
        <View style={[row, { gap: 8 }]}>
          <Btn testID="people-leave-confirm" kind="danger" label={copy.leaveConfirm} busy={busy} onPress={() => void leave()} style={{ flex: 1 }} />
          <Btn testID="people-leave-cancel" kind="quiet" label={copy.leaveCancel} disabled={busy} onPress={() => setConfirm(false)} style={{ flex: 1 }} />
        </View>
      ) : <Btn testID="people-leave" kind="danger" label={copy.leave} onPress={() => setConfirm(true)} />}
    </Section>
  );
}
