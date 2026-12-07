import type { CompanionMode } from '@nexora/shared';
import type { ContentLevel } from '../ai/persona/content-policy';
import type { ChatMessage } from '../ai/types';

export type Lang = 'ko' | 'en' | 'ar';
export type CompanionGender = 'female' | 'male' | 'neutral';
export type UserGender = 'female' | 'male' | 'unspecified';

/** 사용자가 대화에서 정한 관계 */
export type RelationshipRole = 'girlfriend' | 'boyfriend' | 'partner' | 'best-friend' | 'friend';

/** 이번 턴의 주 의도 (우선순위 순) */
export type Intent =
  | 'closing'
  | 'identity_question'
  | 'relationship_framing'
  | 'advice_request'
  | 'service_question'
  | 'loneliness'
  | 'affection'
  | 'smalltalk';

export type Emotion = 'lonely' | 'sad' | 'affectionate' | 'happy' | 'neutral';

export interface TurnAnalysis {
  lang: Lang;
  primary: Intent;
  /** 감지된 모든 의도 */
  intents: Intent[];
  emotion: Emotion;
  /** 대화 내역 전체에서 사용자가 정한 관계 (가장 최근 것) */
  relationship?: RelationshipRole;
  /** 직전 AI 응답들 중 질문으로 끝난 비율 (최근 3개 기준) */
  recentQuestionRate: number;
  /** 직전 AI 응답이 질문으로 끝났는지 */
  lastReplyEndedWithQuestion: boolean;
  safety: { possibleMinor: boolean; crisis: boolean };
}

/** 이번 턴에 할 대화 행동 */
export type Act =
  | 'farewell'
  | 'honest_ai_answer'
  | 'accept_role'
  | 'reciprocate_affection'
  | 'be_present'
  | 'empathize'
  | 'react'
  | 'tease'
  | 'help'
  | 'inform';

export interface ResponsePlan {
  acts: Act[];
  /** 권장 최대 문장 수 */
  maxSentences: number;
  allowQuestion: boolean;
  allowAdvice: boolean;
  allowList: boolean;
  /** NEXORA/앱 기능 언급 허용 (서비스 질문일 때만) */
  allowServiceMention: boolean;
  /** 자기 이름/정체 언급 허용 (정체성 질문일 때만) */
  allowSelfIntro: boolean;
}

export interface ConversationOptions {
  mode?: CompanionMode;
  companionGender?: CompanionGender;
  userGender?: UserGender;
  /** 아랍어 방언 (기본 white) */
  arabicDialect?: 'white' | 'saudi';
  /** 앱 언어 (메시지로 언어 판단이 어려울 때) */
  appLocale?: Lang;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}

export interface OrchestratorConfig {
  contentLevel?: ContentLevel;
}

export type { ChatMessage };
