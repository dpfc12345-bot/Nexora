# NEXORA AI Avatar (사내 QA MVP — Nora 1명)

## 범위

- **캐릭터:** Nora 1명 (여성, Romantic Companion)
- **언어:** 영어와 사우디 아랍어
- **접근:** 내부 QA 화면만 (사내 LAN). 실제 유료 API는 관리자만 켤 수 있습니다.
- **이번 단계에서 하지 않는 것:** 다중 아바타, 실시간 영상통화, WebRTC 상시 연결

## 구조

```
채팅 텍스트 ── 기존 Conversation Orchestrator (변경 없음, 아랍어는 arabicDialect=saudi)
      │
      ▼  (아바타 또는 음성 모드가 켜져 있을 때만)
Avatar/Voice 계층 (대화 엔진과 분리)
  ├─ mock (기본, 비용 0)
  │    음성: 브라우저 Web Speech API (Edge 자연어 음성: en-US 여성 / ar-SA 여성)
  │    얼굴: 사진 1장 + Canvas 변형 (apps/admin/src/avatar/PhotoAvatar.tsx)
  │      - 입: 입술 경계선 아래를 내리고 입안·윗니를 그림. 단어 경계 이벤트로 Lip Sync 흉내
  │      - 눈: 2.5~6초 간격 랜덤 깜빡임 (가끔 두 번), 아주 작은 머리 움직임
  └─ live (관리자 전용, 업체 승인 후 구현)
       apps/api/src/avatar/types.ts 의 AvatarProvider 구현 1개를 추가
```

**서버 (`/v1/qa/avatar`, 대화 내용은 받지 않고 길이와 시간만 기록)**

| 엔드포인트                  | 용도                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `GET /config`               | 현재 모드, 업체, 관리자 여부, 한도                                                                           |
| `POST /sessions`            | 세션 시작. 아바타나 음성을 켤 때 호출. `mode: live`는 관리자 토큰이 있고 업체가 설정돼 있어야 함             |
| `POST /sessions/:id/speech` | 재생 1건 기록. 같은 메시지를 다시 재생하면 `cached`로 처리(비용 0). 한도를 넘으면 409를 돌려주고 세션을 종료 |
| `POST /sessions/:id/end`    | 세션 종료. 아바타와 음성이 모두 꺼지거나 페이지를 닫을 때                                                    |
| `GET /usage`                | 오늘 사용량 (세션 수, 클립 수, 캐시 재생 수, 글자 수, 재생 시간, 추정 비용)                                  |

사용 기록은 메모리와 `apps/api/var/avatar-usage.jsonl`(gitignore 대상)에 남깁니다. DB 단계에서 테이블로 옮깁니다.

**환경변수 (`apps/api/.env`)**

| 키                           | 기본값      | 설명                                                                |
| ---------------------------- | ----------- | ------------------------------------------------------------------- |
| `AVATAR_MODE`                | `mock`      | `live`는 업체 승인 후에만 사용                                      |
| `AVATAR_PROVIDER`            | `none`      | 승인 전에는 어떤 업체도 연동하지 않음                               |
| `AVATAR_SESSION_MAX_SECONDS` | `300`       | 세션당 최대 재생 시간                                               |
| `AVATAR_DAILY_MAX_SECONDS`   | `3600`      | 하루 전체 최대 재생 시간 (비용 상한)                                |
| `QA_ADMIN_TOKEN`             | (비어 있음) | live 모드를 켤 때 필요한 관리자 토큰 (24자 이상). 로그에서는 마스킹 |

## Nora 얼굴 이미지

- **현재 이미지:** Wikimedia Commons의 [X-Y plot of algorithmically-generated photorealistic portraits by nationality](https://commons.wikimedia.org/wiki/File:X-Y_plot_of_algorithmically-generated_photorealistic_portraits_by_nationality.png)에서 한 칸을 잘라 썼습니다.
  - Stable Diffusion으로 생성한 얼굴이라 실존 인물이 아닙니다.
  - 라이선스는 **CC BY-SA 4.0**입니다. 외부에 공개하려면 출처를 표기해야 하고, 변형본도 같은 라이선스로 공개해야 합니다.
  - 저장 위치는 `apps/admin/src/avatar/assets/nora-portrait.jpg`입니다.
- **용도:** 사내 QA용 임시 얼굴입니다. 서비스용 얼굴은 권리가 분명한 전용 AI 생성 이미지로 교체합니다. 실존 인물 사진은 쓰지 않습니다.
- **교체 방법:**
  1. 정면을 보고 입을 다문 얼굴 이미지를 고릅니다.
  2. `assets/`에 넣습니다.
  3. [portrait.ts](../apps/admin/src/avatar/portrait.ts)의 크기, 입꼬리·입술 경계선 좌표, 눈 중심과 크기를 다시 측정해 입력합니다.

## 비용 최적화 장치

- **텍스트 채팅:** 기존 구조 그대로입니다. 아바타와 음성은 추가 비용이 없는 mock이 기본입니다.
- **음성:** 사용자가 Voice 모드를 켜거나 재생 버튼을 누를 때만 생성합니다.
- **세션:** 아바타나 음성이 켜져 있을 때만 열고, 꺼지면 즉시 종료합니다. WebRTC 상시 연결은 없습니다.
- **중복 생성 방지:** 같은 메시지를 다시 재생하면 캐시 재생으로 집계합니다. live에서는 미디어 캐시를 사용할 예정입니다.
- **한도:** 세션별과 일별 최대 재생 시간을 넘으면 서버가 거부하고, 화면에서 음성이 자동으로 꺼집니다.
- **사용량 표시:** 아바타 아래에 세션 사용량을, 설정 → QA tools에 오늘 사용량을 표시합니다.

## 사용 방법 (QA)

1. `pnpm dev:qa`를 실행한 뒤 `http://<LAN IP>:5173` 에 접속합니다.
2. 상단의 **Avatar**로 Nora 얼굴을 켜고 끕니다. **Voice**를 켜면 새 답변을 자동으로 읽어 줍니다. 각 답변의 🔊 버튼으로 다시 들을 수 있습니다.
3. 아랍어 음성은 **Microsoft Edge 사용을 권장**합니다. Edge에는 무료 자연어 음성(ar-SA Zariyah 등)이 있고, Chrome에는 아랍어 음성이 없을 수 있습니다.
4. 관리자는 설정 → QA tools에 관리자 토큰을 넣고 "Use live avatar API"를 켭니다. 업체를 설정하기 전에는 자동으로 mock으로 동작하고, 그 사실을 화면에 안내합니다.
