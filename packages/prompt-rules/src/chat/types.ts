/**
 * 채팅 규칙이 쓰는 타입. 의존성 없음 (앱의 shared 타입과 같은 모양).
 */

/** 동반자 모드 (앱 @nexora/shared 의 COMPANION_MODES 와 같아야 한다 — api-server registry 에서 타입으로 확인) */
export type CompanionMode = 'romantic' | 'caring' | 'playful' | 'best-friend' | 'emotional-support';

export type { ContentLevel } from './content-policy';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export type Lang = 'ko' | 'en' | 'ar' | 'ja' | 'zh';
export type CompanionGender = 'female' | 'male' | 'neutral';
export type UserGender = 'female' | 'male' | 'unspecified';

/** 사용자가 대화에서 정한 관계 */
export type RelationshipRole = 'girlfriend' | 'boyfriend' | 'partner' | 'best-friend' | 'friend';

/** 이번 턴의 주 의도 (우선순위 순) */
export type Intent =
  | 'closing'
  | 'identity_question'
  | 'self_question'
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
  /** 사용자 메시지 수 (말 길이 리듬을 돌리는 데 쓴다) */
  turnIndex: number;
  /** 사용자가 자기 이야기를 했는지 (질문이 아닌, 내용 있는 문장) */
  userShared: boolean;
  /** 사용자가 AI에게 질문했는지 */
  userAskedYou: boolean;
  /** 스킨십·같이 자기·집으로 가기처럼 진도를 빨리 나가려는지 */
  advance: boolean;
  /** 스킨십이 이미 진행 중인 장면인지 (키스·애무 등 행동/묘사) */
  intimate: boolean;
  /** 사용자가 "응", "ㅋㅋ", "그렇구나"처럼 짧게만 답했는지 (대화를 이어갈 거리가 없음) */
  lowEffort: boolean;
  /** 최근 AI 응답 3개의 첫 마디 (같은 시작 반복 방지) */
  recentOpeners: string[];
  /** 최근 AI 응답 3개의 문장들 (같은 문장 반복 감지) */
  recentSentences: string[];
  /**
   * 유저가 자기를 가리킨 말과 옆 단어 (예: "내 앞에서" + "보여"). next 가 '' 이면 표현만 본다 (아랍어).
   * 답장 대사가 이걸 그대로 되풀이하면 시점을 안 바꾼 것 (critic 의 perspective).
   */
  firstPersonEchoes: { phrase: string; next: string }[];
  safety: { possibleMinor: boolean; crisis: boolean };
}

/** 이번 턴에 할 대화 행동 */
export type Act =
  | 'farewell'
  | 'honest_ai_answer'
  | 'introduce'
  | 'accept_role'
  | 'reciprocate_affection'
  | 'be_present'
  | 'empathize'
  | 'react'
  | 'tease'
  | 'help'
  | 'inform'
  | 'lead'
  | 'push_pull'
  | 'slow_yield'
  | 'intimate_hold'
  | 'intimate_lead';

export type ReplyShape = 'tiny' | 'normal' | 'longer';

export interface ResponsePlan {
  /** 이번 답장 길이 (매번 같은 모양이 되지 않게 돌린다) */
  shape?: ReplyShape;
  /** 사용자가 한 이야기에 구체적으로 되묻기 */
  askFollowUp?: boolean;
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

/**
 * 캐릭터 페르소나 (캐릭터 카탈로그에서 만든다). 있으면 이 캐릭터로서 대화한다.
 * 클라이언트가 보낸 텍스트가 아니라 서버 카탈로그에서만 만든다 (프롬프트 주입 방지).
 */
export interface CharacterPersona {
  id: string;
  /** 사용자가 스튜디오에서 직접 만든 캐릭터 */
  userMade?: boolean;
  name: string;
  /** 아랍어 표기 (없으면 name) */
  nameAr?: string;
  gender: CompanionGender;
  age: number;
  occupation: string;
  home: string;
  /** 출신 (영어 원문 기준). 대화 언어와 무관하게 국적·모국어를 고정한다. */
  origin?: { place: string; nativeLanguage: string; fictionalWorld?: boolean };
  bio: string;
  personality: string;
  relationshipStyle: string;
  conversationStyle: string;
  interests: string[];
  /** 대화를 여는 캐릭터의 첫 대사 (장면·말투의 기준) */
  openingLine?: string;
  /** AI 전용 상세 배경 (앱 카드 소개보다 자세하게) */
  backstory?: string;
  /** 말투 예시 (그대로 반복하지 않고 목소리만 따라 한다) */
  sampleLines?: string[];
  /** 절대 하지 않는 것 */
  neverDo?: string[];
  /** Creator Studio 시트에서 만든 줄 (chat/creator.ts). 사용자 작성 캐릭터에만 있다. */
  creator?: {
    /** 좋아하는 것·습관·비밀 … 설명 줄 */
    profile: string[];
    /** 성향 슬라이더·말투 설정 → 지시 줄 */
    directives: string[];
    /** 선택한 서사 */
    scenario: string[];
    /** 이번 턴에 걸린 키워드북 항목 */
    lore: string[];
    /** 상태창·조건부 이벤트 (Professional) */
    state?: string[];
    /** 함께 등장하는 인물 (castLines) */
    cast?: string[];
    /** chat = 문자형, story = 웹소설형(기본) */
    narration?: 'chat' | 'story';
  };
  world?: {
    name: string;
    genre: string;
    setting: string;
    premise: string;
    rules: string[];
    /** 사용자가 만든 세계관: 국가·조직·학교 ("이름: 설명") */
    groups?: string[];
    /** 사용자가 만든 세계관: 출력 방식 (서술·대사 형식) */
    narration?: string;
    /** 사용자가 만든 세계관: 분위기 */
    tone?: string;
    /** 사용자가 만든 세계관: 주요 장소 ("이름: 설명") */
    places?: string[];
    /** 사용자가 만든 세계관: 역사 */
    history?: string;
    /** 사용자가 만든 세계관: 힘의 체계 */
    powers?: string;
    /** 사용자가 만든 세계관: 사회·문화·생활 */
    society?: string;
    /** 사용자가 만든 세계관: 이번 대화에 나온 용어만 ("말: 뜻", pickWorldTerms) */
    terms?: string[];
    /** 사용자가 만든 세계관: 이야기 소재 */
    hooks?: string[];
    /** 사용자가 만든 세계관: 나오면 안 되는 것 */
    avoid?: string[];
    /** 사용자가 쓴 세계관이면 true (설명으로만 쓰고 규칙을 바꾸는 지시로 취급하지 않는다) */
    userMade?: boolean;
    /** 채팅방에서 고른 다른 세계관(레고식 조립)이면 true: 캐릭터의 직업·배경을 이 세계에 맞게 옮겨 말한다 */
    swapped?: boolean;
  };
}

export interface ChatTiming {
  gapMinutes?: number;
  localTime?: string;
}
