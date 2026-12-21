import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Brand, W } from '@/components/NexoraUI';
import { useContent } from '@/contexts/ContentContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { SIDEBAR_W } from '@/hooks/useLayout';

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

/**
 * PC 웹 왼쪽 메뉴. 모바일 아래 탭과 같은 탭(같은 화면·같은 숨김 규칙)을 세로로 보여 준다.
 * 탭 목록·이름·아이콘·배지는 (tabs)/_layout.tsx 의 설정을 그대로 쓴다.
 */
export function SideNav({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const colors = useColors();
  const router = useRouter();
  const { locale, isRTL } = useLocale();
  const { features } = useContent();
  const makeTag = pick(locale, { ar: 'أنشئ', ko: '만들기', ja: '作る', zh: '创作', en: 'Create' });
  const make = pick(locale, { ar: 'أنشئ شخصية', ko: '캐릭터 만들기', ja: 'キャラクターを作る', zh: '创建角色', en: 'Create a character' });
  return (
    <View testID="side-nav" style={[styles.nav, { backgroundColor: colors.background, borderColor: colors.border }, isRTL ? { borderLeftWidth: StyleSheet.hairlineWidth } : { borderRightWidth: StyleSheet.hairlineWidth }]}>
      <View style={[styles.brand, isRTL && { alignItems: 'flex-end' }]}><Brand /></View>
      <View style={{ gap: 4 }}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key]!;
          if ((options as { hidden?: boolean }).hidden) return null;
          const focused = state.index === index;
          const color = focused ? colors.primary : colors.mutedForeground;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const badge = options.tabBarBadge;
          // 스튜디오는 만들기의 입구라 늘 눈에 띄게 (그라데이션 테두리 + '만들기' 표시)
          const star = route.name === 'studio';
          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable key={route.key} testID={options.tabBarButtonTestID} accessibilityRole="link" accessibilityState={{ selected: focused }} onPress={onPress}
              style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [styles.item, isRTL && { flexDirection: 'row-reverse' },
                { backgroundColor: focused ? colors.primarySoft : hovered || pressed ? colors.glass : 'transparent' },
                star && !focused ? { borderWidth: 1, borderColor: colors.primaryLine } : null]}>
              {options.tabBarIcon?.({ focused, color, size: 22 })}
              <Text style={{ flex: 1, color: focused ? colors.foreground : colors.secondaryForeground, fontSize: 15, fontWeight: focused ? W.bold : W.semibold, textAlign: isRTL ? 'right' : 'left' }}>{label}</Text>
              {star ? (
                <View style={styles.starTag}>
                  <LinearGradient colors={['#7c3aed', '#f2547f']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
                  <Text style={{ color: '#fff', fontSize: 10.5, fontWeight: W.bold }}>{makeTag}</Text>
                </View>
              ) : null}
              {badge !== undefined ? (
                <View style={[styles.badge, { backgroundColor: colors.primary }]}><Text style={{ color: colors.primaryForeground, fontSize: 11, fontWeight: W.bold }}>{String(badge)}</Text></View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {features.studio ? (
        <Pressable testID="side-nav-create" accessibilityRole="button" onPress={() => router.push('/studio-create')} style={({ pressed }) => [styles.create, { opacity: pressed ? 0.85 : 1 }]}>
          <LinearGradient colors={['#7c3aed', '#c026d3', '#f2547f']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <Ionicons name="sparkles" size={17} color="#fff" />
          <Text style={{ color: '#fff', fontSize: 14, fontWeight: W.bold }}>{make}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { width: SIDEBAR_W, height: '100%', paddingHorizontal: 14, paddingTop: 22, paddingBottom: 20 },
  brand: { paddingHorizontal: 10, marginBottom: 26 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 48, paddingHorizontal: 14, borderRadius: 14 },
  starTag: { borderRadius: 999, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 3 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  create: { marginTop: 22, height: 46, borderRadius: 23, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
