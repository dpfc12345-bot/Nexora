import React, { useEffect } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { IntroSplash } from '@/components/IntroSplash';
import { TastePicker } from '@/components/TastePicker';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { AuthProvider } from '@/contexts/AuthContext';
import { ChatProvider } from '@/contexts/ChatContext';
import { MyCharactersProvider } from '@/contexts/MyCharactersContext';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { AudienceProvider } from '@/contexts/AudienceContext';
import { LocaleProvider } from '@/contexts/LocaleContext';
import { ContentProvider } from '@/contexts/ContentContext';
import { MaintenanceGate } from '@/components/MaintenanceGate';
import { queryClient } from '@/lib/query-client';

SplashScreen.preventAutoHideAsync();

function RootLayoutNav() {
  return (
    <Stack screenOptions={{ headerShown: false, headerBackTitle: 'Back' }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="profile/[id]" />
      <Stack.Screen name="world/[id]" />
      <Stack.Screen name="chat/[id]" />
      <Stack.Screen name="people" />
      <Stack.Screen name="person-chat/[id]" />
      <Stack.Screen name="creator" options={{ headerShown: false }} />
      <Stack.Screen name="studio-create" />
      <Stack.Screen name="studio-interview" />
      <Stack.Screen name="studio-edit" />
      <Stack.Screen name="author/[id]" />
      <Stack.Screen name="author-edit" />
      <Stack.Screen name="world-edit" />
      <Stack.Screen name="world-market" />
      <Stack.Screen name="uworld/[id]" />
      <Stack.Screen name="auth" options={{ presentation: 'modal', headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({});

  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <LocaleProvider>
            <ContentProvider>
            <AuthProvider>
              <AudienceProvider>
              <PreferencesProvider>
              <ChatProvider>
              <MyCharactersProvider>
                <GestureHandlerRootView style={{ flex: 1 }}>
                  <KeyboardProvider>
                    <RootLayoutNav />
                    <TastePicker />
                    <IntroSplash />
                    <MaintenanceGate />
                  </KeyboardProvider>
                </GestureHandlerRootView>
              </MyCharactersProvider>
              </ChatProvider>
              </PreferencesProvider>
              </AudienceProvider>
            </AuthProvider>
            </ContentProvider>
          </LocaleProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
