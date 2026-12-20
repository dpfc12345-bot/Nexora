import React from 'react';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { StatePanel } from '@/components/NexoraUI';

/** 어드민이 기능을 꺼 두었을 때 (링크로 직접 들어온 경우) 보여 주는 안내 */
export function FeatureOff({ testID = 'feature-off' }: { testID?: string }) {
  const { locale } = useLocale();
  const colors = useColors();
  const router = useRouter();
  const copy = pick(locale, {
    en: { title: 'Not available right now', body: 'This feature is turned off for the moment. Please check back later.', home: 'Back to Discover' },
    ko: { title: '지금은 이용할 수 없어요', body: '이 기능은 잠시 꺼져 있어요. 나중에 다시 확인해 주세요.', home: '발견으로 돌아가기' },
    ja: { title: '現在ご利用いただけません', body: 'この機能は一時的にオフになっています。しばらくしてからもう一度お試しください。', home: '「見つける」に戻る' },
    zh: { title: '暂时无法使用', body: '该功能暂时关闭，请稍后再来看看。', home: '返回发现' },
    ar: { title: 'غير متاح حاليًا', body: 'هذه الميزة متوقفة مؤقتًا. يُرجى المحاولة لاحقًا.', home: 'العودة إلى الاكتشاف' },
  });
  return <StatePanel testID={testID} icon={<Ionicons name="pause-circle-outline" size={22} color={colors.primary} />} title={copy.title} body={copy.body} action={copy.home} onAction={() => router.replace('/')} />;
}

/** 화면 전체용 (탭·단독 화면) */
export function FeatureOffScreen({ testID }: { testID?: string }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const top = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: top, justifyContent: 'center' }}>
      <FeatureOff testID={testID} />
    </View>
  );
}
