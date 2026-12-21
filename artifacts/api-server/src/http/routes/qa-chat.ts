import { CUSTOM_CHARACTER_PREFIX, chatMemoryRequestSchema, qaChatRequestSchema, type QaChatResponse, type QaChatStreamEvent } from '@nexora/shared';
import { Router, type Response } from 'express';
import { LlmError } from '../../ai';
import type { ConversationOrchestrator } from '../../conversation/orchestrator';
import { rateLimitPerMinute, sendError } from '../middleware';
import { characterPersona, creativityOptions, creatorTurn, recentTextOf } from '../../conversation/persona/character';
import { notePublicChat, publishedSheet } from '../../creator/published';
import { playableWorldId } from '../../worlds/cache';
import { noteWorldUse } from '../../usage/ledger';
import type { AuthDependencies } from '../../auth/dependencies';
import { resolveSession } from '../../auth/session';
import type { MemoryService } from '../../memory/service';
import { memoryTurn } from '../../memory/turn';

/** 장기 기억 RAG (로그인 유저만). 없으면 기존처럼 동작한다. */
export interface ChatMemoryDeps {
  auth: AuthDependencies;
  memory: MemoryService;
}


const LLM_ERROR_STATUS: Record<LlmError['kind'], number> = {
  timeout: 504,
  aborted: 499,
  auth: 502,
  forbidden: 502,
  not_found: 502,
  rate_limit: 429,
  upstream: 502,
  bad_response: 502,
  network: 502,
};

/** 클라이언트에는 내부 상세(LLM URL, 상태 본문 등)를 노출하지 않는다. */
function publicLlmError(err: LlmError): { code: string; message: string } {
  return {
    code: `LLM_${err.kind.toUpperCase()}`,
    message: 'The AI service is temporarily unavailable.',
  };
}

function logLlmError(err: LlmError): void {
  console.error(`[llm] ${err.kind}${err.status ? ` (${err.status})` : ''}: ${err.message}`);
  if (err.hint) console.error(`[llm] hint: ${err.hint}`);
}

function writeEvent(res: Response, event: QaChatStreamEvent): void {
  res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
}

/**
 * 사내 QA용 AI Companion 채팅 테스트 엔드포인트.
 * POST /v1/qa/chat  { messages, stream?, mode?, companionGender?, userGender?, locale? }
 * - 시스템 프롬프트는 서버(Conversation Orchestrator)가 항상 조립한다.
 * - stream=false: JSON 응답(+QA용 턴 메타) / stream=true : text/event-stream (delta → done | error)
 */
export function qaChatRouter(chat: ConversationOrchestrator, ratePerMinute: number, memoryDeps?: ChatMemoryDeps): Router {
  const router = Router();

  /** 장기 기억 메모 갱신 (대화창에서 밀려나는 오래된 메시지를 요약해 기존 메모에 합친다) */
  router.post('/memory', rateLimitPerMinute(ratePerMinute), async (req, res) => {
    const parsed = chatMemoryRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'INVALID_REQUEST', parsed.error.issues[0]?.message ?? 'Invalid request');
    const { characterId, locale, memory, messages, customCharacter, localTime } = parsed.data;
    const character = characterPersona(characterId, locale, customCharacter ?? (characterId ? publishedSheet(characterId) : undefined), { worldAccess: customCharacter ? 'own' : 'public' });
    const abort = new AbortController();
    res.on('close', () => { if (!res.writableEnded) abort.abort(); });
    try {
      const next = await chat.updateMemory({
        ...(memory ? { previous: memory } : {}),
        messages,
        characterName: character?.name ?? 'the companion',
        lang: locale ?? 'en',
        ...(localTime ? { localTime } : {}),
        signal: abort.signal,
      });
      return res.json({ memory: next || memory || '' });
    } catch (err) {
      if (!(err instanceof LlmError)) throw err;
      logLlmError(err);
      const { code, message } = publicLlmError(err);
      return sendError(res, LLM_ERROR_STATUS[err.kind], code, message);
    }
  });

  router.post('/', rateLimitPerMinute(ratePerMinute), async (req, res) => {
    const parsed = qaChatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(
        res,
        400,
        'INVALID_REQUEST',
        parsed.error.issues[0]?.message ?? 'Invalid request',
      );
    }
    const { messages, stream, mode, companionGender, userGender, arabicDialect, locale, characterId, customCharacter, memory, timing, scenarioId, creatorState, worldId } =
      parsed.data;
    const sheet = customCharacter ?? (characterId ? publishedSheet(characterId) : undefined);
    const creator = characterId?.startsWith(CUSTOM_CHARACTER_PREFIX) ? creatorTurn(sheet, creatorState, messages, scenarioId) : undefined;
    // 장기 기억: 로그인 유저 × 캐릭터 대화일 때만. 실패해도 대화는 그대로 진행한다.
    const memoryUser =
      memoryDeps && characterId
        ? await resolveSession(req, memoryDeps.auth.store, memoryDeps.auth.session).catch(() => null)
        : null;
    // 레고식 조립: 채팅방에서 고른 세계관 (기본 세계관·공개된 세계관·내 세계관)
    const playWorld = characterId ? playableWorldId(worldId, memoryUser?.user.id ?? null) : undefined;
    const character = characterPersona(characterId, locale, sheet, { worldAccess: customCharacter ? 'own' : 'public', ...(playWorld ? { worldId: playWorld } : {}), recentText: recentTextOf(messages), ...(scenarioId ? { scenarioId } : {}), ...(creator ? { state: creator.lines } : {}) });
    if (!customCharacter && characterId && memoryUser && sheet) notePublicChat(characterId, `user:${memoryUser.user.id}`);
    if (characterId && memoryUser) noteWorldUse('CHAT_REPLY', `user:${memoryUser.user.id}`, playWorld, characterId);
    const turn =
      memoryDeps && memoryUser && characterId
        ? memoryTurn(memoryDeps.memory, {
            owner: { kind: 'user', id: memoryUser.user.id },
            characterId,
            characterName: character?.name ?? characterId,
            ...(locale ? { locale } : {}),
            messages,
            ...(timing?.localTime ? { localTime: timing.localTime } : {}),
          })
        : null;
    const recalled = turn ? await turn.recall() : '';
    const learnAfter = (reply: string) => turn?.learnAfter(reply);

    const options = {
      mode,
      companionGender,
      userGender,
      arabicDialect,
      appLocale: locale,
      ...(character ? { character } : {}),
      ...(memory ? { memory } : {}),
      ...(recalled ? { recalled } : {}),
      ...(timing ? { timing } : {}),
      ...(characterId?.startsWith(CUSTOM_CHARACTER_PREFIX) ? creativityOptions(sheet) : {}),
    };
    const started = performance.now();
    const abort = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) abort.abort();
    });

    if (!stream) {
      try {
        const result = await chat.chat(messages, { ...options, signal: abort.signal });
        const body: QaChatResponse = {
          reply: result.content,
          model: result.model,
          mode: result.mode,
          latencyMs: Math.round(performance.now() - started),
          meta: result.meta,
          ...(creator ? { creatorState: creator.state } : {}),
        };
        learnAfter(result.content);
        return res.json(body);
      } catch (err) {
        if (!(err instanceof LlmError)) throw err;
        logLlmError(err);
        const { code, message } = publicLlmError(err);
        return sendError(res, LLM_ERROR_STATUS[err.kind], code, message);
      }
    }

    // 첫 조각을 받은 뒤 헤더를 보내 LLM 오류 시 일반 HTTP 오류로 응답할 수 있게 한다.
    let iterator: AsyncGenerator<string>;
    let streamed = '';
    try {
      iterator = chat.streamChat(messages, { ...options, signal: abort.signal });
      const first = await iterator.next();
      res.status(200).set({
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.flushHeaders();
      if (!first.done) {
        streamed += first.value;
        writeEvent(res, { type: 'delta', text: first.value });
      }
    } catch (err) {
      if (!(err instanceof LlmError)) throw err;
      logLlmError(err);
      const { code, message } = publicLlmError(err);
      return sendError(res, LLM_ERROR_STATUS[err.kind], code, message);
    }

    try {
      for await (const text of iterator) {
        streamed += text;
        writeEvent(res, { type: 'delta', text });
      }
      learnAfter(streamed);
      writeEvent(res, {
        type: 'done',
        model: chat.model,
        latencyMs: Math.round(performance.now() - started),
      });
    } catch (err) {
      if (abort.signal.aborted) return;
      if (err instanceof LlmError) {
        logLlmError(err);
        writeEvent(res, { type: 'error', ...publicLlmError(err) });
      } else {
        console.error('[api] stream error', err);
        writeEvent(res, { type: 'error', code: 'INTERNAL', message: 'Internal server error' });
      }
    }
    res.end();
  });

  return router;
}
