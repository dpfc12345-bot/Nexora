import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AUTHOR_LIMITS, type MyAuthorResponse } from '@nexora/shared';
import { AUTHOR_COPY } from '@/components/author-copy';
import { StatePanel, W } from '@/components/NexoraUI';
import { useAuth } from '@/contexts/AuthContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { useMyAuthorQuery } from '@/lib/api-hooks';
import { ApiError, apiRequest, queryClient } from '@/lib/query-client';

/** 내 작가 프로필 만들기·고치기 (회원만). 저장하면 작가 페이지로 간다. */
export default function AuthorEditScreen() {
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  const c = pick(locale, AUTHOR_COPY);
  const mine = useMyAuthorQuery(!!user);
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loaded = mine.data?.author;
  useEffect(() => { if (loaded) { setName(loaded.name); setBio(loaded.bio ?? ''); } }, [loaded?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/studio'));

  const save = async () => {
    if (busy) return;
    if ([...name.trim()].length < 2) { setError(c.nameShort); return; }
    setBusy(true); setError(null);
    try {
      const res = await apiRequest<MyAuthorResponse>('/v1/authors/me', { method: 'PUT', body: JSON.stringify({ name: name.trim(), ...(bio.trim() ? { bio: bio.trim() } : {}) }) });
      queryClient.setQueryData<MyAuthorResponse>(['/v1/authors/me'], { author: res.author });
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['/v1/authors'] }), queryClient.invalidateQueries({ queryKey: ['/v1/creator/public'] })]);
      if (res.author) router.replace(`/author/${res.author.id}`);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      setError(code === 'AUTHOR_REAL_PERSON_BLOCKED' ? c.blockedReal : code === 'AUTHOR_MINOR_BLOCKED' ? c.blockedMinor : code === 'INVALID_AUTHOR' ? c.nameShort : c.fail);
    } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style="light" />
      <View style={[styles.header, row, { paddingTop: topInset + 6, borderColor: colors.border }]}>
        <Pressable testID="author-edit-back" accessibilityRole="button" accessibilityLabel={c.back} onPress={goBack} style={styles.iconBtn}>
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={24} color={colors.foreground} />
        </Pressable>
        <Text style={{ flex: 1, color: colors.foreground, fontSize: 16, fontWeight: W.semibold, textAlign: ta }}>{c.editTitle}</Text>
      </View>
      {!user ? (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <StatePanel icon={<Ionicons name="person-circle-outline" size={22} color={colors.primary} />} title={c.editTitle} body={c.myGuest} action={c.signIn} onAction={() => router.push('/auth?mode=login')} testID="author-edit-signin" />
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, alignItems: 'center' }}>
          <View style={{ width: '100%', maxWidth: 560 }}>
            <Text style={{ color: colors.mutedForeground, fontSize: 13, lineHeight: 19, textAlign: ta }}>{c.editSub}</Text>
            <Text style={[styles.label, { color: colors.foreground, textAlign: ta }]}>{c.name}</Text>
            <TextInput testID="author-name-input" value={name} onChangeText={setName} maxLength={AUTHOR_LIMITS.name} placeholder={c.namePh} placeholderTextColor={colors.mutedForeground}
              style={[styles.input, { color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.glass, textAlign: ta }]} />
            <Text style={[styles.label, { color: colors.foreground, textAlign: ta }]}>{c.bio}</Text>
            <TextInput testID="author-bio-input" value={bio} onChangeText={setBio} maxLength={AUTHOR_LIMITS.bio} multiline placeholder={c.bioPh} placeholderTextColor={colors.mutedForeground}
              style={[styles.input, { minHeight: 88, textAlignVertical: 'top', color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.glass, textAlign: ta }]} />
            <Text style={{ color: colors.mutedForeground, fontSize: 11.5, marginTop: 4, textAlign: isRTL ? 'left' : 'right' }}>{[...bio].length}/{AUTHOR_LIMITS.bio}</Text>
            {error ? <Text testID="author-edit-error" accessibilityLiveRegion="polite" style={{ color: colors.destructive, fontSize: 13, marginTop: 10, textAlign: ta }}>{error}</Text> : null}
            <Pressable testID="author-save" accessibilityRole="button" disabled={busy} onPress={() => void save()} style={[styles.save, row, { backgroundColor: colors.primary, opacity: busy ? 0.7 : 1 }]}>
              {busy ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : null}
              <Text style={{ color: colors.primaryForeground, fontSize: 15, fontWeight: W.bold }}>{busy ? c.saving : c.save}</Text>
            </Pressable>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: W.semibold, marginTop: 18, marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
  save: { marginTop: 20, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', gap: 8 },
});
