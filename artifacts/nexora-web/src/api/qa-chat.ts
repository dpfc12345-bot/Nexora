import type {
  ApiErrorBody,
  QaChatRequest,
  QaChatMessage,
  QaChatResponse,
  QaChatStreamEvent,
} from '@nexora/shared';
import { env } from '../config/env';

/** 대화 설정 (언어·Companion 모드·성별) */
export type ChatSettings = Pick<
  QaChatRequest,
  'locale' | 'mode' | 'companionGender' | 'userGender' | 'arabicDialect'
>;

const CHAT_URL = `${env.VITE_API_BASE_URL.replace(/\/+$/, '')}/v1/qa/chat`;

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function toApiError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
  return new ApiError(
    body?.error.code ?? `HTTP_${res.status}`,
    body?.error.message ?? res.statusText,
  );
}

export async function sendChat(
  messages: QaChatMessage[],
  settings: ChatSettings,
  signal?: AbortSignal,
): Promise<QaChatResponse> {
  const res = await fetch(CHAT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, stream: false, ...settings }),
    signal,
  });
  if (!res.ok) throw await toApiError(res);
  return (await res.json()) as QaChatResponse;
}

/** SSE 응답을 이벤트 단위로 읽는다. */
export async function* streamChat(
  messages: QaChatMessage[],
  settings: ChatSettings,
  signal?: AbortSignal,
): AsyncGenerator<QaChatStreamEvent> {
  const res = await fetch(CHAT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify({ messages, stream: true, ...settings }),
    signal,
  });
  if (!res.ok || !res.body) throw await toApiError(res);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let boundary: number;
    while ((boundary = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = block
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n');
      if (data) yield JSON.parse(data) as QaChatStreamEvent;
    }
  }
}
