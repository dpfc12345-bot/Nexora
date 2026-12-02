import { IDENTITY_REMINDER, buildSystemPrompt } from './persona/core-prompt';
import {
  OFFICIAL_IDENTITY,
  UNDERLYING_TECH_ANSWER,
  detectLanguage,
  findForbiddenIdentityTerms,
} from './persona/identity';
import { DEFAULT_PERSONA_ID, getPersona } from './persona/registry';
import type { ConversationContext } from './persona/types';
import type { ChatMessage, ChatResult, LlmAdapter } from './types';

export class UnknownPersonaError extends Error {
  constructor(readonly personaId: string) {
    super(`Unknown persona: ${personaId}`);
  }
}

export interface ChatOptions {
  personaId?: string;
  context?: ConversationContext;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}

export interface GuardedChatResult extends ChatResult {
  personaId: string;
  /** 정체성 가드 동작 결과: ok | regenerated | fallback */
  identityGuard: 'ok' | 'regenerated' | 'fallback';
}

/**
 * NEXORA 채팅 서비스: 어댑터 위에서 시스템 프롬프트(정체성/규칙/페르소나)를 강제한다.
 * - 클라이언트가 보낸 system 메시지는 무시한다 (프롬프트 주입 방지).
 * - 응답에 다른 AI 회사/모델명이 나오면 1회 재생성, 그래도 나오면 공식 정체성 문구로 대체한다.
 */
export function createChatService(llm: LlmAdapter) {
  function prepare(messages: ChatMessage[], opts: ChatOptions) {
    const personaId = opts.personaId ?? DEFAULT_PERSONA_ID;
    const persona = getPersona(personaId);
    if (!persona) throw new UnknownPersonaError(personaId);
    const conversation = messages.filter((m) => m.role !== 'system');
    const system: ChatMessage = {
      role: 'system',
      content: buildSystemPrompt(persona, opts.context),
    };
    return { personaId, system, conversation };
  }

  async function chat(messages: ChatMessage[], opts: ChatOptions = {}): Promise<GuardedChatResult> {
    const { personaId, system, conversation } = prepare(messages, opts);
    const base = { maxOutputTokens: opts.maxOutputTokens };

    const first = await llm.chat({ ...base, messages: [system, ...conversation] }, opts.signal);
    const violations = findForbiddenIdentityTerms(first.content);
    if (violations.length === 0) return { ...first, personaId, identityGuard: 'ok' };

    // 내용은 남기지 않고 어떤 이름이 감지됐는지만 기록한다.
    console.warn(`[ai] identity guard: reply mentioned ${violations.join(', ')} → regenerating`);
    const retry = await llm.chat(
      {
        ...base,
        messages: [system, ...conversation, { role: 'system', content: IDENTITY_REMINDER }],
      },
      opts.signal,
    );
    if (findForbiddenIdentityTerms(retry.content).length === 0) {
      return { ...retry, personaId, identityGuard: 'regenerated' };
    }

    console.warn(
      '[ai] identity guard: regeneration still violated → using official identity reply',
    );
    const lastUser = [...conversation].reverse().find((m) => m.role === 'user')?.content ?? '';
    const lang = detectLanguage(lastUser, opts.context?.appLocale ?? 'en');
    return {
      ...retry,
      content: `${OFFICIAL_IDENTITY[lang]} ${UNDERLYING_TECH_ANSWER[lang]}`,
      personaId,
      identityGuard: 'fallback',
    };
  }

  /**
   * 스트리밍: 이미 전송된 텍스트는 되돌릴 수 없으므로 가드는 감지/로그만 한다.
   * (스트리밍 지원이 확정되면 문장 단위 버퍼링 가드로 확장)
   */
  async function* streamChat(
    messages: ChatMessage[],
    opts: ChatOptions = {},
  ): AsyncGenerator<string> {
    const { system, conversation } = prepare(messages, opts);
    let full = '';
    for await (const text of llm.streamChat(
      { maxOutputTokens: opts.maxOutputTokens, messages: [system, ...conversation] },
      opts.signal,
    )) {
      full += text;
      yield text;
    }
    const violations = findForbiddenIdentityTerms(full);
    if (violations.length) {
      console.warn(`[ai] identity guard (stream): reply mentioned ${violations.join(', ')}`);
    }
  }

  return { chat, streamChat, model: llm.model, adapterName: llm.name };
}

export type ChatService = ReturnType<typeof createChatService>;
