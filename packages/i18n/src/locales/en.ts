// 기준(source) 로케일. 모든 키는 이 파일에서 시작하며, ar.ts는 동일한 구조를 강제받는다.
export const en = {
  common: {
    appName: 'NEXORA',
    ok: 'OK',
    cancel: 'Cancel',
    retry: 'Try again',
    language: 'Language',
  },
  settings: {
    language: 'Language',
    languageRestartNotice: 'The app will restart to apply the language change.',
  },
  qaChat: {
    title: 'AI Chat Test',
    subtitle: 'Internal QA only. Messages are sent to the NEXORA AI through the API server.',
    placeholder: 'Type a message…',
    send: 'Send',
    stop: 'Stop',
    clear: 'Clear',
    streaming: 'Streaming',
    you: 'You',
    assistant: 'NEXORA AI',
    empty: 'Send a message to start testing.',
    thinking: 'Thinking…',
    errorPrefix: 'Error',
    meta: '{{model}} · {{latency}} ms',
  },
} as const;
