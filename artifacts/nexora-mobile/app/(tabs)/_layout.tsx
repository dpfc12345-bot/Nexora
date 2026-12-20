import React from 'react';
import { Platform, StyleSheet } from 'react-native';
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
        name="studio"
        options={{
          title: pick(locale, { ar: 'الاستوديو', ko: '스튜디오', ja: 'スタジオ', zh: '工作室', en: 'Studio' }),
          tabBarButtonTestID: 'tab-studio',
          // 어드민이 스튜디오를 끄면 탭을 숨긴다
          href: features.studio ? undefined : null,
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'color-palette' : 'color-palette-outline'} size={23} color={color as string} />,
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
        name="videos"
        options={{
          title: pick(locale, { ar: 'الفيديوهات', ko: '영상모음', ja: '動画', zh: '视频合集', en: 'Videos' }),
          tabBarButtonTestID: 'tab-videos',
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'film' : 'film-outline'} size={23} color={color as string} />,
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
