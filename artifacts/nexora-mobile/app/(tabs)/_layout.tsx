import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useChat } from '@/contexts/ChatContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { W } from '@/components/NexoraUI';

export default function TabsLayout() {
  const { threads } = useChat();
  const { locale } = useLocale();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const ar = locale === 'ar';

  const webBottom = Platform.OS === 'web' ? 34 : insets.bottom;
  const activeChats = threads.length;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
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
          title: ar ? 'اكتشف' : 'Discover',
          tabBarButtonTestID: 'tab-discover',
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'compass' : 'compass-outline'} size={23} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="chats"
        options={{
          title: ar ? 'المحادثات' : 'Chats',
          tabBarButtonTestID: 'tab-chats',
          tabBarBadge: activeChats > 0 ? activeChats : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.primary, color: colors.primaryForeground, fontSize: 10 },
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'chatbubbles' : 'chatbubbles-outline'} size={23} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: ar ? 'الحساب' : 'Account',
          tabBarButtonTestID: 'tab-account',
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'person-circle' : 'person-circle-outline'} size={24} color={color as string} />,
        }}
      />
    </Tabs>
  );
}
