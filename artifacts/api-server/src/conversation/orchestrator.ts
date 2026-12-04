import { DEFAULT_COMPANION_MODE, type CompanionMode, type QaChatTurnMeta } from '@nexora/shared';
import { AI_HONESTY_LINE, UNDERLYING_TECH_ANSWER } from '../ai/persona/identity';
import type { ChatResult, LlmAdapter } from '../ai/types';
import { analyzeTurn } from './behavior/analyzer';
import { fixInstruction, reviewReply, type Violation } from './behavior/critic';
import { planResponse } from './behavior/planner';
import { getModeCard } from './persona/registry';
import { composeSystemPrompt } from './prompt/composer';
import type {
  ChatMessage,
  CompanionGender,
  ConversationOptions,
  OrchestratorConfig,
  RelationshipRole,
} from './types';

export interface ConversationResult extends ChatResult {
  mode: CompanionMode;
  meta: QaChatTurnMeta;
}

function genderForRelationship(role: RelationshipRole | undefined): CompanionGender | undefined {
  if (role === 'girlfriend') return 'female';
  if (role === 'boyfriend') return 'male';
  return undefined;
}

/**
 * NEXORA Conversation Orchestrator (1단계: Persona + Behavior + Safety).
 *   Analyzer → Planner → Composer → LLM(기존 어댑터) → Critic(→ 잘라내기 / 1회 재생성 / 대체)
 * - 클라이언트의 system 메시지는 무시한다 (프롬프트 주입 방지).
 * - 시스템 메시지는 항상 맨 앞 1개만 보낸다 (중간 system 메시지를 거부하는 서버 대비).
 * - 로그에는 감지된 위반 종류만 남기고 대화 내용은 남기지 않는다.
 */
export function createConversationOrchestrator(llm: LlmAdapter, config: OrchestratorConfig = {}) {
  const contentLevel = config.contentLevel ?? 'standard';

  function prepare(messages: ChatMessage[], opts: ConversationOptions) {
    const conversation = messages.filter((m) => m.role !== 'system');
    const mode = opts.mode ?? DEFAULT_COMPANION_MODE;
    const card = getModeCard(mode);
    const analysis = analyzeTurn(conversation, opts.appLocale);
    const companionGender =
      genderForRelationship(analysis.relationship) ?? opts.companionGender ?? card.defaultGender;
    const plan = planResponse(analysis, mode);
    const system = composeSystemPrompt({
      card,
      analysis,
      plan,
      contentLevel,
      companionGender,
      userGender: opts.userGender ?? 'unspecified',
      arabicDialect: opts.arabicDialect ?? 'white',
    });
    return { conversation, mode, analysis, plan, system };
  }

  async function chat(
    messages: ChatMessage[],
    opts: ConversationOptions = {},
  ): Promise<ConversationResult> {
    const { conversation, mode, analysis, plan, system } = prepare(messages, opts);
    const maxOutputTokens = opts.maxOutputTokens ?? 400;
    const request = (systemPrompt: string) => ({
      maxOutputTokens,
      messages: [{ role: 'system' as const, content: systemPrompt }, ...conversation],
    });

    const first = await llm.chat(request(system), opts.signal);
    const review = reviewReply(first.content, analysis, plan);
    const meta: QaChatTurnMeta = {
      intent: analysis.primary,
      acts: plan.acts,
      violations: review.violations,
      repair: review.trimmed !== first.content.trim() ? 'trimmed' : 'none',
    };
    if (!review.needsRegeneration) return { ...first, content: review.trimmed, mode, meta };

    console.warn(`[conversation] critic: ${review.violations.join(', ')} → regenerating`);
    const revision = `${system}\n\n# Revision\nYour previous draft for this turn was:\n"""${first.content.slice(0, 1500)}"""\n${fixInstruction(review.violations)}\nReply with the rewritten message only.`;
    const retry = await llm.chat(request(revision), opts.signal);
    const review2 = reviewReply(retry.content, analysis, plan);

    const hard: Violation[] = ['vendor_claim', 'human_claim'];
    const stillHard = review2.violations.filter((v) => hard.includes(v));
    if (stillHard.length) {
      console.warn(`[conversation] critic: still ${stillHard.join(', ')} → fallback line`);
      const fallback = stillHard.includes('vendor_claim')
        ? UNDERLYING_TECH_ANSWER[analysis.lang]
        : AI_HONESTY_LINE[analysis.lang];
      return { ...retry, content: fallback, mode, meta: { ...meta, repair: 'fallback' } };
    }
    if (review2.needsRegeneration) {
      console.warn(`[conversation] critic: retry still has ${review2.violations.join(', ')}`);
    }
    // 두 후보 중 위반이 적은 쪽
    const useRetry = review2.violations.length <= review.violations.length;
    return {
      ...(useRetry ? retry : first),
      content: useRetry ? review2.trimmed : review.trimmed,
      mode,
      meta: { ...meta, repair: 'regenerated' },
    };
  }

  /**
   * 스트리밍: 전송된 텍스트는 되돌릴 수 없으므로 Critic은 감지/로그만 한다.
   * (사내 LLM 스트리밍 확정 후 문장 단위 버퍼링 교정으로 확장)
   */
  async function* streamChat(
    messages: ChatMessage[],
    opts: ConversationOptions = {},
  ): AsyncGenerator<string> {
    const { conversation, analysis, plan, system } = prepare(messages, opts);
    let full = '';
    for await (const text of llm.streamChat(
      {
        maxOutputTokens: opts.maxOutputTokens ?? 400,
        messages: [{ role: 'system', content: system }, ...conversation],
      },
      opts.signal,
    )) {
      full += text;
      yield text;
    }
    const review = reviewReply(full, analysis, plan);
    if (review.violations.length)
      console.warn(`[conversation] critic (stream): ${review.violations.join(', ')}`);
  }

  /** 디버깅/테스트용: 이번 턴에 보낼 시스템 프롬프트와 판단 결과 */
  function inspect(messages: ChatMessage[], opts: ConversationOptions = {}) {
    const { analysis, plan, system, mode } = prepare(messages, opts);
    return { analysis, plan, system, mode };
  }

  return { chat, streamChat, inspect, model: llm.model, adapterName: llm.name };
}

export type ConversationOrchestrator = ReturnType<typeof createConversationOrchestrator>;
