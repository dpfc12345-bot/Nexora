# 사내 QA 테스트 환경 (사무실 LAN 전용)

개발자 PC에서 실행 중인 NEXORA Admin 웹을 **같은 사무실 네트워크의 다른 직원 PC 브라우저**에서 테스트하는 방법입니다.

> **범위**
>
> - 이번 단계: PC 웹 브라우저(Admin 웹의 AI 채팅 테스트 화면)
> - 모바일 앱 QA는 다음 단계에서 다룹니다.
> - **외부 인터넷 공개는 하지 않습니다.** 터널(Cloudflare Tunnel, ngrok 등)과 공유기 포트포워딩은 사용하지 않습니다.

---

## 1. 구조

```
 동료 PC 브라우저 ──(사무실 LAN)──▶ 개발자 PC :5173  Admin (Vite, 0.0.0.0)
                                          │  /api/* 프록시 (같은 PC 내부)
                                          ▼
                                   127.0.0.1:4000  API 서버 (LAN에서 접근 불가)
                                          │  Authorization: Bearer LLM_API_KEY
                                          ▼
                                     사내 LLM API (IP 화이트리스트)
```

| 포트 | 서비스                 | 바인딩                          | LAN 노출              |
| ---- | ---------------------- | ------------------------------- | --------------------- |
| 5173 | Admin 개발 서버 (Vite) | `pnpm dev:qa` 실행 시 `0.0.0.0` | ✅ 사무실 서브넷만    |
| 4000 | API 서버               | `127.0.0.1`                     | ❌ Vite 프록시만 접근 |
| 5432 | PostgreSQL (docker)    | `127.0.0.1`                     | ❌                    |

핵심 원칙:

- **브라우저는 LLM을 직접 호출하지 않습니다.** 요청 경로는 항상 `브라우저 → /api (Vite 프록시) → API 서버 → 사내 LLM`입니다.
- **LLM API Key는 `apps/api/.env`에만 있습니다.**
  - 브라우저 번들에는 `VITE_` 값만 들어갑니다.
  - `pnpm check:client-env`가 클라이언트 env에 비밀값처럼 보이는 키가 있으면 실패합니다.
- **LLM IP 화이트리스트 정책은 그대로입니다.** LLM이 보는 요청 출발지는 항상 개발자 PC의 회사 출구 IP입니다. 동료 PC는 LLM과 직접 통신하지 않습니다.
- **Admin 브라우저 코드에 서버 주소를 하드코딩하지 않습니다.** 브라우저는 상대 경로 `/api`만 호출합니다. 실제 API 주소는 Vite 설정(`API_PROXY_TARGET`)이 갖고 있습니다.

---

## 2. 개발자 PC 준비 (최초 1회)

### 2-1. 환경변수

```bash
cp apps/api/.env.example   apps/api/.env
cp apps/admin/.env.example apps/admin/.env
```

`apps/api/.env`에서 채울 값:

| 키                                        | 설명                                                    |
| ----------------------------------------- | ------------------------------------------------------- |
| `LLM_BASE_URL`                            | 사내 LLM 주소 (예: `https://llm.company.internal`)      |
| `LLM_API_KEY`                             | Bearer 토큰 (**절대 커밋·공유 금지**)                   |
| `LLM_MODEL`                               | 모델 이름                                               |
| `LLM_CHAT_ENDPOINT`                       | 채팅 경로 (기본 `/v1/chat/completions`)                 |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | 각각 32자 이상의 서로 다른 랜덤 값 (아래 명령으로 생성) |
| `QA_CHAT_ENABLED`                         | `true` (QA 채팅 엔드포인트 활성화)                      |

JWT 비밀값 생성:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

`HOST`는 **`127.0.0.1` 그대로 둡니다.** API를 LAN에 열 필요가 없습니다.

### 2-2. LLM 연결 확인

```bash
pnpm llm:ping                 # 연결 및 응답 확인
pnpm llm:ping "안녕하세요"      # 메시지를 지정해서 확인
pnpm llm:ping --raw           # 원본 응답 JSON 출력 (응답 형식 확인용)
```

| 결과                   | 의미                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| `✔ OK`                 | 정상                                                                                                         |
| `auth (HTTP 401)`      | `LLM_API_KEY` 확인                                                                                           |
| `forbidden (HTTP 403)` | 키가 맞다면 **이 PC의 출구 IP가 화이트리스트에 있는지** LLM 담당자에게 확인 (재택이나 VPN 사용 시 IP가 바뀜) |
| `network`              | `LLM_BASE_URL`, 사내망/VPN 연결 확인                                                                         |
| `bad_response`         | 응답 형식이 예상과 다름. 오류 메시지에 응답 구조가 표시되므로 `--raw` 결과와 함께 공유                       |

### 2-3. 네트워크 프로필을 "개인(Private)"으로

Windows는 네트워크를 **공용(Public)**으로 인식하면 들어오는 연결을 차단합니다. 사무실 네트워크는 **개인(Private)**이어야 합니다.

상태 확인 (관리자 권한 불필요):

```powershell
.\scripts\windows\qa-firewall.ps1
```

공용으로 되어 있으면 다음 중 하나로 변경합니다.

- **설정 화면:** 설정 → 네트워크 및 인터넷 → 이더넷(또는 Wi-Fi) → 네트워크 프로필 유형 → **개인 네트워크**
- **관리자 PowerShell:**

  ```powershell
  Get-NetConnectionProfile                                        # InterfaceAlias 확인
  Set-NetConnectionProfile -InterfaceAlias "이더넷" -NetworkCategory Private
  ```

회사 도메인에 가입된 PC는 프로필이 `DomainAuthenticated`로 표시되고 변경할 수 없습니다. 이 경우 2-4에서 `-IncludeDomain` 옵션을 사용하세요.

> ⚠ 카페나 외부 Wi-Fi는 **절대 Private으로 바꾸지 마세요.** 방화벽 규칙은 Private 프로필에만 적용되므로, Public 네트워크에서는 계속 차단됩니다.

### 2-4. 방화벽 규칙 (필요한 경우에만)

Node.js를 처음 실행할 때 Windows 방화벽 팝업이 뜨면, **"개인 네트워크"만 체크하고 "공용 네트워크"는 체크하지 마세요.**

팝업을 놓쳤거나 동료가 접속하지 못하면 스크립트로 **5173 포트 하나만** 엽니다.

```powershell
# 관리자 권한 PowerShell
.\scripts\windows\qa-firewall.ps1 -Action Add -WhatIf   # 변경 없이 미리보기
.\scripts\windows\qa-firewall.ps1 -Action Add           # Private 프로필 + 같은 서브넷(LocalSubnet)만 허용
.\scripts\windows\qa-firewall.ps1 -Action Add -IncludeDomain   # 도메인 PC인 경우
.\scripts\windows\qa-firewall.ps1 -Action Remove        # QA 종료 후 제거
```

생성되는 규칙은 다음과 같습니다.

| 항목          | 값                                                |
| ------------- | ------------------------------------------------- |
| 방향          | Inbound                                           |
| 프로토콜/포트 | TCP **5173**                                      |
| 프로필        | **Private** (+ 선택 시 Domain). **Public은 제외** |
| 원격 주소     | **LocalSubnet** (같은 사무실 서브넷)              |
| 그룹          | `NEXORA QA`                                       |

4000(API)과 5432(DB)는 **열지 않습니다.** 둘 다 127.0.0.1에만 바인딩되어 있습니다.

---

## 3. QA 서버 실행

```bash
pnpm dev:qa     # API(127.0.0.1:4000) + Admin(0.0.0.0:5173) 동시 실행
pnpm qa:info    # 이 PC의 LAN IP, 공유할 URL, 서버 상태 확인
```

`pnpm qa:info` 출력 예:

```
이 PC의 LAN IP
  192.168.15.75    (이더넷)

동료에게 공유할 주소 (같은 사무실 네트워크에서만 접속 가능)
  http://192.168.15.75:5173/

서버 상태
  API   http://127.0.0.1:4000/health   ✔ 200
  Admin http://127.0.0.1:5173/        ✔ 200
  LAN   http://192.168.15.75:5173/api/health   ✔ 200
```

LAN IP를 수동으로 확인하려면 PowerShell에서 `ipconfig`를 실행해 사용 중인 어댑터의 **IPv4 주소**를 봅니다. `vEthernet`, `WSL`, `VMware` 같은 가상 어댑터의 주소는 제외합니다.

평소 개인 개발은 `pnpm dev`를 사용합니다. 이때는 Admin도 `127.0.0.1`에만 바인딩되어 LAN에 노출되지 않습니다.

---

## 4. 테스터(동료) 접속 방법

1. 개발자 PC와 **같은 사무실 네트워크**(유선 또는 사내 Wi-Fi)에 연결합니다.
2. 브라우저에서 개발자가 공유한 주소로 접속합니다. 예: `http://192.168.15.75:5173/`
3. **AI Chat Test** 화면에서 메시지를 보냅니다.
   - 오른쪽 위에서 **English / العربية**를 전환할 수 있습니다. 아랍어를 선택하면 화면 전체가 RTL로 바뀝니다.
   - **Streaming** 체크박스: 사내 LLM의 스트리밍 지원이 확인되기 전까지는, 체크해도 응답이 한 번에 표시됩니다.

---

## 5. 외부 비공개 보장 (다중 방어)

| 계층         | 조치                                                                                                                          |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| 바인딩       | API·DB는 `127.0.0.1`. Admin은 `dev:qa`일 때만 `0.0.0.0`                                                                       |
| 애플리케이션 | API와 Vite 모두 **루프백/사설 IP(10/8, 172.16/12, 192.168/16)가 아닌 접속을 403으로 차단**. `X-Forwarded-For`는 신뢰하지 않음 |
| 방화벽       | 5173만 허용. Private 프로필 + LocalSubnet 한정                                                                                |
| 운영 규칙    | 터널(Cloudflare Tunnel, ngrok 등), 공유기 포트포워딩, Public 프로필 개방 **금지**                                             |
| 검색엔진     | `<meta name="robots" content="noindex">`                                                                                      |
| 설정 검증    | `NODE_ENV=production`에서는 `QA_CHAT_ENABLED=true`와 `LLM_ADAPTER=mock`을 env 검증 단계에서 거부                              |

---

## 6. 문제 해결

| 증상                               | 확인                                                                                                                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 동료 PC에서 접속 안 됨 (시간 초과) | ① `pnpm qa:info`의 LAN 항목이 ✔인지 ② 네트워크 프로필이 Private인지 (`qa-firewall.ps1`) ③ 방화벽 규칙 추가 ④ 같은 서브넷인지 (게스트 Wi-Fi는 보통 분리되어 있음) |
| `Internal network only` (403)      | 사내 IP가 아닌 곳에서 접속. 사무실 네트워크 연결 확인                                                                                                            |
| 화면은 뜨는데 채팅 시 `LLM_*` 오류 | 개발자 PC에서 `pnpm llm:ping` 실행 → 2-2 표 참고. 상세 원인은 API 서버 콘솔 로그에 출력됨 (브라우저에는 상세 정보를 노출하지 않음)                               |
| `RATE_LIMITED` (429)               | IP당 분당 요청 수 초과. `QA_CHAT_RATE_LIMIT_PER_MIN` 조정                                                                                                        |
| `Port 5173 is in use`              | 다른 Vite 프로세스 종료. 또는 `apps/admin/.env`의 `ADMIN_DEV_PORT` 변경 후 방화벽 규칙도 `-Port`로 맞춤                                                          |
| LAN IP가 바뀜                      | DHCP 때문에 바뀔 수 있음. 매번 `pnpm qa:info`로 확인. 필요하면 IT팀에 IP 고정 요청                                                                               |

---

## 7. QA 종료 후 정리

```powershell
# 서버 종료: 실행 중인 터미널에서 Ctrl+C
.\scripts\windows\qa-firewall.ps1 -Action Remove   # 관리자 PowerShell, 방화벽 규칙 제거
```
