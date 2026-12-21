/**
 * 규칙이 읽는 최소한의 장면 모양. 앱의 VideoScene 이 그대로 들어맞는다 (다른 프로젝트에서는 이 모양만 맞추면 된다).
 */
export type PersonRole = 'character' | 'user' | 'other';

export interface ScenePerson {
  name: string;
  /** character = 우리 캐릭터, user = 대화 상대(파트너), other = 그 밖의 일반인 */
  who: PersonRole;
  appearance: string;
}

export interface SceneShot {
  start: number;
  end: number;
  action: string;
  camera?: string;
  line?: string;
  speaker?: 'character' | 'partner';
  /** 대사를 어떻게 말하는지 (예: teasing whisper) */
  delivery?: string;
}

export interface SceneLike {
  style: 'anime' | 'realistic';
  characters: ScenePerson[];
  shots: SceneShot[];
  setting?: string;
  dialogueLanguage?: string;
}
