import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { peopleTopics, type PeopleAnalysis, type PeopleMe, type PeopleProfile, type PeopleProfileInput, type PeopleTopic } from '@nexora/shared';
import { useChat } from '@/contexts/ChatContext';
import { useColors } from '@/hooks/useColors';
import { peopleAction } from '@/lib/people-api';
import { Avatar, Chip, W } from '@/components/NexoraUI';
import { Btn, Note, Section, Segmented, Toggle, errText, ps, usePeopleLayout } from '@/components/people-ui';
import { mediaUri } from '@/lib/media';
import { topicLabel, type PeopleCopy } from '@/components/people-copy';

const blank = (lang: 'en' | 'ar'): PeopleProfileInput => ({ displayName: '', bio: '', language: lang, availability: 'ANYTIME', purpose: 'FRIENDSHIP', topics: [], enabled: false, analysisConsent: false });
const toInput = (p: PeopleProfile): PeopleProfileInput => ({ displayName: p.displayName, bio: p.bio, language: p.language, availability: p.availability, purpose: p.purpose, topics: p.topics, enabled: p.enabled, analysisConsent: p.analysisConsent });

export function PeopleProfileEditor({ me, copy, characterId }: { me: PeopleMe; copy: PeopleCopy; characterId?: string }) {
  const colors = useColors();
  const { locale, ta, row } = usePeopleLayout();
  const { threads } = useChat();
  const ko = locale === 'ko';
  const alive = useRef(true);
  const analysisSeq = useRef(0);
  useEffect(() => () => { alive.current = false; }, []);

  const [form, setForm] = useState<PeopleProfileInput>(() => (me.profile ? toInput(me.profile) : blank(locale === 'ar' ? 'ar' : 'en')));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'error' | 'accent'; text: string } | null>(null);
  const [threadId, setThreadId] = useState<string | undefined>(characterId);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<PeopleAnalysis | null>(null);
  const [analysisErr, setAnalysisErr] = useState<string | null>(null);

  const verified = me.age.verified && !!me.age.band;
  const adult = verified && me.age.band === 'ADULT';
  const savedConsent = !!me.profile?.analysisConsent;
  const set = <K extends keyof PeopleProfileInput>(k: K, v: PeopleProfileInput[K]) => { setMsg(null); setForm((f) => ({ ...f, [k]: v })); };

  // Downgrade choices the server would reject for this eligibility.
  useEffect(() => {
    setForm((f) => (!adult && f.purpose !== 'FRIENDSHIP') || (!verified && f.enabled) ? { ...f, purpose: adult ? f.purpose : 'FRIENDSHIP', enabled: verified ? f.enabled : false } : f);
  }, [adult, verified]);

  const toggleTopic = (t: PeopleTopic) => set('topics', form.topics.includes(t) ? form.topics.filter((x) => x !== t) : form.topics.length >= 8 ? form.topics : [...form.topics, t]);

  async function save(input = form) {
    if (input.displayName.trim().length < 2 || input.displayName.trim().length > 40) { setMsg({ tone: 'error', text: copy.nameShort }); return; }
    setSaving(true); setMsg(null);
    try {
      const result = await peopleAction<{ profile: PeopleProfile }>('me', 'PUT', { ...input, displayName: input.displayName.trim(), bio: input.bio.trim() });
      if (alive.current) { setForm(toInput(result.profile)); setMsg({ tone: 'accent', text: copy.saved }); }
    } catch (e) {
      if (alive.current) setMsg({ tone: 'error', text: errText(e, 'Save failed.') });
    } finally { if (alive.current) setSaving(false); }
  }

  async function setConsent(v: boolean) {
    set('analysisConsent', v);
    if (v) return;
    analysisSeq.current++;
    setForm(f => ({ ...f, analysisConsent: false, topics: savedConsent || analysis ? [] : f.topics }));
    setAnalysis(null); setAnalysisErr(null);
    // Withdrawals are sent right away against the saved profile, not unsaved edits.
    if (me.profile?.analysisConsent) {
      setSaving(true);
      try {
        await peopleAction('analysis-consent', 'PUT', { consent: false });
        if (alive.current) setMsg({ tone: 'accent', text: copy.consentOffSaved });
      } catch (e) {
        if (alive.current) { setForm(f => ({ ...f, analysisConsent: true, topics: form.topics })); setMsg({ tone: 'error', text: errText(e, 'Save failed.') }); }
      } finally { if (alive.current) setSaving(false); }
    }
  }

  const thread = threads.find((t) => t.character.id === threadId);
  const userTurns = useMemo(() => (thread ? thread.turns.filter((t) => t.role === 'user' && t.content.trim()).slice(-10).map((t) => ({ role: 'user' as const, content: t.content.trim().slice(0, 2000) })) : []), [thread]);

  async function analyze() {
    if (!savedConsent || !form.analysisConsent || userTurns.length === 0) return;
    const generation = ++analysisSeq.current;
    setAnalyzing(true); setAnalysisErr(null); setAnalysis(null);
    try {
      const r = await peopleAction<PeopleAnalysis>('analyze', 'POST', { consent: true, messages: userTurns });
      if (alive.current && generation === analysisSeq.current) setAnalysis(r);
    } catch (e) {
      if (alive.current && generation === analysisSeq.current) setAnalysisErr(errText(e, 'Preview failed.'));
    } finally { if (alive.current) setAnalyzing(false); }
  }

  const input = { backgroundColor: colors.background, borderColor: colors.glassLine, color: colors.foreground, textAlign: ta };
  const label = (t: string) => <Text style={{ color: colors.secondaryForeground, fontSize: 13, fontWeight: W.medium, marginBottom: 6, textAlign: ta }}>{t}</Text>;

  return (
    <>
      <Section title={copy.profile} hint={copy.profileHint} testID="people-profile">
        <View>
          {label(copy.name)}
          <TextInput testID="people-name" value={form.displayName} onChangeText={(v) => set('displayName', v)} maxLength={40} placeholderTextColor={colors.mutedForeground} style={[ps.input, input]} selectionColor={colors.primary} autoCorrect={false} />
        </View>
        <View>
          {label(copy.bio)}
          <TextInput testID="people-bio" value={form.bio} onChangeText={(v) => set('bio', v)} maxLength={300} multiline style={[ps.input, input, { minHeight: 76, textAlignVertical: 'top' }]} selectionColor={colors.primary} />
          <Text style={{ color: colors.mutedForeground, fontSize: 11.5, marginTop: 4, textAlign: ta }}>{form.bio.length}/300</Text>
        </View>
        <View>{label(copy.lang)}<Segmented testIDPrefix="people-lang" value={form.language} onChange={(v) => set('language', v)} options={[{ id: 'en', label: 'English' }, { id: 'ar', label: 'العربية' }]} /></View>
        <View>{label(copy.avail)}<Segmented testIDPrefix="people-avail" value={form.availability} onChange={(v) => set('availability', v)} options={[{ id: 'ANYTIME', label: copy.anytime }, { id: 'MORNING', label: copy.morning }, { id: 'EVENING', label: copy.evening }]} /></View>
        <View>{label(copy.purpose)}<Segmented testIDPrefix="people-purpose" value={form.purpose} onChange={(v) => set('purpose', v)} options={[{ id: 'FRIENDSHIP', label: copy.friendship }, { id: 'DATING', label: copy.dating, locked: !adult }, { id: 'BOTH', label: copy.both, locked: !adult }]} /></View>
        <View>
          {label(copy.topics)}
          <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 17, marginBottom: 8, textAlign: ta }}>{copy.topicsHint(form.topics.length)}</Text>
          <View style={[row, { flexWrap: 'wrap', gap: 6 }]}>
            {peopleTopics.map((t) => <Chip key={t} testID={`people-topic-${t}`} label={topicLabel(t, locale)} selected={form.topics.includes(t)} onPress={() => toggleTopic(t)} />)}
          </View>
        </View>
        <View style={{ height: 1, backgroundColor: colors.border }} />
        <Toggle testID="people-enabled" label={copy.enabled} body={verified ? copy.enabledBody : copy.enabledLocked} value={form.enabled} disabled={!verified} onChange={(v) => set('enabled', v)} />
        <Toggle testID="people-consent" label={copy.consent} body={copy.consentBody} value={form.analysisConsent} disabled={saving} onChange={(v) => void setConsent(v)} />
        {msg ? <Note testID="people-save-msg" tone={msg.tone} icon={msg.tone === 'error' ? 'alert-circle-outline' : 'checkmark-circle-outline'} text={msg.text} /> : null}
        <Btn testID="people-save" label={copy.save} busy={saving} onPress={() => void save()} />
      </Section>

      <Section title={copy.analysis} hint={copy.analysisHint} testID="people-analysis">
        {!form.analysisConsent ? <Note text={copy.consentBody} /> : !savedConsent ? <Note tone="accent" text={copy.consentSaveFirst} /> : threads.length === 0 ? <Note testID="people-no-threads" text={copy.noThreads} /> : (
          <>
            <Text style={{ color: colors.secondaryForeground, fontSize: 13, fontWeight: W.medium, textAlign: ta }}>{copy.pickThread}</Text>
            <View style={{ gap: 6 }}>
              {threads.map((t) => {
                const sel = t.character.id === threadId;
                return (
                  <Pressable key={t.character.id} testID={`people-thread-${t.character.id}`} accessibilityRole="radio" accessibilityState={{ checked: sel }} onPress={() => { analysisSeq.current++; setThreadId(t.character.id); setAnalysis(null); setAnalysisErr(null); }}
                    style={[row, { alignItems: 'center', gap: 10, padding: 8, borderRadius: 14, borderWidth: 1, borderColor: sel ? colors.primaryLine : colors.glassLine, backgroundColor: sel ? colors.primarySoft : 'transparent' }]}>
                    <Avatar portrait={t.character.portrait} name={ko ? (t.character.ko?.name ?? t.character.name) : locale === 'ja' ? (t.character.ja?.name ?? t.character.name) : locale === 'zh' ? (t.character.zh?.name ?? t.character.name) : locale === 'ar' ? (t.character.ar?.name ?? t.character.name) : t.character.name} size={32} uri={mediaUri(t.character.custom?.imageUrl ?? t.character.imageUrl)} />
                    <Text style={{ flex: 1, color: colors.foreground, fontSize: 14, textAlign: ta }}>{ko ? (t.character.ko?.name ?? t.character.name) : locale === 'ja' ? (t.character.ja?.name ?? t.character.name) : locale === 'zh' ? (t.character.zh?.name ?? t.character.name) : locale === 'ar' ? (t.character.ar?.name ?? t.character.name) : t.character.name} <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>· AI</Text></Text>
                  </Pressable>
                );
              })}
            </View>
            {thread ? <Note text={userTurns.length ? copy.sendCount(userTurns.length) : copy.noThreads} /> : null}
            <Btn testID="people-analyze" kind="quiet" icon="search-outline" label={copy.analyze} busy={analyzing} disabled={!thread || userTurns.length === 0} onPress={() => void analyze()} />
            {analysisErr ? <Note tone="error" icon="alert-circle-outline" text={analysisErr} /> : null}
            {analysis ? (
              <View testID="people-suggestions" style={{ gap: 8 }}>
                <Note text={copy.analysisHint} />
                {analysis.topics.length === 0 ? <Note text={copy.noSuggestions} /> : <>
                  <Text style={{ color: colors.secondaryForeground, fontSize: 13, fontWeight: W.medium, textAlign: ta }}>{copy.suggestions}</Text>
                  <View style={[row, { flexWrap: 'wrap', gap: 6 }]}>
                    {analysis.topics.map((t) => <Chip key={t} testID={`people-suggest-${t}`} label={topicLabel(t, locale)} selected={form.topics.includes(t)} onPress={() => toggleTopic(t)} />)}
                  </View>
                </>}
              </View>
            ) : null}
          </>
        )}
      </Section>
    </>
  );
}
