import { COMPANION_MODES, DEFAULT_COMPANION_MODE, type CompanionMode } from '@nexora/shared';
import {
  bestFriend, caring, emotionalSupport, playful, romantic,
  type CompanionMode as RulesCompanionMode, type CompanionModeCard,
} from '@nexora/prompt-rules';

/** 모드 카드는 @nexora/prompt-rules (chat/modes). 앱의 모드 목록과 규칙 패키지의 모드 목록이 같아야 한다 */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
const MODES_MATCH: Same<CompanionMode, RulesCompanionMode> = true;
void MODES_MATCH;

const CARDS: Record<CompanionMode, CompanionModeCard> = {
  romantic,
  caring,
  playful,
  'best-friend': bestFriend,
  'emotional-support': emotionalSupport,
};

export { DEFAULT_COMPANION_MODE };

export function getModeCard(mode: CompanionMode = DEFAULT_COMPANION_MODE): CompanionModeCard {
  return CARDS[mode];
}

export function listModes(): readonly CompanionMode[] {
  return COMPANION_MODES;
}
