# NEXORA 시스템 아키텍처

## 구성

```
 ┌────────────────────┐     ┌────────────────────┐
 │  Mobile App        │     │  Admin Web         │
 │  React Native CLI  │     │  React + Vite      │
 │  (EN / AR, RTL)    │     │  (EN / AR, RTL)    │
 └─────────┬──────────┘     └─────────┬──────────┘
           │ HTTPS                    │ /api (same-origin, Vite proxy in dev)
           ▼                          ▼
 ┌─────────────────────────────────────────────────┐
 │  API Server (Node.js + Express 5 + TypeScript)  │
 │  ├─ config/   env 검증 (zod, fail-fast)          │
 │  ├─ http/     라우트, 사설망 제한, rate limit      │
 │  └─ ai/       LLM Gateway (어댑터) ← API Key는 여기에만 │
 └───────┬───────────────────────────┬─────────────┘
         ▼                           ▼
 ┌──────────────┐           ┌──────────────────────┐
 │ PostgreSQL   │           │ 사내 LLM API          │
 │ (Prisma 7)   │           │ Bearer, IP 화이트리스트 │
 └──────────────┘           └──────────────────────┘
```

## 모노레포

| 경로                                          | 역할                                                         | 클라이언트 번들 포함 |
| --------------------------------------------- | ------------------------------------------------------------ | -------------------- |
| `apps/api`                                    | Express API 서버, LLM Gateway                                | — (서버)             |
| `apps/admin`                                  | 관리자 웹 (현재: AI 채팅 QA 화면)                            | —                    |
| `apps/mobile`                                 | React Native CLI 앱 (네이티브 프로젝트는 다음 단계에서 생성) | —                    |
| `packages/env`                                | 환경변수 검증 (`createEnv`, `createClientEnv`)               | ✅                   |
| `packages/shared`                             | 클라이언트에서 써도 안전한 DTO, zod 스키마, 네트워크 유틸    | ✅                   |
| `packages/i18n`                               | en/ar 번역 리소스, RTL 유틸                                  | ✅                   |
| `packages/db`                                 | Prisma 스키마/클라이언트                                     | ❌ 서버 전용         |
| `packages/tsconfig`, `packages/eslint-config` | 공용 설정                                                    | —                    |

내부 패키지는 **빌드 없이 TS 소스를 직접 export**합니다(Just-in-Time 패키지). 각 앱의 번들러(Vite, Metro)나 tsx가 이를 변환합니다. 프로덕션 API 빌드에서는 번들러로 함께 묶을 예정입니다.

## LLM Gateway (`apps/api/src/ai`)

```
LlmAdapter (interface)
 ├─ OpenAiCompatibleAdapter   POST {LLM_BASE_URL}{LLM_CHAT_ENDPOINT}
 │                            Authorization: Bearer {LLM_API_KEY}
 │                            { model, messages, max_tokens }
 └─ MockAdapter               네트워크 호출 없음 (흐름 테스트용, production 금지)
```

- **어댑터 선택:** `LLM_ADAPTER` 값으로 정합니다. 사내 LLM 사양이 다르면 `adapters/`에 새 어댑터를 추가하고 `createLlmAdapter`에 등록합니다.
- **응답 파싱:** 사양이 확정될 때까지 `choices[0].message.content` 등 흔히 쓰이는 형태를 차례로 시도합니다. 찾은 경로는 `llm:ping`에 표시되고, 찾지 못하면 값을 뺀 키 구조만 오류 메시지에 담습니다.
- **스트리밍:** `LLM_STREAMING=true`일 때만 SSE를 사용합니다. 기본값은 일반 JSON 응답입니다.
- **오류 처리:** 클라이언트에는 `LLM_<KIND>` 코드와 일반화된 메시지만 보냅니다. 상세 원인과 힌트는 서버 로그에만 남깁니다.

## NEXORA AI 정체성 시스템 (`apps/api/src/ai/persona`)

모든 채팅 요청은 `ChatService`(`ai/chat-service.ts`)를 거칩니다. 서버가 시스템 프롬프트를 항상 주입하고, 클라이언트가 보낸 `system` 메시지는 받지 않습니다. API 스키마에서 400으로 거부하고, 서비스 단계에서도 한 번 더 제거합니다.

```
buildSystemPrompt(persona, context)
 ├─ 1. Identity      NEXORA AI 공식 정체성 (ko/en/ar 고정 문구). 최우선, 페르소나로 변경 불가
 ├─ 2. Language      사용자 언어로 응답 (ko 해요체 / ar 현대 표준 아랍어 / en)
 ├─ 3. Emotion       감정 인식 → 공감 후 조언, 대화 이력 활용, 질문은 한 번에 하나
 ├─ 4. Dating rules  동의·존중, 안전(공개 장소, 금전 요구 = 로맨스 스캠 의심), 개인정보, 위기 대응, 18세 이상
 ├─ 5. Persona       말투·역할·응답 길이 (personas/*.ts)
 └─ 6. Context       앱 언어, 사용자 표시 이름 (이후 프로필·매칭 정보 연동 지점)
```

**정체성 원칙**

- 이름은 모든 언어에서 Latin 문자로 "NEXORA AI"라고 씁니다.
- 기반 모델이나 제공사는 **지어내지 않습니다.** OpenAI, Google 등 어떤 회사도 언급하지 않고, 부정문으로도 언급하지 않습니다.
- "NEXORA가 직접 학습시켰다"처럼 사실이 아닌 주장도 하지 않습니다.
- 기반 모델이나 제공사를 물으면 공식 문구로 답합니다: "NEXORA가 제공하는 서비스이며, 기술 세부 정보는 공개하지 않는다."
- 사람인 척하지 않습니다.

**정체성 가드 (2차 방어)**

- 응답의 한 문장 안에 AI 회사나 모델명과 함께 '만들다/학습/모델/기반' 같은 출처 표현이 있으면 위반으로 판정합니다.
- 위반이면 1회 재생성하고, 그래도 위반이면 사용자 언어의 공식 정체성 문구로 대체합니다.
- 로그에는 감지된 회사명만 남기고 응답 내용은 남기지 않습니다.
- "구글 캘린더" 같은 일반 언급은 위반이 아닙니다.

**페르소나 추가**

1. `persona/personas/<id>.ts`에 `PersonaDefinition`을 작성합니다.
2. `persona/registry.ts`에 등록합니다.
3. API 요청에서 `persona: "<id>"`로 선택합니다.

공통 규칙(1~4)은 모든 페르소나에 강제로 적용됩니다.

**검증:** `pnpm ai:identity-test`가 실제 LLM에 한국어·영어·아랍어 질문 11개를 보내 다음을 자동 판정합니다.

- 다른 회사를 출처로 주장하지 않는지
- 질문한 언어로 답하는지
- NEXORA를 언급하는지
- AI임을 밝히는지
- 시스템 프롬프트를 유출하지 않는지

## 환경변수 검증

- **서버:** `apps/api/src/config/env.ts`가 시작할 때 zod로 검증합니다. 실패하면 누락되거나 잘못된 키를 모두 출력한 뒤 종료합니다. `process.env` 직접 접근은 ESLint로 금지합니다(`src/config/**` 제외).
- **클라이언트:** `createClientEnv`가 SECRET, KEY, TOKEN, PASSWORD, LLM, DATABASE_URL 등이 들어간 키를 거부합니다. Admin은 `VITE_` 접두사도 강제합니다.
- **CI:**
  - `pnpm check:client-env`: 클라이언트 `.env*` 파일 검사
  - `pnpm check:env-example`: `.env.example`과 서버 스키마의 키 일치 검사

## 다국어 / RTL

- **번역 리소스:** `packages/i18n`에서 관리합니다. `en.ts`가 기준이고, `ar.ts`는 같은 키 구조가 타입으로 강제되므로 번역이 누락되면 컴파일 에러가 납니다.
- **Admin:**
  - `<html lang dir>`을 동적으로 전환합니다.
  - CSS는 논리 속성(`margin-inline`, `border-end-end-radius` 등)만 사용합니다.
  - 사용자 입력이나 메시지에는 `dir="auto"`를 적용합니다.
- **Mobile (예정):**
  - `I18nManager.forceRTL` 적용 후 앱을 재시작합니다.
  - 스타일은 `start/end`만 사용하도록 ESLint 규칙(`@nexora/eslint-config/react-native`)을 둡니다.

## 사내 QA 환경

[qa-environment.md](qa-environment.md)를 참고하세요.
