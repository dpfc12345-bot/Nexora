/**
 * Avatar / Voice 계층 (Conversation Intelligence와 분리).
 * 텍스트 응답은 기존 대화 엔진이 만들고, 이 계층은 그 텍스트를 "목소리 + 얼굴"로 표현만 한다.
 *
 * 공급자 교체 지점:
 *  - mock  : 브라우저 Web Speech API + CSS/SVG 아바타 (서버 호출·비용 없음, 기본값)
 *  - live  : 승인된 외부 업체 1곳 (AvatarProvider 구현을 추가해 등록)
 */
export type AvatarMode = 'mock' | 'live';
export type SpeechLang = 'en' | 'ar';

/** live 공급자가 구현해야 하는 인터페이스 (업체 승인 후 구현) */
export interface AvatarProvider {
  readonly name: string;
  /** 1분당 예상 비용 (USD) — 사용량 화면의 추정 비용 계산용 */
  readonly estUsdPerMinute: number;
  /**
   * 메시지 하나를 말하는 짧은 세션/클립을 만든다.
   * 같은 cacheKey는 다시 생성하지 않는다(중복 생성 금지). 재생이 끝나면 세션을 닫는다.
   */
  speak(input: {
    cacheKey: string;
    text: string;
    lang: SpeechLang;
    signal?: AbortSignal;
  }): Promise<{ mediaUrl: string; seconds: number; cached: boolean }>;
}

export interface UsageTotals {
  sessions: number;
  clips: number;
  cachedReplays: number;
  chars: number;
  seconds: number;
  estUsd: number;
}
