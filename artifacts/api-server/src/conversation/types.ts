import type { CompanionMode } from '@nexora/shared';
import type { ContentLevel } from '@nexora/prompt-rules';
import type { CharacterPersona, ChatTiming, CompanionGender, Lang, UserGender } from '@nexora/prompt-rules';
import type { ChatMessage } from '../ai/types';

/** 채팅 규칙 타입은 @nexora/prompt-rules (packages/prompt-rules/src/chat/types.ts) */
export type {
  Act, CharacterPersona, ChatTiming, CompanionGender, Emotion, Intent, Lang, RelationshipRole, ReplyShape, ResponsePlan, TurnAnalysis, UserGender,
} from '@nexora/prompt-rules';

export interface ConversationOptions {
  mode?: CompanionMode;
  /** 이 캐릭터로서 대화 (없으면 모드 카드의 기본 동반자) */
  character?: CharacterPersona;
  companionGender?: CompanionGender;
  userGender?: UserGender;
  /** 아랍어 방언 (기본 white) */
  arabicDialect?: 'white' | 'saudi';
  /** 앱 언어 (메시지로 언어 판단이 어려울 때) */
  appLocale?: Lang;
  /** 이 대화의 오래된 부분을 요약한 기억 메모 */
  memory?: string;
  /** 장기 기억 RAG: 서버 DB에서 이번 턴과 관련해 골라온 기억 (로그인 유저) */
  recalled?: string;
  /** 시간 감각: 직전 메시지 이후 지난 시간, 사용자 현지 시각 */
  timing?: ChatTiming;
  maxOutputTokens?: number;
  /** 이 대화만 다른 temperature (크리에이터 '창의성' 설정). 없으면 서버 설정 */
  temperature?: number;
  signal?: AbortSignal;
}

export interface OrchestratorConfig {
  contentLevel?: ContentLevel;
  /** 대화 답장 temperature (없으면 LLM 서버 기본값) */
  temperature?: number;
}

export type { ChatMessage };
