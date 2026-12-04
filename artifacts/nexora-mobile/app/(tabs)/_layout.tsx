import React from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/contexts/AuthContext';
import { useChat } from '@/contexts/ChatContext';
import { useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { AuthScreen } from '@/components/AuthScreen';
import { Brand, StatePanel, W } from '@/components/NexoraUI';

export default function TabsLayout() {
  const { status, error, retrySession } = useAuth();
  const { threads } = useChat();
  const { locale } = useLocale();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const ar = locale === 'ar';

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        <StatusBar style="dark" />
        <Brand />
        <ActivityIndicator color={colors.primary} />
        <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>{ar ? 'جارٍ استعادة جلستك' : 'Restoring your session'}</Text>
      </View>
    );
  }
  if (status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Brand />
        <StatePanel title={ar ? 'تعذّر التحقق من الجلسة' : 'Session check failed'} body={error || (ar ? 'تحقق من اتصالك وحاول مرة أخرى.' : 'Check your connection and try again.')} action={ar ? 'إعادة المحاولة' : 'Try again'} onAction={() => void retrySession()} testID="session-retry" />
      </View>
    );
  }
  if (status === 'signed-out') return <AuthScreen />;

  const webBottom = Platform.OS === 'web' ? 34 : insets.bottom;
  const activeChats = threads.length;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.mutedForeground,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          direction: ar ? 'rtl' : 'ltr',
          height: 60 + webBottom,
          paddingBottom: webBottom,
          paddingTop: 4,
        },
        tabBarLabelStyle: { fontSize: 11, lineHeight: 14, fontWeight: W.semibold },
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
          tabBarBadgeStyle: { backgroundColor: colors.accent, color: colors.accentForeground, fontSize: 10 },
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
