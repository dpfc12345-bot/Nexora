export type LlmErrorKind =
  | 'timeout'
  | 'aborted'
  | 'auth'
  | 'forbidden'
  | 'not_found'
  | 'rate_limit'
  | 'upstream'
  | 'bad_response'
  | 'network';

const HINTS: Partial<Record<LlmErrorKind, string>> = {
  auth: 'LLM_API_KEY 값을 확인하세요.',
  forbidden:
    '키가 맞다면 이 PC의 외부 출구 IP가 LLM IP 화이트리스트에 있는지 확인하세요 (재택/VPN 시 IP가 바뀜).',
  not_found:
    '요청 URL(LLM_BASE_URL + LLM_CHAT_ENDPOINT)이 잘못되었습니다. 위 POST 주소에 경로가 중복되거나 빠지지 않았는지 확인하세요.',
  timeout: 'LLM_TIMEOUT_MS를 늘리거나 LLM 서버 상태를 확인하세요.',
  network: 'LLM_BASE_URL과 사내망/VPN 연결 상태를 확인하세요.',
  bad_response: '응답 형식이 어댑터와 다릅니다. LLM_ADAPTER / LLM_CHAT_ENDPOINT 설정을 확인하세요.',
};

/** LLM 호출 실패. 메시지에는 API Key나 프롬프트 본문을 절대 포함하지 않는다. */
export class LlmError extends Error {
  readonly kind: LlmErrorKind;
  readonly status: number | undefined;

  constructor(kind: LlmErrorKind, message: string, status?: number, options?: ErrorOptions) {
    super(message, options);
    this.name = 'LlmError';
    this.kind = kind;
    this.status = status;
  }

  get hint(): string | undefined {
    return HINTS[this.kind];
  }
}

export function errorKindFromStatus(status: number): LlmErrorKind {
  if (status === 401) return 'auth';
  if (status === 403) return 'forbidden';
  if (status === 404 || status === 405) return 'not_found';
  if (status === 429) return 'rate_limit';
  if (status >= 500) return 'upstream';
  return 'bad_response';
}
