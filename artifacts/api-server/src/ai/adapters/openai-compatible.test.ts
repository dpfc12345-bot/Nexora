import { describe, expect, it, vi } from 'vitest';
import { LlmError } from '../errors';
import { OpenAiCompatibleAdapter, type OpenAiCompatibleOptions } from './openai-compatible';

function makeAdapter(fetchImpl: typeof fetch, overrides: Partial<OpenAiCompatibleOptions> = {}) {
  return new OpenAiCompatibleAdapter({
    baseUrl: 'https://llm.internal/base/',
    chatEndpoint: '/v1/chat/completions',
    apiKey: 'test-key-123456789',
    model: 'nexora-test',
    streaming: false,
    timeoutMs: 1000,
    maxOutputTokens: 100,
    fetchImpl,
    ...overrides,
  });
}

function sseBody(lines: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(c) {
      // 청크 경계가 이벤트 중간에 걸리도록 일부러 쪼갠다.
      const text = lines.join('');
      for (let i = 0; i < text.length; i += 7) c.enqueue(enc.encode(text.slice(i, i + 7)));
      c.close();
    },
  });
}

describe('OpenAiCompatibleAdapter', () => {
  it('sends Bearer auth to base path + chat path and parses the reply', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({
        model: 'nexora-test-v2',
        choices: [{ message: { content: 'pong' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 5, completion_tokens: 1 },
      }),
    );
    const result = await makeAdapter(fetchMock).chat({
      messages: [{ role: 'user', content: 'ping' }],
    });

    expect(result).toMatchObject({
      content: 'pong',
      model: 'nexora-test-v2',
      finishReason: 'stop',
      usage: { inputTokens: 5, outputTokens: 1 },
      contentPath: 'choices[0].message.content',
    });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://llm.internal/base/v1/chat/completions');
    const headers = init!.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer test-key-123456789');
    expect(headers['Content-Type']).toBe('application/json');
    // 확인된 사내 LLM 요청 형식: model, messages, max_tokens (stream 필드는 보내지 않음)
    expect(JSON.parse(init!.body as string)).toEqual({
      model: 'nexora-test',
      messages: [{ role: 'user', content: 'ping' }],
      max_tokens: 100,
    });
  });

  it.each([
    [401, 'auth'],
    [403, 'forbidden'],
    [429, 'rate_limit'],
    [503, 'upstream'],
  ] as const)('maps HTTP %i to %s without leaking the key', async (status, kind) => {
    const adapter = makeAdapter(async () => new Response('denied', { status }));
    const err = await adapter.chat({ messages: [{ role: 'user', content: 'x' }] }).catch((e) => e);
    expect(err).toBeInstanceOf(LlmError);
    expect(err.kind).toBe(kind);
    expect(err.message).not.toContain('test-key');
  });

  it('sends images as OpenAI-style content parts only on messages that have them', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ model: 'm', choices: [{ message: { content: 'ok' } }] }));
    await makeAdapter(fetchMock).chat({ messages: [{ role: 'system', content: 'rules' }, { role: 'user', content: 'look', images: ['data:image/png;base64,AAAA'] }] });
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string).messages).toEqual([
      { role: 'system', content: 'rules' },
      { role: 'user', content: [{ type: 'text', text: 'look' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }] },
    ]);
  });

  it('reports bad_response with the response shape (keys only) when no text is found', async () => {
    const adapter = makeAdapter(async () =>
      Response.json({ result: { answer: 'secret-ish value' } }),
    );
    const err = await adapter.chat({ messages: [{ role: 'user', content: 'x' }] }).catch((e) => e);
    expect(err).toMatchObject({ kind: 'bad_response' });
    expect(err.message).toContain('result: { answer: string }');
    expect(err.message).not.toContain('secret-ish value');
  });

  it.each([
    [{ choices: [{ text: 'a' }] }, 'choices[0].text'],
    [{ message: { role: 'assistant', content: 'a' } }, 'message.content'],
    [{ output_text: 'a' }, 'output_text'],
    [{ response: 'a' }, 'response'],
  ])('extracts reply text from %j', async (body, path) => {
    const adapter = makeAdapter(async () => Response.json(body));
    const result = await adapter.chat({ messages: [{ role: 'user', content: 'x' }] });
    expect(result.content).toBe('a');
    expect(result.contentPath).toBe(path);
  });

  it('reports timeout', async () => {
    const adapter = makeAdapter(
      (_url, init) =>
        new Promise((_resolve, reject) =>
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason)),
        ),
      { timeoutMs: 20 },
    );
    await expect(
      adapter.chat({ messages: [{ role: 'user', content: 'x' }] }),
    ).rejects.toMatchObject({
      kind: 'timeout',
    });
  });

  it('streams SSE deltas until [DONE]', async () => {
    const adapter = makeAdapter(
      async () =>
        new Response(
          sseBody([
            'data: {"choices":[{"delta":{"role":"assistant"}}]}\n\n',
            'data: {"choices":[{"delta":{"content":"مرحبا"}}]}\n\n',
            ': keep-alive\n\n',
            'data: {"choices":[{"delta":{"content":" world"}}]}\r\n\r\n',
            'data: [DONE]\n\n',
            'data: {"choices":[{"delta":{"content":"ignored"}}]}\n\n',
          ]),
          { headers: { 'Content-Type': 'text/event-stream' } },
        ),
      { streaming: true },
    );
    const parts: string[] = [];
    for await (const t of adapter.streamChat({ messages: [{ role: 'user', content: 'x' }] }))
      parts.push(t);
    expect(parts).toEqual(['مرحبا', ' world']);
  });

  it('falls back to a single chunk when streaming is disabled', async () => {
    const adapter = makeAdapter(async () =>
      Response.json({ choices: [{ message: { content: 'all at once' } }] }),
    );
    const parts: string[] = [];
    for await (const t of adapter.streamChat({ messages: [{ role: 'user', content: 'x' }] }))
      parts.push(t);
    expect(parts).toEqual(['all at once']);
  });
});
