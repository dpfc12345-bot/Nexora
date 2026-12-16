import { Platform, useWindowDimensions } from 'react-native';

/** PC 웹 왼쪽 메뉴 폭 */
export const SIDEBAR_W = 240;
/** 이 폭부터 PC 화면 (왼쪽 메뉴 + 넓은 본문) */
export const WIDE_MIN = 1024;

/**
 * 모바일·PC 웹 공통 화면 크기. 같은 화면 코드를 쓰고, PC(웹, 1024px 이상)에서는
 * 아래 탭 대신 왼쪽 메뉴가 나오고 본문(contentWidth)은 그만큼 좁아진다.
 */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= WIDE_MIN;
  return { wide, width, height, contentWidth: wide ? width - SIDEBAR_W : width };
}
