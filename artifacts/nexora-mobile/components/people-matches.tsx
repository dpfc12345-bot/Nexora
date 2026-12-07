import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { PeopleConnection, PeopleIntent, PeopleMe } from '@nexora/shared';
import { useColors } from '@/hooks/useColors';
import { peopleAction, usePeopleConnections, usePeopleRecommendations } from '@/lib/people-api';
import { Chip, Skeleton, W } from '@/components/NexoraUI';
import { Btn, Note, PersonMark, RealBadge, Section, Segmented, errText, usePeopleLayout } from '@/components/people-ui';
import { topicLabel, type PeopleCopy } from '@/components/people-copy';

export function PeopleMatches({ me, copy }: { me: PeopleMe; copy: PeopleCopy }) {
  const colors = useColors();
  const router = useRouter();
  const { ar, ta, row } = usePeopleLayout();
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const p = me.profile;
  const ready = !!p && p.enabled && me.age.verified && !!me.age.band;
  const intents: PeopleIntent[] = !p ? ['FRIENDSHIP'] : p.purpose === 'BOTH' ? ['FRIENDSHIP', 'DATING'] : [p.purpose];
  const [intent, setIntent] = useState<PeopleIntent>(intents[0]);
  const activeIntent = intents.includes(intent) ? intent : intents[0];
  const recs = usePeopleRecommendations(activeIntent, ready);
  const conns = usePeopleConnections(ready);
  const [busy, setBusy] = useState<string | null>(null);
  const [actErr, setActErr] = useState<string | null>(null);

  async function act(key: string, path: string, method: 'POST' | 'PUT', body: unknown) {
    setBusy(key); setActErr(null);
    try { await peopleAction(path, method, body); } catch (e) { if (alive.current) setActErr(errText(e, 'Action failed.')); }
    finally { if (alive.current) setBusy(null); }
  }

  if (!ready) return <Section title={copy.discover}><Note icon="lock-closed-outline" text={copy.notReady} /></Section>;

  const list = conns.data?.connections ?? [];
  const byUser = new Map(list.filter((c) => c.status === 'PENDING' || c.status === 'ACCEPTED').map((c) => [c.other.userId, c]));
  const active = list.filter((c) => c.status === 'PENDING' || c.status === 'ACCEPTED');
  const ended = list.filter((c) => c.status === 'DECLINED' || c.status === 'CLOSED');
  const skeleton = <View style={{ gap: 10 }}>{[0, 1].map((i) => <Skeleton key={i} style={{ height: 64, borderRadius: 14 }} />)}</View>;

  const connRow = (c: PeopleConnection) => {
    const st = c.status === 'ACCEPTED' ? copy.accepted : c.status === 'PENDING' ? (c.direction === 'INCOMING' ? copy.incoming : copy.outgoing) : copy.ended;
    return (
      <View key={c.id} testID={`people-conn-${c.id}`} style={{ gap: 10, paddingVertical: 4 }}>
        <View style={[row, { alignItems: 'center', gap: 10 }]}>
          <PersonMark name={c.other.displayName} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 15, textAlign: ta }}>{c.other.displayName}</Text>
            <Text style={{ color: c.status === 'PENDING' && c.direction === 'INCOMING' ? colors.accent : colors.mutedForeground, fontSize: 12.5, textAlign: ta }}>{st} · {c.intent === 'DATING' ? copy.intentD : copy.intentF}</Text>
          </View>
        </View>
        {c.status === 'PENDING' && c.direction === 'INCOMING' ? (
          <View style={[row, { gap: 8 }]}>
            <Btn testID={`people-accept-${c.id}`} label={copy.accept} busy={busy === c.id + 'a'} disabled={!!busy} onPress={() => void act(c.id + 'a', `requests/${encodeURIComponent(c.id)}`, 'PUT', { action: 'ACCEPT' })} style={{ flex: 1 }} />
            <Btn testID={`people-decline-${c.id}`} kind="quiet" label={copy.decline} busy={busy === c.id + 'd'} disabled={!!busy} onPress={() => void act(c.id + 'd', `requests/${encodeURIComponent(c.id)}`, 'PUT', { action: 'DECLINE' })} style={{ flex: 1 }} />
          </View>
        ) : c.status === 'PENDING' ? (
          <Btn testID={`people-cancel-${c.id}`} kind="quiet" label={copy.cancel} busy={busy === c.id + 'c'} disabled={!!busy} onPress={() => void act(c.id + 'c', `requests/${encodeURIComponent(c.id)}`, 'PUT', { action: 'CLOSE' })} />
        ) : c.status === 'ACCEPTED' ? (
          <View style={[row, { gap: 8 }]}>
            <Btn testID={`people-open-${c.id}`} icon="chatbubble-outline" label={copy.open} onPress={() => router.push(`/person-chat/${encodeURIComponent(c.id)}`)} style={{ flex: 1 }} />
            <Btn testID={`people-close-${c.id}`} kind="quiet" label={copy.close} busy={busy === c.id + 'x'} disabled={!!busy} onPress={() => void act(c.id + 'x', `requests/${encodeURIComponent(c.id)}`, 'PUT', { action: 'CLOSE' })} />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <>
      <Section title={copy.requests} hint={copy.poll} testID="people-connections">
        {actErr ? <Note tone="error" icon="alert-circle-outline" text={actErr} /> : null}
        {conns.isPending ? skeleton : conns.isError ? (
          <><Note tone="error" icon="alert-circle-outline" text={`${copy.connErr}: ${errText(conns.error, '')}`} /><Btn kind="quiet" label={copy.retry} onPress={() => void conns.refetch()} /></>
        ) : active.length === 0 ? <Note icon="people-outline" text={copy.noConnections} /> : active.map(connRow)}
        {ended.length > 0 ? <Text style={{ color: colors.mutedForeground, fontSize: 12, textAlign: ta }}>{copy.ended}: {ended.map((c) => c.other.displayName).join(', ')}</Text> : null}
      </Section>

      <Section title={copy.discover} hint={copy.discoverHint} testID="people-recommendations">
        {intents.length > 1 ? <Segmented testIDPrefix="people-intent" value={activeIntent} onChange={setIntent} options={[{ id: 'FRIENDSHIP', label: copy.intentF }, { id: 'DATING', label: copy.intentD }]} /> : null}
        {recs.isPending ? skeleton : recs.isError ? (
          <><Note tone="error" icon="alert-circle-outline" text={`${copy.recErr}: ${errText(recs.error, '')}`} /><Btn kind="quiet" label={copy.retry} onPress={() => void recs.refetch()} /></>
        ) : (recs.data?.people.length ?? 0) === 0 ? <Note testID="people-no-matches" icon="leaf-outline" text={copy.noPeople} /> : recs.data!.people.map((c, i) => {
          const existing = byUser.get(c.userId);
          return (
            <View key={c.userId} testID={`people-candidate-${c.userId}`} style={{ gap: 8, paddingTop: i ? 12 : 0, borderTopWidth: i ? 1 : 0, borderColor: colors.border }}>
              <View style={[row, { alignItems: 'center', gap: 10 }]}>
                <PersonMark name={c.displayName} size={44} />
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text numberOfLines={1} style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 15.5, textAlign: ta }}>{c.displayName}</Text>
                  <RealBadge />
                </View>
              </View>
              {c.bio ? <Text style={{ color: colors.secondaryForeground, fontSize: 14, lineHeight: 20, textAlign: ta, writingDirection: 'auto' }}>{c.bio}</Text> : null}
              {c.commonTopics.length ? (
                <View style={[row, { flexWrap: 'wrap', gap: 5, alignItems: 'center' }]}>
                  <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>{copy.common}:</Text>
                  {c.commonTopics.map((t) => <Chip key={t} label={topicLabel(t, ar)} />)}
                </View>
              ) : null}
              {c.reasons.filter(r => !r.startsWith('Shared interest:')).map((r) => <Text key={r} style={{ color: colors.mutedForeground, fontSize: 12.5, lineHeight: 18, textAlign: ta }}>{ar ? r === 'Shared conversation language' ? 'لغة محادثة مشتركة' : r === 'Similar preferred chat time' ? 'وقت محادثة مفضل متشابه' : r : r}</Text>)}
              <Btn testID={`people-request-${c.userId}`} kind={existing ? 'quiet' : 'primary'} label={existing ? (existing.status === 'ACCEPTED' ? copy.connected : copy.requested) : copy.request}
                disabled={!!existing || !!busy} busy={busy === c.userId} onPress={() => void act(c.userId, 'requests', 'POST', { targetId: c.userId, intent: activeIntent })} />
            </View>
          );
        })}
      </Section>
    </>
  );
}
