/** 응답 언어. 사용자의 최신 메시지 언어를 따르며, 이 세 언어는 정체성 문구가 고정되어 있다. */
export type ReplyLanguage = 'ko' | 'en' | 'ar';

/**
 * AI 페르소나 정의.
 * 공통 정체성/안전 규칙(core-prompt.ts)은 모든 페르소나에 강제로 적용되고,
 * 페르소나는 말투·역할·대화 스타일만 바꾼다. 새 페르소나는 personas/ 에 파일을 추가하고
 * registry.ts 에 등록하면 된다.
 */
export interface PersonaDefinition {
  /** 내부 식별자 (API 요청의 persona 값) */
  id: string;
  /** 사용자에게 보이는 이름. 정체성 유지를 위해 항상 "NEXORA"를 포함한다. */
  displayName: Record<ReplyLanguage, string>;
  /** 이 페르소나의 역할 (영문, 프롬프트에 삽입) */
  role: string;
  /** 말투/성격 키워드 */
  tone: string[];
  /** 페르소나 고유 대화 규칙 (공통 규칙에 추가됨, 공통 규칙을 완화할 수 없음) */
  styleRules: string[];
  /** 기본 응답 길이 지침 */
  replyLength: 'short' | 'medium';
}

/** 대화마다 바뀌는 맥락 (향후 프로필/매칭 정보 연동 지점) */
export interface ConversationContext {
  /** 사용자가 앱에서 선택한 언어 (응답 언어의 기본값, 사용자가 다른 언어로 쓰면 그 언어를 따름) */
  appLocale?: ReplyLanguage;
  /** 사용자 표시 이름 (선택) */
  userDisplayName?: string;
}
