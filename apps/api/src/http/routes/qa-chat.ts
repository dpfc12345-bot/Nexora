import { qaChatRequestSchema, type QaChatResponse, type QaChatStreamEvent } from '@nexora/shared';
import { Router, type Response } from 'express';
import { LlmError } from '../../ai';
import { UnknownPersonaError, type ChatService } from '../../ai/chat-service';
import { rateLimitPerMinute, sendError } from '../middleware';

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
 * 사내 QA용 AI 채팅 테스트 엔드포인트.
 * POST /v1/qa/chat  { messages, stream?, persona?, locale? }
 * - 시스템 프롬프트(NEXORA 정체성/대화 규칙/페르소나)는 서버가 항상 주입한다.
 * - stream=false: JSON 응답 / stream=true : text/event-stream (delta → done | error)
 */
export function qaChatRouter(chat: ChatService, ratePerMinute: number): Router {
  const router = Router();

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
    const { messages, stream, persona, locale } = parsed.data;
    const options = { personaId: persona, context: locale ? { appLocale: locale } : undefined };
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
          persona: result.personaId,
          latencyMs: Math.round(performance.now() - started),
        };
        return res.json(body);
      } catch (err) {
        if (err instanceof UnknownPersonaError) {
          return sendError(res, 400, 'UNKNOWN_PERSONA', 'Unknown persona');
        }
        if (!(err instanceof LlmError)) throw err;
        logLlmError(err);
        const { code, message } = publicLlmError(err);
        return sendError(res, LLM_ERROR_STATUS[err.kind], code, message);
      }
    }

    // 스트리밍 시작 전에 페르소나를 검증해 400을 돌려줄 수 있게 한다.
    let iterator: AsyncGenerator<string>;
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
      if (!first.done) writeEvent(res, { type: 'delta', text: first.value });
    } catch (err) {
      if (err instanceof UnknownPersonaError) {
        return sendError(res, 400, 'UNKNOWN_PERSONA', 'Unknown persona');
      }
      if (!(err instanceof LlmError)) throw err;
      logLlmError(err);
      const { code, message } = publicLlmError(err);
      return sendError(res, LLM_ERROR_STATUS[err.kind], code, message);
    }

    try {
      for await (const text of iterator) writeEvent(res, { type: 'delta', text });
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
