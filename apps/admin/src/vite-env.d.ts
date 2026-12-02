/// <reference types="vite/client" />

// 브라우저 번들에 포함되는 값 (공개값만). 서버 전용 설정은 vite.config.ts에서만 읽는다.
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_DEFAULT_LOCALE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
