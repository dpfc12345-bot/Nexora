import type { CompanionMode } from '@nexora/shared';
import type { CompanionGender, Lang } from '../types';

/** 한 번의 주고받기 예시 (말투 시범용, 그대로 복사하지 않도록 지시) */
export interface ExampleExchange {
  user: string;
  ai: string;
}

export interface LanguageVoice {
  /** 말투/문체 지시 (영문) */
  register: string;
  /** 자연스럽게 섞을 수 있는 표현 (과용 금지) */
  habits: string[];
  examples: ExampleExchange[];
}

/**
 * Companion 모드 카드 (Persona Engine).
 * 성격/말투/관계 표현만 정의하고, 정체성·안전·콘텐츠 정책은 공통 계층에서 강제한다.
 * 새 모드 추가: companion-modes/<mode>.ts 작성 → registry 등록 → shared COMPANION_MODES 추가.
 */
export interface CompanionModeCard {
  mode: CompanionMode;
  /** 사용자가 이름을 물을 때만 사용 */
  name: Record<Lang, string>;
  defaultGender: CompanionGender;
  /** 이 모드가 사용자에게 어떤 존재인지 (영문) */
  essence: string;
  traits: string[];
  humor: string;
  /** 애정/친밀감 표현 방식 */
  closeness: string;
  /** 이 모드에서 특히 하지 말아야 할 것 */
  avoid: string[];
  voices: Record<Lang, LanguageVoice>;
}
