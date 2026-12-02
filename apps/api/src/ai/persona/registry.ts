import { nexoraDefault } from './personas/nexora-default';
import type { PersonaDefinition } from './types';

/**
 * 페르소나 레지스트리.
 * 새 페르소나 추가: personas/<id>.ts 작성 → 아래 배열에 추가.
 * (예: 'nexora-coach' 연애 코치, 'nexora-icebreaker' 대화 시작 도우미)
 */
const PERSONAS: readonly PersonaDefinition[] = [nexoraDefault];

export const DEFAULT_PERSONA_ID = nexoraDefault.id;

const byId = new Map(PERSONAS.map((p) => [p.id, p]));

export function getPersona(id: string = DEFAULT_PERSONA_ID): PersonaDefinition | undefined {
  return byId.get(id);
}

export function listPersonaIds(): string[] {
  return [...byId.keys()];
}
