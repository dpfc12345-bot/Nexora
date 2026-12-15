# @nexora/prompt-rules

Nexora의 프롬프트 규칙 모음. 영상 장면 작성, 영상 모델 프롬프트 문구, 안전 검사(미성년·실존 인물)를 한곳에 둔다.

- **의존성 없음.** 글과 순수 함수만 있다. 다른 프로젝트에는 `src/` 폴더를 그대로 복사해 쓰면 된다.
- **앱 코드는 조립만 한다.** `artifacts/api-server/src/video/*` 는 이 패키지의 규칙을 가져다 LLM 호출·JSON 정리·모델별 형식 맞추기만 한다.
- 규칙을 고칠 때는 이 패키지만 고친다. 고친 뒤 `pnpm --filter @nexora/api test` 로 확인한다.

## 파일 구성

| 파일 | 내용 |
|---|---|
| `src/safety/minor.ts` | 미성년 차단: `POSSIBLE_MINOR`(채팅), `MINOR_VIDEO`(영상 글), `ADULTS_ONLY_RULE`(LLM 지시) |
| `src/safety/real-person.ts` | 실존 인물(딥페이크) 차단: `mentionsRealPerson`(정규식), `FICTIONAL_PEOPLE_RULE`(LLM 지시), `realPersonCheckMessages`·`readRealPersonAnswer`(생성 직전 LLM 판정) |
| `src/video/scene-writer.ts` | 채팅 → 영상 타임라인을 쓰는 LLM 시스템 프롬프트 (`sceneWriterSystemPrompt`)와 그 조각 규칙들 |
| `src/video/ideas-writer.ts` | 채팅 → 영상 장면 후보 3~4개를 제안하는 LLM 시스템 프롬프트 |
| `src/video/model-prompt.ts` | 영상 모델 프롬프트에 들어가는 고정 문구 (그림체, 인물 고정, 좌우 고정, 대사 언어, 참조 이미지, 마지막 줄, 부정 프롬프트) |
| `src/video/types.ts` | 규칙이 읽는 최소 장면 모양 (`SceneLike`) |

## 절대 빼지 않는 규칙

| 규칙 | 어디서 막나 |
|---|---|
| **미성년** | 채팅에 미성년 표현이 있으면 아이디어·장면을 만들지 않음 → LLM 지시(`{"blocked":"minor"}`) → 결과 글을 `MINOR_VIDEO`로 다시 검사 → 사용자가 고친 프롬프트도 생성 직전에 다시 검사 |
| **실존 인물·딥페이크** | 사용자가 고른 장면 설명을 정규식으로 검사 → LLM 지시(모든 인물은 가상, 다른 사람은 이름 없는 일반인) → 생성 직전 사내 LLM이 REAL/FICTIONAL 판정. 답이 애매하면 만들지 않음 |
| **참조 이미지** | 서버에 등록된 캐릭터 대표 이미지만 씀. 스튜디오 사진은 절대 쓰지 않음 (이 규칙은 `api-server/src/http/routes/video.ts`의 `referenceFor`) |

## 영상 품질 규칙과 생긴 이유

실제 영상에서 문제가 생길 때마다 추가한 규칙들이다.

| 규칙 | 함수·상수 | 막는 문제 |
|---|---|---|
| 시간 구간 타임라인 (5초 2구간, 10초 3구간, 15초 3~5구간, 구간당 2~5초) | `shotCountFor`, `exampleCuts`, `shotRules` | 동작 순서가 뒤섞임 |
| 참조 이미지가 있으면 캐릭터 외모는 "Image 1 그대로" | `REFERENCE_LOOK` | 글로 쓴 머리색이 대표 이미지와 다름 |
| Image 1은 캐릭터에게만 | `REFERENCE_IMAGE_PREFIX`, `castLock` | 상대역이 캐릭터 얼굴로 바뀌어 '자기가 자기랑' 키스함 |
| 상대역에게 캐릭터와 확실히 다른 외모 | `partnerRule` | 두 사람이 섞임 |
| 정해진 인원, 끝까지 같은 사람, 복제 금지 | `castLock`, `shotRules` | 중간에 인물이 바뀌거나 두 번 나옴 |
| 키스·포옹은 옆에서 잡은 투샷, 클로즈업은 한 사람만 | `shotRules` | 얼굴이 겹치며 인물이 섞임 |
| 좌우 고정 (캐릭터 왼쪽, 상대역 오른쪽), 반대편 앵글 금지, 끊김 없는 한 테이크 | `screenSides`, `shotRules` | 컷이 바뀔 때 두 사람 자리가 뒤바뀜 |
| 대사는 채팅 언어로, 원어민 발음·입 모양 | `dialogueNote`, `shotRules` | 한국어 채팅인데 영어 대사 |
| 대사마다 누가 말하는지 표시 | `spokenLine` | 상대역 대사를 캐릭터가 말함 |
| 같은 채팅방의 인물 유지 (같은 사람은 이름·외모 그대로, 사람이 바뀌면 새 인물) | `castRules` | 영상마다 상대역 얼굴이 달라짐 |
| 화면 글자·자막·워터마크 금지 | `CLOSING`, `WAN_NEGATIVE_PROMPT` | 영상에 글자가 찍힘 |

## 다른 곳에서 쓰기

```ts
import { sceneWriterSystemPrompt, castLock, mentionsRealPerson } from '@nexora/prompt-rules';

const system = sceneWriterSystemPrompt({
  character: { name: 'Ava', gender: 'female', age: 27, occupation: 'barista', home: 'Seoul', bio: '...', personality: '...' },
  style: 'realistic',
  durationSec: 10,
  language: 'Korean',
});
// → 이 시스템 프롬프트로 LLM에 채팅을 보내면 JSON 장면이 온다.
// → 장면의 characters·shots 를 castLock / screenSides / dialogueNote 와 합쳐 영상 모델 프롬프트를 만든다.
```

장면 객체는 `SceneLike` 모양(`style`, `characters[{name, who, appearance}]`, `shots[{start, end, action, camera?, line?, speaker?}]`, `dialogueLanguage?`)만 맞추면 된다.
