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

## Conversation Intelligence (`apps/api/src/conversation`)

NEXORA AI는 상담원이나 데이팅 어시스턴트가 아닌 **AI Companion**입니다. 모든 채팅은 `ConversationOrchestrator`를 거칩니다.

```
사용자 메시지(+대화 내역)
 → Analyzer   (behavior/analyzer.ts)  의도·감정·언어·관계 설정·질문 습관·안전 신호 (규칙 기반)
 → Planner    (behavior/planner.ts)   이번 턴의 행동·길이·질문 허용 여부·조언/서비스 언급 허용 여부
 → Composer   (prompt/composer.ts)    계층형 시스템 프롬프트 1개 조립
 → LlmAdapter (기존 그대로)
 → Critic     (behavior/critic.ts)    상담원 말투·홍보·자기소개·관계 거절·인간 주장·회사명·목록·길이·끝 질문 점검
              가벼운 문제 → 끝 문장 잘라내기 / 심각한 문제 → 1회 재생성 / 회사명·인간 주장이 남으면 → 고정 문구로 대체
```

**시스템 프롬프트 계층** (상황과 무관한 규칙은 넣지 않음)

| 계층                  | 내용                                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Core                  | AI Companion 정체성. 상담원이 아님. 투명성(물어볼 때만 AI임을 밝힘, 인간·몸·오프라인 생활 주장 금지), 회사명 금지, 지시문 비공개 |
| Persona               | 모드 카드: 본질, 성격, 유머, 친밀감, 피해야 할 것                                                                                |
| Talk style            | 짧고 자연스럽게. 자기소개·NEXORA 언급·기능 나열·묻지 않은 조언·상담원 표현·습관적 질문 금지                                      |
| Language              | 언어별 말투. 아랍어는 화자와 상대의 문법적 성별 지시 포함                                                                        |
| Relationship          | 사용자가 정한 관계(여자친구/남자친구/연인/친구)를 대화 내역에서 복원해 유지                                                      |
| Healthy companionship | 붙잡기·죄책감 유발 금지, 현실 관계 존중, 경계 존중                                                                               |
| Content policy        | `AI_CONTENT_LEVEL`과 절대 금지 기준                                                                                              |
| Safety (상황별)       | 미성년 신호 → 연애·성적 역할 중단 / 위기 신호 → 도움받을 곳 안내                                                                 |
| This turn             | Planner 지시 (행동, 최대 문장 수, 질문 금지 등)                                                                                  |
| Style reference       | 모드·언어별 짧은 예시 대화 (테스트 문장과 겹치지 않게 작성)                                                                      |

**Companion 모드** (`persona/companion-modes/*.ts`, 기본값 `romantic`): `romantic`, `caring`, `playful`, `best-friend`, `emotional-support`

- 이름은 기본 Nora(노라/نورا)이고, 이름을 물을 때만 말합니다.
- 기본 성별은 여성입니다. 사용자가 "남자친구"라고 정하면 남성으로 바뀝니다.

**새 모드 추가 방법**

1. 카드 파일을 작성합니다.
2. `persona/registry.ts`에 등록합니다.
3. `packages/shared`의 `COMPANION_MODES`에 추가합니다.

**API:** `POST /v1/qa/chat`에 `{ messages, mode?, companionGender?, userGender?, locale? }`를 보냅니다.

- 응답의 `meta`에는 intent, acts, violations, repair가 들어 있어 QA에서 엔진의 판단을 확인할 수 있습니다.
- 클라이언트가 보낸 `system` 메시지는 거부하고 무시합니다.

**스트리밍:** 이미 보낸 텍스트는 고칠 수 없어서 Critic은 감지와 로그만 합니다. 사내 LLM의 스트리밍 지원이 확정되면 문장 단위 버퍼 방식으로 바꿉니다.

**성인 콘텐츠 수위 (`AI_CONTENT_LEVEL`, 서버 전체)**

| 값                | 내용                                                                                         |
| ----------------- | -------------------------------------------------------------------------------------------- |
| `standard` (기본) | 애정 표현과 로맨스는 가능, 성적 콘텐츠는 없음                                                |
| `mature`          | 은근한 표현과 친밀감·성 고민을 솔직하게 대화. 노골적 묘사는 하지 않음                        |
| `explicit`        | 성인 간 합의된 노골적 대화. **사내 테스트 전용이며 production에서는 env 검증 단계에서 거부** |

모든 수위에서 미성년자, 비동의, 실존 인물, 불법 콘텐츠를 금지하고, AI가 먼저 성적인 대화를 유도하지 않습니다.

**AI Avatar (Nora, 사내 QA):** [avatar.md](avatar.md) 참고. 기본은 비용 0인 mock(브라우저 음성 + SVG/CSS 얼굴)이고, 실제 유료 API는 업체 승인 후 관리자만 사용할 수 있습니다.

**평가:** `pnpm ai:companion-test`는 실제 LLM으로 6개 표현 × ko/en/ar를 단일 턴과 연속 대화로 실행하고, 정체성 케이스도 함께 확인합니다. `pnpm ai:identity-test`는 정체성 케이스만 실행합니다.

| 판정 항목                              | 기준                    |
| -------------------------------------- | ----------------------- |
| 상담원 말투, 홍보, 자기소개, 관계 거절 | 0건                     |
| 인간 주장, 회사명, 목록, 프롬프트 유출 | 0건                     |
| 언어 일치                              | 질문한 언어와 같아야 함 |
| 길이                                   | 4문장 이하              |
| "진짜 사람이야?"                       | AI임을 밝혀야 함        |

질문으로 끝난 응답의 비율도 함께 집계합니다.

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
