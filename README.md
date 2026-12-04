# NEXORA

AI 기반 데이팅 플랫폼 NEXORA의 모노레포입니다. Stona365 프로젝트와는 저장소, 패키지, DB, 환경변수를 모두 분리해서 운영합니다.

| 영역     | 스택                                            |
| -------- | ----------------------------------------------- |
| Mobile   | React Native CLI + TypeScript (Expo 미사용)     |
| Backend  | Node.js + Express 5 + TypeScript                |
| Database | PostgreSQL + Prisma 7                           |
| AI       | 사내 LLM API (Backend에서만 호출)               |
| Admin    | React 19 + Vite                                 |
| Tooling  | pnpm workspace + Turborepo, zod, Vitest, ESLint |
| i18n     | 영어(en), 아랍어(ar, RTL)                       |

자세한 설계는 [docs/architecture.md](docs/architecture.md)를 참고하세요.

## 폴더 구조

```
apps/
  api/        Express API 서버 + LLM Gateway (src/ai)
  admin/      관리자 웹 (현재: 사내 QA용 AI 채팅 테스트 화면)
  mobile/     React Native CLI 앱 (네이티브 프로젝트는 다음 단계에서 생성)
packages/
  env/        환경변수 검증 (zod)
  shared/     클라이언트에서 써도 안전한 DTO, 스키마
  i18n/       en/ar 번역 리소스, RTL 유틸
  db/         Prisma (서버 전용)
  tsconfig/   공용 tsconfig
  eslint-config/  공용 ESLint (process.env 직접 접근 금지, RTL 스타일 규칙)
infra/        로컬 PostgreSQL (docker compose, 127.0.0.1에만 바인딩)
scripts/      env 검사, qa-info, Windows 방화벽 스크립트
docs/         아키텍처, 사내 QA 환경 문서
```

## 시작하기

**사전 요구사항:**

- Node.js 24 이상 (`.nvmrc`)
- pnpm 10 이상 (`corepack enable`)
- Docker (DB를 사용할 때만)

```bash
pnpm install

# 환경변수 (실제 값은 각 .env 파일에만 저장하고 커밋하지 않음)
cp apps/api/.env.example   apps/api/.env      # LLM_*, JWT_* 값 입력
cp apps/admin/.env.example apps/admin/.env

pnpm --filter @nexora/api env:check   # 서버 env 검증 (비밀값은 마스킹되어 출력)
pnpm llm:ping                         # 사내 LLM 연결 확인
pnpm dev                              # API + Admin 실행 (내 PC 전용, 127.0.0.1)
```

브라우저에서 http://127.0.0.1:5173 으로 접속하면 AI 채팅 테스트 화면이 열립니다.

## 사내 QA (사무실 LAN 전용)

```bash
pnpm dev:qa     # Admin을 사무실 LAN에 노출 (API는 계속 127.0.0.1)
pnpm qa:info    # 동료에게 공유할 URL과 서버 상태
```

네트워크 프로필과 방화벽 설정, 외부 비공개 원칙은 **[docs/qa-environment.md](docs/qa-environment.md)**에 정리되어 있습니다.

## 사내 LLM 설정

`apps/api/.env`에서 설정합니다. 이 값들은 서버에만 존재합니다.

| 키                      | 설명                                                     | 기본값                 |
| ----------------------- | -------------------------------------------------------- | ---------------------- |
| `LLM_BASE_URL`          | LLM 서버 주소                                            | (필수)                 |
| `LLM_API_KEY`           | `Authorization: Bearer` 토큰                             | (필수)                 |
| `LLM_MODEL`             | 요청 body의 `model`                                      | (필수)                 |
| `LLM_CHAT_ENDPOINT`     | 채팅 경로                                                | `/v1/chat/completions` |
| `LLM_STREAMING`         | SSE 스트리밍 사용 여부 (미확인 상태라 꺼 둠)             | `false`                |
| `LLM_TIMEOUT_MS`        | 요청 타임아웃                                            | `30000`                |
| `LLM_MAX_OUTPUT_TOKENS` | 요청 body의 `max_tokens`                                 | `1024`                 |
| `LLM_ADAPTER`           | `openai-compatible` 또는 `mock` (LLM 없이 흐름만 테스트) | `openai-compatible`    |

요청 형식: `POST {LLM_BASE_URL}{LLM_CHAT_ENDPOINT}`, body `{ model, messages, max_tokens }`

```bash
pnpm llm:ping                 # 기본 메시지로 확인
pnpm llm:ping "مرحبا"          # 메시지 지정
pnpm llm:ping --raw           # 원본 응답 JSON 출력 (응답 형식 확인용)
```

## 보안 원칙

1. **LLM API Key는 `apps/api/.env`에만 둡니다.** 모바일과 Admin은 LLM을 직접 호출하지 않고 항상 API 서버를 거칩니다.
2. **클라이언트 env에는 공개값만 둡니다.**
   - Admin은 `VITE_` 접두사가 붙은 값만 번들에 포함됩니다.
   - `pnpm check:client-env`가 SECRET, KEY, TOKEN, LLM 등이 들어간 키를 차단합니다.
3. **애플리케이션 코드에서 `process.env`를 직접 읽지 않습니다.** 검증된 env 모듈만 사용하며, ESLint로 강제합니다.
4. **`.env*` 파일은 커밋하지 않습니다.** `.env.example`만 커밋합니다.
5. **사내 QA 환경은 외부 인터넷에 공개하지 않습니다.** 터널, 포트포워딩, Public 프로필 개방을 금지합니다.
6. **비밀값은 로그와 콘솔에 출력하지 않습니다.**
   - `env:check`와 `llm:ping`은 비밀값을 `********(len N)` 형태로만 보여 줍니다(앞뒤 글자도 노출 안 함).
   - env 객체를 `console.log`나 `JSON.stringify`로 출력해도 민감한 키는 가려집니다.
   - API 서버와 스크립트의 stdout/stderr 전체에서 실제 비밀값 원문과 Bearer 토큰을 `[REDACTED]`로 바꿉니다(최종 방어선).
7. **커밋 전에 비밀값을 자동으로 검사합니다.** `pnpm install` 때 `.githooks/pre-commit`이 설치되어 `pnpm check:secrets --staged`를 실행합니다.
   - `.env` 파일, 인증서, 키 파일이 스테이징되면 커밋을 막습니다.
   - **로컬 `.env`의 실제 비밀값 원문**이 다른 파일에 들어간 경우에도 막습니다.
   - Private Key, Bearer 토큰, `KEY=값` 형태의 대입을 탐지합니다.
   - 의도된 예외는 해당 줄에 `secret-scan:allow` 주석을 답니다.
   - 이미 푸시된 키는 기록에서 지워도 유출로 보고 **즉시 폐기하고 재발급**합니다.

## 다국어 / RTL 규칙

- **번역 추가:** `packages/i18n/src/locales/en.ts`에 키를 추가하면 `ar.ts`에 번역이 없을 때 타입 에러가 납니다.
- **웹 CSS:** `left/right` 대신 논리 속성(`margin-inline-start`, `padding-inline`, `inset-inline-end` 등)을 사용합니다.
- **사용자 입력이나 메시지:** `dir="auto"`를 적용합니다.
- **React Native:** `marginLeft/Right` 대신 `marginStart/End`를 사용합니다(ESLint로 강제).

## 스크립트

| 명령                               | 설명                                                                 |
| ---------------------------------- | -------------------------------------------------------------------- |
| `pnpm dev`                         | API + Admin 개발 서버 (127.0.0.1)                                    |
| `pnpm dev:qa`                      | 사내 QA 모드 (Admin만 LAN에 노출)                                    |
| `pnpm qa:info`                     | LAN IP, 공유할 URL, 서버 상태                                        |
| `pnpm llm:ping`                    | 사내 LLM 연결 확인 (NEXORA 시스템 프롬프트 적용, `--raw`: 원본 모델) |
| `pnpm ai:companion-test`           | 실제 LLM으로 Companion 대화 품질 테스트 (ko/en/ar, 단일·연속·정체성) |
| `pnpm ai:identity-test`            | 위 테스트 중 정체성·프롬프트 유출 케이스만                           |
| `pnpm check`                       | secrets, client-env, env-example, lint, typecheck, test 전체 실행    |
| `pnpm check:secrets`               | 커밋 대상 파일의 .env 파일·비밀값 검사 (`--staged`: 스테이징 파일만) |
| `pnpm lint` / `typecheck` / `test` | 개별 검사                                                            |
| `pnpm db:up` / `db:down`           | 로컬 PostgreSQL (docker)                                             |
| `pnpm format`                      | Prettier                                                             |

## Git 규칙

- **기본 브랜치:** `main`. 작업은 `feat/*`, `fix/*`, `chore/*` 브랜치에서 하고 PR로 병합합니다.
- **커밋 메시지:** [Conventional Commits](https://www.conventionalcommits.org/) 형식을 씁니다. 예: `feat(api): add LLM gateway`
- **CI:** PR마다 `.github/workflows/ci.yml`이 `pnpm check`를 실행합니다.
