# JUSTU 프론트엔드·백엔드 인수인계

## 범위와 실행 위치

- GitHub 반영 브랜치: `replit-ui`. `main`에는 푸시하거나 병합하지 않는다.
- 현재 모바일 앱: `artifacts/nexora-mobile` (`@workspace/nexora-mobile`, Expo).
- 웹 앱: `artifacts/nexora-web` (`@nexora/admin`, React/Vite).
- API: `artifacts/api-server` (`@nexora/api`, Express).
- 공통 계약: `packages/shared`. DB: `packages/db` (기존 Prisma/PostgreSQL).
- 기존 React Native CLI 패키지 `apps/mobile`은 보존되어 있지만 현재 Expo 미리보기의 실행 위치는 아니다.

## 주요 변경

- JUSTU 심볼 브랜딩, 영어·아랍어/RTL 모바일 탐색·프로필·채팅·계정 화면.
- 가입 전에 캐릭터 탐색과 체험 대화 제공. 명시적으로 가입하면 현재 앱 세션의 같은 대화로 복귀.
- 미국 우선 가상 캐릭터 30명: 실사 22명·일러스트 8명, 남녀 각 15명. 오리지널 세계관 4개와 검색·성별·스타일·관심사 필터.
- 카드·프로필은 각기 다른 자세와 활동을 담은 장면 이미지 사용. 작은 아바타와 보정된 웹 얼굴 애니메이션 이미지는 별도로 보존.
- For Him / For Her: 블루·여성 우선 / 핑크·남성 우선. 다른 캐릭터를 숨기지 않으며 계정 성별·명시적 탐색 필터와 독립적으로 동작.
- 비회원 취향은 기기, 회원의 성별·콘텐츠 취향은 사용자별 DB에 저장. 회원 취향 저장 실패 시 이전 선택 유지 및 재시도 제공.
- 자체 이메일/비밀번호 인증: bcrypt 해시, httpOnly 쿠키 세션, 계정별 Like/Pass/Super Like 저장. Replit Auth·Clerk는 사용하지 않음.
- 실제 사람 연결·메시지·차단·신고 저장과 동의 기반 성향 미리보기. 운영자가 검토한 유효한 연령 확인이 필요하며 셀프 승인이나 공개 우회 경로는 없음. 성인과 청소년은 분리하고 13–17세는 친구만 허용.
- 창작자 정책 초안과 계산기: 대화 매출 30%, 콘텐츠 80%, 후원 90%, 선발형 월 지원금 $1,200. 실제 결제·정산·지원금 지급 연동은 아님.

## 추가 API

아래는 API 서버 기준 경로다. 현재 브라우저 미리보기에서는 같은 출처의 `/api` 프록시를 통해 호출한다.

| 메서드 | 경로 | 용도 |
| --- | --- | --- |
| GET | `/v1/auth/me` | 현재 인증 상태 |
| POST | `/v1/auth/register`, `/v1/auth/login`, `/v1/auth/logout` | 가입·로그인·로그아웃 |
| GET | `/v1/discovery`, `/v1/discovery/:characterId` | 회원 캐릭터 목록·프로필 |
| PUT | `/v1/me/swipes/:characterId` | 사용자별 Like/Pass/Super Like |
| GET, PUT | `/v1/me/preferences` | 선택적 내 성별 설정 |
| GET, PUT | `/v1/me/audience` | 선택적 콘텐츠 취향 |
| GET | `/v1/guest/characters`, `/v1/guest/characters/:characterId` | 비회원 캐릭터 목록·프로필 |
| GET | `/v1/guest/session` | 쿠키 기반 체험 이용량 |
| POST | `/v1/guest/chat` | 모의 체험 대화 |
| GET, PUT, DELETE | `/v1/people/me` | 사람 연결 프로필 조회·저장·탈퇴 |
| PUT | `/v1/people/analysis-consent` | 선택적 분석 동의·철회 |
| POST | `/v1/people/analyze` | 동의한 사용자 발화의 키워드 기반 모의 분석 |
| GET | `/v1/people/recommendations`, `/v1/people/connections` | 추천·연결 목록 |
| POST | `/v1/people/requests` | 연결 요청 |
| PUT | `/v1/people/requests/:id` | 연결 요청 응답 |
| GET, POST | `/v1/people/conversations/:id/messages` | 권한 있는 사람 간 메시지 조회·전송 |
| POST | `/v1/people/blocks`, `/v1/people/reports` | 차단·신고 |

기존 `src/ai`, `src/conversation`, `/v1/qa/chat` 구현 내용은 보존했다. 체험 라우트는 모의 미리보기에서만 명시적으로 활성화하며, 실제 사내 LLM 접근을 비회원에게 열지 않는다.

## 환경변수

새 이름은 각 `.env.example`에 **값 없이** 선언되어 있다.

| 파일 | 새 변수 | 설명 |
| --- | --- | --- |
| `artifacts/api-server/.env.example` | `SESSION_SECRET` | 최소 32자 세션 서명 비밀값. 별도 비밀 저장소/로컬 환경에서 설정 |
| `artifacts/nexora-mobile/.env.example` | `EXPO_PUBLIC_API_BASE_URL` | Replit 밖 네이티브 앱에서 접근 가능한 앱 API 주소. LLM 주소나 자격증명을 넣지 않음 |
| `artifacts/nexora-mobile/.env.example` | `EXPO_PUBLIC_DEFAULT_LOCALE` | 선택적 초기 언어 `en` / `ar` |

기존 `DATABASE_URL`도 필요하다. 모의 미리보기에는 실제 LLM API 키나 Clerk 키가 필요하지 않다. 기존 사내 실행용 환경변수는 원래의 스키마와 예제에 유지되어 있다.

`.env`·토큰·비밀번호·실제 연결 문자열을 Git에 추가하지 않는다. `EXPO_PUBLIC_*`와 `VITE_*`는 클라이언트에 포함되므로 비밀값을 넣지 않는다.

## Prisma 모델·마이그레이션

- 인증/선택: `User`, `Session`, `UserSwipe`.
- 체험 할당량·재시도: `GuestTrial`, `GuestTrialRequest`.
- 사람 연결: `PeopleAgeAssurance`, `PeopleProfile`, `PeopleConnection`, `PeopleMessage`, `PeopleBlock`, `PeopleReport`.
- `User.gender`, `User.audienceMode`는 미선택을 허용하는 nullable 필드.
- 스키마: `packages/db/prisma/schema.prisma`.
- 커밋된 마이그레이션: `packages/db/prisma/migrations/` 아래 각 디렉터리의 `migration.sql`.

```text
20261204040000_auth_and_user_swipes
20261207030000_guest_preview_trials
20261207040000_optional_user_gender
20261207050000_people_connections
20261207060000_audience_preference
```

새 ORM·Replit 전용 DB API로 교체하지 않았다. DB 데이터·세션·비밀번호 해시 자체는 저장소에 포함하지 않는다.

## 실행 방법

Node.js 24+, pnpm 10+, PostgreSQL이 필요하다.

1. API 환경에 `DATABASE_URL`, `SESSION_SECRET`을 안전하게 설정한다. 로컬 `.env`를 사용할 경우 위치는 `artifacts/api-server/.env`이며 Prisma 설정도 이 파일을 읽는다.
2. 설치·클라이언트 생성 후 연결 대상 DB를 확인하고 커밋된 마이그레이션을 적용한다.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm --filter @nexora/db db:generate
pnpm --filter @nexora/db db:deploy
pnpm dev:preview
```

`dev:preview`는 모의 API와 웹 앱을 실행한다. API는 `127.0.0.1:4100`에 두고 웹의 `/api` 프록시로 접근한다. 정상 사내 실행 명령의 네트워크 제한과 실제 서비스 환경 검증은 변경하지 않았다.

### 모바일

- Replit에서는 관리형 `artifacts/nexora-mobile: expo` 워크플로를 사용한다. 같은 서비스를 중복 실행하지 않는다.
- 회사 환경의 실제 네이티브 기기에서는 접근 가능한 **앱 API 서버**와 `EXPO_PUBLIC_API_BASE_URL`을 설정한 다음 아래처럼 Expo를 실행한다. 휴대폰의 localhost는 개발 PC가 아니다.

```sh
pnpm --filter @workspace/nexora-mobile exec expo start --lan --port 8081
```

패키지의 `dev` 명령은 Replit 미리보기 래퍼이므로 Replit 밖에서는 위 Expo 명령을 직접 사용한다. Replit 전용 `/api` 개발 프록시를 외부 환경에서도 자동 제공한다고 가정하지 않는다.

## 검증과 남은 제한

- 비밀값·클라이언트 환경변수·환경 예제 검사, API 타입 검사/144개 테스트, Prisma 스키마 검증 통과.
- 모바일/웹 타입 검사, 30장 이미지 자산 검사, 휴대폰 크기 카드·프로필·채팅 아바타와 웹 이미지 검증 통과.
- iOS·Android·웹 Expo 번들 생성 및 Vite 웹 빌드 통과. 실제 iOS/Android 기기의 재실행 후 로그인 유지는 별도 기기 검증이 필요하다.
- AI 채팅 이력은 현재 앱 세션 메모리이며 영구 계정 보관이 아니다. 사람 간 메시지는 DB에 저장한다.
- 체험은 쿠키 기준 24시간 내 완료 응답 10회이며 실제 과금·강력한 부정 이용 방지 시스템이 아니다.
- 사람 성향 분석은 키워드 모의 분석이다. 사내 LLM 연동이 아니며 공개 청소년 메시징 출시 승인을 뜻하지 않는다. 운영·보호 조건은 `docs/people-connections.md` 참조.
- 이 변경에서는 운영 DB 마이그레이션이나 서비스 배포를 수행하지 않는다.
