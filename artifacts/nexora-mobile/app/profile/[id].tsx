import React from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useCharacterQuery } from '@/lib/api-hooks';
import { useChat } from '@/contexts/ChatContext';
import { useAuth } from '@/contexts/AuthContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { Brand, LocaleToggle, Portrait, StatePanel } from '@/components/NexoraUI';

export default function ProfileScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const { status, retrySession, error: authError } = useAuth();
  const profile = useCharacterQuery(status === 'signed-in' ? id : undefined);
  const router = useRouter();
  const chat = useChat();
  const hasChat = !!(id && chat.getThread(id)?.turns.length);
  const colors = useColors();
  const { locale, isRTL, fonts } = useLocale();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;
  const ar = locale === 'ar';
  const copy = ar
    ? { back: 'العودة', retry: 'إعادة المحاولة', error: 'تعذّر تحميل الملف الشخصي', ai: 'شخصية خيالية ومُنشأة بالذكاء الاصطناعي', age: 'سنة', interests: 'الاهتمامات', personality: 'الشخصية', relation: 'أسلوب العلاقة', conversation: 'أسلوب المحادثة', language: 'اللغة واللهجة', about: 'نبذة', chat: 'ابدأ المحادثة', resume: 'تابع المحادثة', note: 'محادثة معاينة تجريبية، تُمسح عند إعادة تشغيل التطبيق.', unavailable: 'هذا الملف الشخصي غير متاح الآن.', login: 'سجّل الدخول لعرض الملفات الشخصية.' }
    : { back: 'Back to discovery', retry: 'Try again', error: 'Profile could not load', ai: 'Fictional, AI-generated character', age: 'years old', interests: 'Interests', personality: 'Personality', relation: 'Relationship style', conversation: 'Conversation style', language: 'Language & dialect', about: 'About', chat: 'Start chat', resume: 'Continue chat', note: 'Preview mock chat. Resets when the app restarts.', unavailable: 'This profile is not available right now.', login: 'Sign in to view profiles.' };
  const textAlign = isRTL ? 'right' as const : 'left' as const;

  if (status === 'loading') return <View style={[styles.center, { backgroundColor: colors.background, paddingTop: topInset }]}><Brand /><ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} /></View>;
  if (status === 'error') return <View style={[styles.center, { backgroundColor: colors.background, paddingTop: topInset }]}><Brand /><StatePanel title={copy.error} body={authError || copy.unavailable} action={copy.retry} onAction={() => void retrySession()} testID="profile-session-retry" /></View>;
  if (status === 'signed-out') return <View style={[styles.center, { backgroundColor: colors.background, paddingTop: topInset }]}><Brand /><StatePanel title={copy.error} body={copy.login} action={copy.back} onAction={() => router.replace('/')} /></View>;
  if (!id) return <View style={[styles.center, { backgroundColor: colors.background, paddingTop: topInset }]}><Brand /><StatePanel title={copy.error} body={copy.unavailable} action={copy.back} onAction={() => router.back()} /></View>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="dark" />
      <View style={[styles.header, { backgroundColor: colors.card, borderColor: colors.border }, isRTL && styles.rowRTL]}>
        <Pressable testID="profile-back" accessibilityRole="button" accessibilityLabel={copy.back} onPress={() => router.back()} style={[styles.backButton, isRTL && styles.rowRTL]}><Ionicons name={isRTL ? 'arrow-forward' : 'arrow-back'} size={20} color={colors.foreground} /><Text style={{ color: colors.foreground, fontFamily: fonts.medium }}>{copy.back}</Text></Pressable>
        <View style={[styles.headerRight, isRTL && styles.rowRTL]}><Brand compact /><LocaleToggle /></View>
      </View>
      {profile.isPending ? <ScrollView contentContainerStyle={styles.skeletonContent}><View style={[styles.skeletonHero, { backgroundColor: colors.muted }]} /><ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} /></ScrollView>
        : profile.isError || !profile.data ? <View style={styles.center}><StatePanel title={copy.error} body={(profile.error as Error)?.message || copy.unavailable} action={copy.retry} onAction={() => void profile.refetch()} testID="profile-retry" /></View>
         : <ScrollView contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
             <View style={[styles.hero, { backgroundColor: colors.secondary }]}><Portrait portrait={profile.data.portrait} name={profile.data.name} /><View style={[styles.heroShade, { backgroundColor: colors.imageOverlay }]} />
               <View style={[styles.aiBadge, { backgroundColor: colors.imageBadge }, isRTL && styles.rowRTL]}><Text style={[styles.aiText, { color: colors.onImage }]}>AI</Text><Text style={{ color: colors.onImage, fontFamily: fonts.medium, fontSize: 10 }}>{copy.ai}</Text></View>
              <View style={[styles.heroIdentity, isRTL && { alignItems: 'flex-end' }]}>
                 <Text style={[styles.name, { color: colors.onImage, fontFamily: fonts.semibold, textAlign }]}>{profile.data.name}<Text style={[styles.age, { color: colors.onImageMuted, fontFamily: fonts.regular }]}> · {profile.data.age} {copy.age}</Text></Text>
                 <Text style={[styles.location, { color: colors.onImageSubtle, fontFamily: fonts.regular, textAlign }]}>{profile.data.city}, {profile.data.country}</Text>
              </View>
            </View>
            <View style={styles.details}>
              <Text style={[styles.occupation, { color: colors.primary, fontFamily: fonts.semibold, textAlign }]}>{profile.data.occupation}</Text>
              <Text style={[styles.sectionLabel, { color: colors.foreground, fontFamily: fonts.semibold, textAlign }]}>{copy.about}</Text>
              <Text style={[styles.bio, { color: colors.mutedForeground, fontFamily: fonts.regular, textAlign }]}>{profile.data.bio}</Text>
              <DetailRow label={copy.interests}><View style={[styles.tags, isRTL && styles.rowRTL]}>{profile.data.interests.map((interest) => <View key={interest} style={[styles.tag, { backgroundColor: colors.secondary, borderColor: colors.border }]}><Text style={{ color: colors.primary, fontFamily: fonts.medium }}>{interest}</Text></View>)}</View></DetailRow>
              <DetailRow label={copy.personality}>{profile.data.personality}</DetailRow>
              <DetailRow label={copy.relation}>{profile.data.relationshipStyle}</DetailRow>
              <DetailRow label={copy.conversation}>{profile.data.conversationStyle}</DetailRow>
              <DetailRow label={copy.language}>{`${profile.data.language} · ${profile.data.dialect}`}</DetailRow>
            </View>
          </ScrollView>}
      {profile.data && <View style={[styles.cta, { backgroundColor: colors.card, borderColor: colors.border, paddingBottom: bottomInset + 12 }]}>
        <Pressable testID="profile-start-chat" accessibilityRole="button" accessibilityLabel={`${hasChat ? copy.resume : copy.chat}, ${profile.data.name}`} onPress={() => router.push(`/chat/${profile.data.id}`)} style={[styles.ctaButton, { backgroundColor: colors.primary }, isRTL && styles.rowRTL]}>
          <Ionicons name="chatbubble-ellipses-outline" size={19} color={colors.primaryForeground} />
          <Text style={{ color: colors.primaryForeground, fontFamily: fonts.semibold, fontSize: 16 }}>{hasChat ? copy.resume : copy.chat}</Text>
        </Pressable>
        <Text style={{ color: colors.mutedForeground, fontFamily: fonts.regular, fontSize: 11, textAlign: 'center', marginTop: 7 }}>{copy.note}</Text>
      </View>}
    </View>
  );
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  const colors = useColors();
  const { fonts, isRTL } = useLocale();
  return <View style={[styles.detailRow, { borderColor: colors.border }, isRTL && styles.rowRTL]}>
    <Text style={[styles.rowLabel, { color: colors.mutedForeground, fontFamily: fonts.regular, textAlign: isRTL ? 'right' : 'left' }]}>{label}</Text>
    <View style={styles.rowValue}>{typeof children === 'string' ? <Text style={{ color: colors.foreground, fontFamily: fonts.regular, textAlign: isRTL ? 'right' : 'left', lineHeight: 22 }}>{children}</Text> : children}</View>
  </View>;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  header: { minHeight: 60, borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowRTL: { flexDirection: 'row-reverse' },
  backButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hero: { height: 360, overflow: 'hidden' },
  heroShade: { position: 'absolute', left: 0, right: 0, bottom: 0, top: '52%' },
  aiBadge: { position: 'absolute', left: 16, top: 16, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 20 },
  aiText: { fontWeight: '700', fontSize: 9 },
  heroIdentity: { position: 'absolute', bottom: 23, left: 22, right: 22 },
  name: { fontSize: 29 },
  age: { fontSize: 14 },
  location: { fontSize: 13, marginTop: 5 },
  details: { paddingHorizontal: 22, paddingTop: 22 },
  occupation: { fontSize: 13 },
  sectionLabel: { fontSize: 18, marginTop: 25, marginBottom: 8 },
  bio: { fontSize: 14, lineHeight: 23, marginBottom: 20 },
  detailRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 15, flexDirection: 'row', gap: 16 },
  rowLabel: { width: '34%', fontSize: 12, lineHeight: 20 },
  rowValue: { flex: 1 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  tag: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 6 },
  cta: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18, paddingTop: 12 },
  ctaButton: { minHeight: 52, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  skeletonContent: { padding: 20 },
  skeletonHero: { height: 390, borderRadius: 20 },
});
