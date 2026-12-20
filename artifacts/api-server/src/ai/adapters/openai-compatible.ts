import { LlmError, errorKindFromStatus } from '../errors';
import { readSseData } from '../sse';
import type { ChatRequest, ChatResult, LlmAdapter } from '../types';

export interface OpenAiCompatibleOptions {
  baseUrl: string;
  chatEndpoint: string;
  apiKey: string;
  model: string;
  streaming: boolean;
  timeoutMs: number;
  maxOutputTokens: number;
  /** 테스트용 주입 */
  fetchImpl?: typeof fetch;
}

interface CompletionChunk {
  choices?: { delta?: { content?: string | null } }[];
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const first = (v: unknown): unknown => (Array.isArray(v) ? v[0] : undefined);

/**
 * 응답 본문에서 답변 텍스트를 찾는다.
 * 사내 LLM 응답 스펙이 확정되기 전이므로 흔히 쓰이는 형태를 순서대로 시도한다.
 * 스펙이 확정되면 해당 경로 하나만 남기면 된다.
 */
const CONTENT_PATHS: { path: string; get: (j: Json) => unknown }[] = [
  {
    path: 'choices[0].message.content',
    get: (j) =>
      (first(j.choices) as Json)?.message && ((first(j.choices) as Json).message as Json).content,
  },
  {
    path: 'choices[0].text',
    get: (j) => isObj(first(j.choices)) && (first(j.choices) as Json).text,
  },
  { path: 'message.content', get: (j) => isObj(j.message) && j.message.content },
  { path: 'output_text', get: (j) => j.output_text },
  { path: 'content', get: (j) => j.content },
  { path: 'response', get: (j) => j.response },
  { path: 'text', get: (j) => j.text },
  { path: 'data.content', get: (j) => isObj(j.data) && j.data.content },
];

export function extractContent(json: unknown): { content: string; path: string } | undefined {
  if (!isObj(json)) return undefined;
  for (const { path, get } of CONTENT_PATHS) {
    let value: unknown;
    try {
      value = get(json);
    } catch {
      continue;
    }
    if (typeof value === 'string') return { content: value, path };
  }
  return undefined;
}

/** 디버깅용: 값 없이 키 구조만 요약 ("choices[0].message.content" 형태로 찾기 쉽게) */
export function describeShape(json: unknown, depth = 0): string {
  if (Array.isArray(json)) return `[${json.length ? describeShape(json[0], depth + 1) : ''}]`;
  if (!isObj(json)) return typeof json;
  if (depth >= 3) return '{…}';
  return `{ ${Object.keys(json)
    .slice(0, 12)
    .map((k) => `${k}: ${describeShape(json[k], depth + 1)}`)
    .join(', ')} }`;
}

/**
 * Chat Completions 형식 LLM API 어댑터.
 *   POST {LLM_BASE_URL}{LLM_CHAT_ENDPOINT}
 *   Authorization: Bearer {LLM_API_KEY}
 *   Content-Type: application/json
 *   { model, messages: [{ role, content }], max_tokens }
 */
export class OpenAiCompatibleAdapter implements LlmAdapter {
  readonly name = 'openai-compatible';
  readonly model: string;
  readonly supportsStreaming: boolean;
  readonly #opts: OpenAiCompatibleOptions;
  readonly #fetch: typeof fetch;
  readonly #url: string;

  constructor(opts: OpenAiCompatibleOptions) {
    this.#opts = opts;
    this.model = opts.model;
    this.supportsStreaming = opts.streaming;
    this.#fetch = opts.fetchImpl ?? fetch;
    // BASE_URL에 경로 접두사가 있어도(https://host/llm) 유지되도록 단순 결합한다.
    this.#url = `${opts.baseUrl.replace(/\/+$/, '')}${opts.chatEndpoint}`;
  }

  get url(): string {
    return this.#url;
  }

  async chat(request: ChatRequest, signal?: AbortSignal): Promise<ChatResult> {
    const res = await this.#post(request, false, signal);
    let json: unknown;
    try {
      json = await res.json();
    } catch (cause) {
      throw new LlmError('bad_response', 'LLM 응답이 JSON이 아닙니다.', res.status, { cause });
    }
    const found = extractContent(json);
    if (!found) {
      throw new LlmError(
        'bad_response',
        `응답에서 답변 텍스트를 찾지 못했습니다. 응답 구조: ${describeShape(json)}`,
        res.status,
      );
    }
    const j = json as Json;
    const choice = first(j.choices) as Json | undefined;
    const usage = isObj(j.usage) ? j.usage : undefined;
    return {
      content: found.content,
      model: typeof j.model === 'string' ? j.model : this.model,
      finishReason: typeof choice?.finish_reason === 'string' ? choice.finish_reason : undefined,
      usage: usage
        ? {
            inputTokens: typeof usage.prompt_tokens === 'number' ? usage.prompt_tokens : undefined,
            outputTokens:
              typeof usage.completion_tokens === 'number' ? usage.completion_tokens : undefined,
          }
        : undefined,
      contentPath: found.path,
      raw: json,
    };
  }

  async *streamChat(request: ChatRequest, signal?: AbortSignal): AsyncGenerator<string> {
    if (!this.supportsStreaming) {
      // 스트리밍 미확인(LLM_STREAMING=false): 일반 JSON 응답을 한 번에 내보낸다.
      yield (await this.chat(request, signal)).content;
      return;
    }
    const res = await this.#post(request, true, signal);
    if (!res.body) throw new LlmError('bad_response', '스트리밍 응답 본문이 없습니다.', res.status);
    try {
      for await (const data of readSseData(res.body)) {
        if (data === '[DONE]') return;
        let chunk: CompletionChunk;
        try {
          chunk = JSON.parse(data) as CompletionChunk;
        } catch (cause) {
          throw new LlmError('bad_response', '스트리밍 청크를 해석할 수 없습니다.', res.status, {
            cause,
          });
        }
        const text = chunk.choices?.[0]?.delta?.content;
        if (text) yield text;
      }
    } catch (err) {
      throw toLlmError(err, signal);
    }
  }

  async #post(request: ChatRequest, stream: boolean, signal?: AbortSignal): Promise<Response> {
    const timeout = AbortSignal.timeout(this.#opts.timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    // 확인된 요청 형식: model, messages, max_tokens. 그 외 필드는 필요할 때만 추가한다.
    const body: Json = {
      model: this.model,
      // 이미지가 있는 메시지만 OpenAI 호환 content 배열로 바꾼다 (글만 있으면 기존 형식 그대로)
      messages: request.messages.map((m) => (m.images?.length
        ? { role: m.role, content: [{ type: 'text', text: m.content }, ...m.images.map((url) => ({ type: 'image_url', image_url: { url } }))] }
        : { role: m.role, content: m.content })),
      max_tokens: request.maxOutputTokens ?? this.#opts.maxOutputTokens,
    };
    if (request.temperature !== undefined) body.temperature = request.temperature;
    if (stream) body.stream = true;

    let res: Response;
    try {
      res = await this.#fetch(this.#url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: stream ? 'text/event-stream' : 'application/json',
          Authorization: `Bearer ${this.#opts.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: combined,
      });
    } catch (err) {
      throw toLlmError(err, signal);
    }
    if (!res.ok) {
      // 응답 본문은 디버깅용으로 앞부분만 남긴다.
      // 일부 서버는 오류 본문에 요청 헤더를 그대로 되돌려주므로 API Key/Bearer 토큰을 가린다.
      const snippet = redactSecretText(
        (await res.text().catch(() => '')).slice(0, 300),
        this.#opts.apiKey,
      );
      throw new LlmError(
        errorKindFromStatus(res.status),
        `LLM 서버가 HTTP ${res.status}을(를) 반환했습니다.${snippet ? ` 본문: ${snippet}` : ''}`,
        res.status,
      );
    }
    return res;
  }
}

/** 텍스트에서 API Key 원문과 Bearer 토큰을 [REDACTED]로 바꾼다. */
export function redactSecretText(text: string, apiKey: string): string {
  let out = text.replace(/(Bearer\s+)[^\s"',}]+/gi, '$1[REDACTED]');
  if (apiKey.length >= 6) out = out.split(apiKey).join('[REDACTED]');
  return out;
}

function toLlmError(err: unknown, callerSignal?: AbortSignal): LlmError {
  if (err instanceof LlmError) return err;
  if (callerSignal?.aborted)
    return new LlmError('aborted', '요청이 취소되었습니다.', undefined, { cause: err });
  if (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
    return new LlmError('timeout', 'LLM 응답 시간이 초과되었습니다.', undefined, { cause: err });
  }
  const code = (err as { cause?: { code?: string } })?.cause?.code;
  return new LlmError(
    'network',
    `LLM 서버에 연결할 수 없습니다.${code ? ` (${code})` : ''}`,
    undefined,
    { cause: err },
  );
}
