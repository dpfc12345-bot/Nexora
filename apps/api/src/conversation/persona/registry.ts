import { COMPANION_MODES, DEFAULT_COMPANION_MODE, type CompanionMode } from '@nexora/shared';
import { bestFriend } from './companion-modes/best-friend';
import { caring } from './companion-modes/caring';
import { emotionalSupport } from './companion-modes/emotional-support';
import { playful } from './companion-modes/playful';
import { romantic } from './companion-modes/romantic';
import type { CompanionModeCard } from './types';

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
