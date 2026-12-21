import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useChat } from '@/contexts/ChatContext';
import { useContent } from '@/contexts/ContentContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { W } from '@/components/NexoraUI';
import { SideNav } from '@/components/SideNav';
import { useLayout } from '@/hooks/useLayout';

export default function TabsLayout() {
  const { threads } = useChat();
  const { features } = useContent();
  const { locale } = useLocale();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const ar = locale === 'ar';
  // PC 웹: 아래 탭 대신 왼쪽(아랍어는 오른쪽) 메뉴
  const { wide } = useLayout();

  const webBottom = Platform.OS === 'web' ? Math.max(insets.bottom, 6) : insets.bottom;
  const activeChats = threads.length;
  const studioLabel = pick(locale, { ar: 'الاستوديو', ko: '스튜디오', ja: 'スタジオ', zh: '工作室', en: 'Studio' });
  return (
    <Tabs
      tabBar={wide ? (props) => <SideNav {...props} /> : undefined}
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? (ar ? 'right' : 'left') : 'bottom',
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.mutedForeground,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          direction: ar ? 'rtl' : 'ltr',
          height: 64 + webBottom,
          paddingBottom: webBottom,
          paddingTop: 6,
          borderTopWidth: StyleSheet.hairlineWidth,
        },
        tabBarLabelStyle: { fontSize: 11, lineHeight: 15, fontWeight: W.semibold, paddingBottom: 2 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: pick(locale, { ar: 'اكتشف', ko: '발견', ja: '見つける', zh: '发现', en: 'Discover' }),
          tabBarButtonTestID: 'tab-discover',
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'compass' : 'compass-outline'} size={23} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="videos"
        options={{
          title: pick(locale, { ar: 'المقاطع', ko: '숏츠', ja: 'ショート', zh: '短视频', en: 'Shorts' }),
          tabBarButtonTestID: 'tab-videos',
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'play-circle' : 'play-circle-outline'} size={23} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="studio"
        options={{
          title: studioLabel,
          tabBarButtonTestID: 'tab-studio',
          // 어드민이 스튜디오를 끄면 탭을 숨긴다
          href: features.studio ? undefined : null,
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'color-palette' : 'color-palette-outline'} size={23} color={color as string} />,
          // 모바일: 가운데 떠 있는 큰 버튼 (PC 왼쪽 메뉴는 SideNav 가 따로 강조한다)
          ...(wide ? {} : {
            tabBarButton: (props) => (
              <Pressable testID="tab-studio" accessibilityRole="button" accessibilityState={props.accessibilityState} accessibilityLabel={studioLabel} onPress={props.onPress} onLongPress={props.onLongPress} style={styles.centerWrap}>
                <View style={[styles.centerRing, { backgroundColor: colors.background }]}>
                  <LinearGradient colors={['#7c3aed', '#c026d3', '#f2547f']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.centerBtn}>
                    <Ionicons name="color-palette" size={24} color="#fff" />
                  </LinearGradient>
                </View>
                <Text style={{ fontSize: 11, lineHeight: 15, fontWeight: W.bold, color: props.accessibilityState?.selected ? colors.primary : colors.foreground }}>{studioLabel}</Text>
              </Pressable>
            ),
          }),
        }}
      />
      <Tabs.Screen
        name="chats"
        options={{
          title: pick(locale, { ar: 'المحادثات', ko: '채팅', ja: 'チャット', zh: '聊天', en: 'Chats' }),
          tabBarButtonTestID: 'tab-chats',
          tabBarBadge: activeChats > 0 ? activeChats : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.primary, color: colors.primaryForeground, fontSize: 10 },
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'chatbubbles' : 'chatbubbles-outline'} size={23} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: pick(locale, { ar: 'الحساب', ko: '계정', ja: 'アカウント', zh: '我的', en: 'Account' }),
          tabBarButtonTestID: 'tab-account',
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'person-circle' : 'person-circle-outline'} size={24} color={color as string} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 2 },
  centerRing: { width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', marginTop: -26, marginBottom: 1 },
  centerBtn: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
