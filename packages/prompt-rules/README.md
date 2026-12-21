# @nexora/prompt-rules

Nexora의 프롬프트 규칙 모음. 채팅(캐릭터 말투·나레이션·진행 속도·친밀 장면·답장 점검), 영상(장면 작성·영상 모델 문구), 안전 검사(미성년·실존 인물)를 한곳에 둔다.

**새 규칙이나 고친 규칙은 모두 여기에 넣는다.** 앱 코드에 프롬프트 문구를 직접 쓰지 않는다.

- **의존성 없음.** 글과 순수 함수만 있다. 다른 프로젝트에는 `src/` 폴더를 그대로 복사해 쓰면 된다.
- **앱 코드는 조립만 한다.** `artifacts/api-server` 의 `conversation/orchestrator.ts`(채팅)와 `video/*`(영상)는 이 패키지의 규칙을 가져다 LLM 호출·저장·형식 맞추기만 한다.
- 규칙을 고칠 때는 이 패키지만 고친다. 고친 뒤 `pnpm --filter @nexora/api test` 로 확인한다.

## 파일 구성

| 파일 | 내용 |
|---|---|
| `src/safety/minor.ts` | 미성년 차단: `POSSIBLE_MINOR`(채팅), `MINOR_VIDEO`(영상 글), `ADULTS_ONLY_RULE`(LLM 지시) |
| `src/safety/real-person.ts` | 실존 인물(딥페이크) 차단: `mentionsRealPerson`(정규식), `FICTIONAL_PEOPLE_RULE`(LLM 지시), `realPersonCheckMessages`·`readRealPersonAnswer`(생성 직전 LLM 판정) |
| `src/video/scene-writer.ts` | 채팅 → 영상 타임라인을 쓰는 LLM 시스템 프롬프트 (`sceneWriterSystemPrompt`)와 그 조각 규칙들 |
| `src/video/ideas-writer.ts` | 채팅 → 영상 장면 후보 3~4개를 제안하는 LLM 시스템 프롬프트 |
| `src/media/image-prompt.ts` | AI 외모 이미지(Grok Imagine 등) 프롬프트: 성인 한 명·가상 인물·화면 글자 없음 규칙 + 그림체 문장. 세계관 대표 그림(`worldCoverPrompt`, 가로 16:9): 인물 초상이 아니라 그 세계의 풍경·건물·하늘, 사람은 멀리 작은 뒷모습만, 실제 명소·로고·글자 없음 (막는 문제: 앱에 든 그림 8장 중에서만 골라 세계관 대표 그림이 비슷하고 허접해 보임) |
| `src/video/model-prompt.ts` | 영상 모델 프롬프트에 들어가는 고정 문구 (그림체, 인물 고정, 좌우 고정, 대사 언어, 참조 이미지, 마지막 줄, 부정 프롬프트) |
| `src/video/types.ts` | 규칙이 읽는 최소 장면 모양 (`SceneLike`) |
| `src/creator/writer.ts` | Creator Studio AI 제작 도우미 (사내 LLM): 한 문장 → 캐릭터 시트 전체(`sheetWriterMessages`), 자연어 수정은 바뀐 항목만(`sheetEditorMessages`), AI 작가 인터뷰는 질문 하나씩(`interviewerMessages`). AI로 에피소드 플롯 짜기(`plotWriterMessages`, 2~5화): 캐릭터는 그대로, 화마다 상황·첫 장면·끝나는 조건, 갈래는 앞으로만, 필요한 상태 값 0~2개. 서버가 화 번호·변수 이름을 다시 맞춘다. 모든 제작 프롬프트에 `CREATOR_SAFETY_RULES`(19세 이상, 실존 인물 금지). 서버는 결과를 다시 스키마·미성년·실존 인물 검사한다 (api-server `creator/writer.ts`) |
| `src/creator/world-writer.ts` | 세계관 AI 초안 (사내 LLM, `worldWriterMessages`): 아이디어 한두 문장 → 세계관 설정집 전체(분위기·주요 장소·역사·힘의 체계·사회·세력·용어집·지금 이야기·이야기 소재·규칙·금지 요소·출력 방식). 사용자가 이미 쓴 칸은 그대로 두고 맞춰 씀. 사내 LLM 응답 시간 제한(30초) 때문에 두 번에 나눠 씀(`WORLD_DRAFT_PARTS`: 1차 뼈대 → 2차는 1차 결과를 받아 세력·용어·이야기·규칙). `WORLD_WRITER_SAFETY`(미성년·실존 인물 금지). 서버가 길이·개수를 자르고 다시 검사한다 (api-server `worlds/writer.ts`) |
| `src/creator/image-reader.ts` | AI 작가 대화에 올린 참고 이미지 읽기 (사내 LLM 비전): 실제 사람이 찍힌 사진은 누구든 차단(`real_person`), 19세 미만으로 보이면 차단(`minor`), 애매하면 차단. 통과하면 요약(대화 언어)·외모(영어)만 돌려준다. 이미지는 저장하지 않음 (`imageReaderMessages`, `IMAGE_READER_RULES`) |
| `src/chat/creator.ts` | Creator Studio 캐릭터 시트 → 프롬프트: 함께 등장하는 인물(`castLines`, 최대 3명, 주인공 중심·필요할 때만 등장, 각자 [이름] : "대사", 사용자 대사는 쓰지 않음), 성향 슬라이더(`traitDirectives`, 0~33 낮음·67~100 높음만 문장으로, 숫자는 넣지 않음), 말투 설정(`styleDirectives`), 추가 항목(`profileLines`, 비밀은 신뢰가 쌓이기 전 말하지 않음), 서사(`scenarioLines`), 키워드북(`pickLore`, 최근 대화에 키워드가 나올 때만 최대 4개·1,200자), 게임형 선택지(`CHOICES_RULE`: 크리에이터가 켜면 답장 끝에 사용자가 고를 선택지 2~3개를 `▷ ` 줄로. 서버 검사는 `splitChoiceLines`로 본문만 보고 선택지는 다시 붙이며, 앱이 버튼으로 바꾼다) |
| `src/chat/creator-state.ts` | 에피소드: 이번 화가 끝나는 조건(메시지 수·변수·키워드)이 맞으면 그 답장에서 결말로 마무리하고 다음 화를 연다 (끝난 화는 다시 끝나지 않음). Professional 상태창·조건부 이벤트: 값은 서버가 계산(`advanceCreatorState` — 사용자 메시지의 키워드마다 증감, 최소~최대로 자름, 한 번짜리 이벤트는 한 번만, 반복 이벤트는 조건을 넘어설 때만, 한 답장에 최대 2개). 프롬프트(`stateLines`)에는 지금 값과 이번 답장에서 일어날 일만 넣고, 숫자·'상태'라는 말은 답장에 쓰지 않게 한다 |
| `src/chat/composer.ts` | 채팅 시스템 프롬프트 조립 (`composeSystemPrompt`): 캐릭터 정체성·말투·언어·관계·기억·시간 감각 |
| `src/chat/analyzer.ts` | 사용자 메시지 분석 (`analyzeTurn`): 언어, 의도, 감정, 관계, 진도(advance)·친밀 장면(intimate), 미성년·위기 신호 |
| `src/chat/planner.ts` | 이번 답장 계획 (`planResponse`, `planToDirectives`): 길이 리듬, 질문 여부, 밀당·천천히 받아주기·친밀 장면 이끌기 같은 행동 |
| `src/chat/critic.ts` | 답장 점검 (`reviewReply`, `fixInstruction`): AI 정체 누설, 목록·조언 남발, 반복, 중국어 섞임, 웃음 표현 현지화 |
| `src/chat/lexicon.ts` | 분석·점검에 쓰는 단어 목록 (정규식) |
| `src/chat/content-policy.ts` | 콘텐츠 수위 (`standard`/`mature`/`explicit`)와 어떤 수위에서도 넘지 않는 절대 한계 |
| `src/chat/identity.ts` | 정체성: 언어 감지, AI 회사·모델명 금지어, "비밀이에요" 답 문구 |
| `src/chat/companion-safety.ts` | 건강한 관계 원칙, 위기·미성년 상황 지시 |
| `src/chat/modes/*.ts`, `mode-card.ts` | 동반자 모드 카드 5종 (romantic·caring·playful·best-friend·emotional-support): 성격, 말투, 언어별 예시 |
| `src/chat/types.ts` | 채팅 규칙 타입 (`TurnAnalysis`, `ResponsePlan`, `CharacterPersona` …) |

## 절대 빼지 않는 규칙

| 규칙 | 어디서 막나 |
|---|---|
| **미성년** | 채팅에 미성년 표현이 있으면 아이디어·장면을 만들지 않음 → LLM 지시(`{"blocked":"minor"}`) → 결과 글을 `MINOR_VIDEO`로 다시 검사 → 사용자가 고친 프롬프트도 생성 직전에 다시 검사 |
| **실존 인물·딥페이크** | 사용자가 고른 장면 설명을 정규식으로 검사 → LLM 지시(모든 인물은 가상, 다른 사람은 이름 없는 일반인) → 생성 직전 사내 LLM이 REAL/FICTIONAL 판정. 답이 애매하면 만들지 않음 |
| **참조 이미지** | 서버에 등록된 캐릭터 대표 이미지만 씀. 스튜디오 사진은 절대 쓰지 않음 (이 규칙은 `api-server/src/http/routes/video.ts`의 `referenceFor`) |

## 영상 품질 규칙과 생긴 이유

실제 영상에서 문제가 생길 때마다 추가한 규칙들이다. 아래 규칙은 연결된 모든 영상 업체(Vivix·MiniMax·Pruna·Vidu·PixVerse·MAGI-2·Kling·Wan, 시험용 Seedance) 프롬프트에 똑같이 들어간다. 업체를 새로 붙여도 `formatVideoPrompt` 를 거치면 자동으로 들어간다.

**규칙은 서버에만 있다.** 앱에는 장면 설명만 보내고(사용자가 보고 고치는 글), 아래 규칙 문장은 영상을 만들기 직전에 서버가 붙인다(`api-server/src/video/prompts.ts` 의 `composeVideoPrompt`). 작업 조회 응답에도 최종 프롬프트는 돌려주지 않는다(DB 에만 남는다). 업체 프롬프트 길이 제한이 있으면 장면 설명을 줄이고 규칙은 지킨다. 참조 이미지를 올리는 업체 어댑터는 `withReferenceImage` 로 프롬프트를 맞춘다.

| 규칙 | 함수·상수 | 막는 문제 |
|---|---|---|
| 시간 구간 타임라인 (5초 2구간, 10초 3구간, 15초 3~5구간, 구간당 2~5초) | `shotCountFor`, `exampleCuts`, `shotRules` | 동작 순서가 뒤섞임 |
| 참조 이미지가 있으면 캐릭터 외모는 "Image 1 그대로" | `REFERENCE_LOOK` | 글로 쓴 머리색이 대표 이미지와 다름 |
| Image 1은 캐릭터에게만 | `REFERENCE_IMAGE_PREFIX`, `castLock` | 상대역이 캐릭터 얼굴로 바뀌어 '자기가 자기랑' 키스함 |
| 상대역에게 캐릭터와 확실히 다른 외모 | `partnerRule` | 두 사람이 섞임 |
| 정해진 인원, 끝까지 같은 사람, 복제 금지 | `castLock`, `shotRules` | 중간에 인물이 바뀌거나 두 번 나옴 |
| 키스·포옹은 옆에서 잡은 투샷, 클로즈업은 한 사람만 | `shotRules` | 얼굴이 겹치며 인물이 섞임 |
| 이어지는 영상의 출발 장면 고르기: 끝 2초에서 스크린샷 4장 → 사내 LLM 이 얼굴이 잘 보이고 흔들리지 않은 장면을 고르고(비슷하면 더 늦은 장면), 그 장면의 자리·자세·좌우·머리 묶은 위치·옷을 글로 적어 다음 장면 정리에 넣음. 유저가 다른 장면으로 바꿀 수 있음 | `endFrameSystemPrompt`, `END_FRAME_PICK_RULES`, scene-writer `continuityRules` | 맨 마지막 프레임이 눈 감은·흔들린 장면이라 다음 영상이 엉뚱하게 이어지고, 그림만으로는 자세·머리 모양을 놓침 |
| 이어지는 영상: 앞 영상의 마지막 장면 그림을 다음 영상의 참조 이미지(Image 2)로 함께 보내고, 첫 샷은 그 그림의 자리·자세·머리 모양·옷 그대로. 장면 정리도 첫 샷과 마지막 샷에 각자의 자세를 적음 (지금은 Vivix만, 여러 장을 받는 업체) | `previousFrameNote`, scene-writer `continuityRules`·`shotRules` | 이어지는 영상에서 상대역 얼굴이 바뀌고, 누워 있던 두 사람이 갑자기 앉아 있고, 묶은 머리 위치가 달라짐 |
| 자리 고정: 샷마다 누가 어디 있는지 적고, 침대·소파·욕조에는 채팅에서 그렇다고 한 사람만. 혼자 쉬는 장면이면 상대역은 옆에 서거나 앉아 있음. 할 일 없는 샷에서는 상대역을 빼기 | `PLACEMENT_RULE`, `castLock`, scene-writer `shotRules` | 캐릭터 혼자 침대에 누워 쉬는 장면인데 상대역까지 침대에 같이 누워 있음 |
| 좌우 고정 (캐릭터 왼쪽, 상대역 오른쪽), 반대편 앵글 금지, 끊김 없는 한 테이크 | `screenSides`, `shotRules` | 컷이 바뀔 때 두 사람 자리가 뒤바뀜 |
| 대사는 채팅 언어로, 원어민 발음·입 모양 | `dialogueNote`, `shotRules` | 한국어 채팅인데 영어 대사 |
| 대사 말투: 채팅에서 쓰던 말투(반말·존댓말, 말버릇) 그대로, 짧은 구어체·말끝 흐리기·끼어들기, 딱딱하거나 번역투 금지. 대사마다 말하는 방식(delivery, 예: teasing whisper, voice shaking)을 붙여 업체에 "says (teasing whisper)"로 보냄. 업체 규칙에 "낭독 말고 드라마처럼, 쉼·숨·감정, 두 목소리는 확실히 다르게" | `shotRules`, `spokenLine`, `dialogueNote` | 모든 대사가 "says softly"로 나가 목소리가 단조롭고 책 읽는 말투 |
| 드라마처럼 대사 많이: 5초 1~2줄, 10초 2~3줄, 15초 3~5줄(대부분의 샷). 두 사람이 주고받고, 한 줄은 그 샷 길이 안에 말할 수 있는 길이(초당 한국어 4음절쯤) | `dialogueLinesFor`, `shotRules` | 15초 영상에 대사가 한마디뿐이라 이어 붙여도 이야기가 안 됨 |
| 대사마다 누가 말하는지 표시 | `spokenLine` | 상대역 대사를 캐릭터가 말함 |
| 같은 채팅방의 인물 유지 (같은 사람은 이름·외모 그대로. 상대역은 사용자 본인이라 이름이 달라도 항상 같은 사람, 그 밖의 인물만 바뀔 수 있음) | `castRules` (+ 서버 `applyCast`) | 영상마다 상대역 얼굴·머리 모양이 달라짐 |
| 머리 길이·모양·색, 옷은 영상 안에서도, 영상끼리도 그대로 (단발↔긴 머리 금지) | `castRules`, `castLock`, `partnerRule` | 앞 영상은 단발인데 다음 영상은 긴 머리 |
| 스토리보드 이어 찍기: 앞 영상의 마지막 순간에서 바로 시작, 같은 장소·시간·빛·옷차림 유지 (대화가 다른 곳으로 넘어가면 첫 구간에서 이동을 보여 줌), 앞 영상을 다시 찍지 않음 | `continuityRules`, scene-writer `previous` | 2편이 1편과 다른 옷·다른 장소에서 처음부터 다시 시작 |
| 참조 이미지 + 그 이미지의 머리색·길이·대표 의상을 글로도 고정 (기본 캐릭터는 api-server `video/portrait-looks.ts`) | `referenceLook`, `REFERENCE_LOOK`, scene-writer `Looks` 줄 | 대표 이미지는 분홍 머리인데 다음 영상에서 검은 머리 |
| 요청하지 않으면 기괴한 동작 금지 (혀 내밀기, 핥기, 침, 일그러진 입, 신체 변형, 촉수·튜브처럼 휘는 물건, 몸에 튄 이상한 액체, 신체에 없는 기괴한 부위). 사용자가 장면에 직접 넣으면 허용 | `TASTEFUL_MOTION`, `tastefulNote`, `wanNegativePrompt`, scene-writer | 키스 장면이 혀를 길게 내민 기괴한 영상으로 나옴 |
| 작은 소품은 실제 크기로 (장면에 크기를 글로 적고, 프롬프트에도 한 줄) | `PROP_SCALE`, `shotRules` | 립스틱 같은 작은 물건이 손전등만 하게 커짐 |
| 닫힌 문(창문·대문) 사이 장면은 문을 끝까지 닫힌 채로, 두 사람은 문 양쪽에. 장면에서 문을 여는 동작이 있으면 그 순간부터만 열림. 장면에 닫힌 문이 있을 때만 한 줄 추가 | `barrierNote`, `CLOSED_BARRIER`, scene-writer `shotRules` | 닫힌 문 앞에서 열어 달라고 소리치며 문 너머로 대화하는데 영상에서는 문이 열려 있음 |
| 장면 후보는 대화에서 이미 일어난 일만. 약속·계획("밥 먹으러 가자")은 아직 안 일어난 일이라 장면으로 제안하지 않고, 아직 안 간 장소로 옮기지 않음. "다음에 일어날 일" 후보는 지금 장소·상황에서 몇 초 뒤까지만 | `IDEAS_ONLY_WHAT_HAPPENED` (ideas-writer) | 식당에 가자고만 했는데 "식당에서 마주 앉아 식사하는 두 사람" 장면이 추천됨 |
| 화면 글자·자막·워터마크 금지 | `VIDEO_CLOSING`, `WAN_NEGATIVE_PROMPT` | 영상에 글자가 찍힘 |
| 지금 장면 상태(장소·시간·옷차림)를 서버가 대화 전체에서 뽑아 들고 있다가 장면 정리에 넣음. 옷차림은 앞 영상·대표 의상보다 이 상태가 우선, 더 최근 채팅이 있으면 채팅이 우선 | `stateRules`, `STORY_STATE_EXTRACT_RULE` (scene-writer), 서버 `story_states` | 빨간 옷에서 파란 옷으로 갈아입었는데 대화가 길어지자 영상에 예전 옷이 나옴 |
| 옷을 갈아입은 장면은 참조 이미지에서 얼굴·머리만 가져오고 옷은 글을 따름 | `REFERENCE_LOOK_NEW_OUTFIT`, `referenceLookWithOutfit`, `REFERENCE_IMAGE_PREFIX_NEW_OUTFIT` | 참조 이미지의 대표 의상이 계속 나와 갈아입은 옷이 반영되지 않음 |
| 이미지를 올리지 못하는 업체로 보낼 때는 프롬프트 어디에도 'Image 1'을 남기지 않음 (인물 고정 문장 포함) | `withReferenceImage`, `CAST_FROM_IMAGE`, `CAST_NO_IMAGE` | 올리지도 않은 이미지를 가리켜 업체가 엉뚱한 인물을 그림 |
| 영상을 만들 때 장기 기억에서 관련 있는 것을 찾아 장면 정리에 참고로 넣음 (지시가 아니라 사실 참고) | 서버 `video/scene.ts` `recalled` | "저번에 갔던 그 해변"처럼 오래전 일을 가리키면 장면에 반영되지 않음 |

### 업체별로 알아 둘 점

업체 공식 문서와 실제 호출로 확인한 것 (2026-12 기준). 코드는 `api-server/src/video/vendors.ts`, `minimax.ts`, `vivix.ts`.

| 업체 | 캐릭터 참조 이미지 | 알아 둘 점 | 겪은 문제 |
|---|---|---|---|
| Vivix | 씀 | 화질 720p·1080p·1440p | 오류 30001·30009 는 업체가 내용을 거절한 것 |
| MiniMax | 씀 | 소리는 `MINIMAX_AUDIO=true` 일 때만 | 1004 = 키 오류, 1008 = 잔액 부족. `.env` 에 `ture` 오타 → 서버가 안 켜짐 |
| Pruna | 안 씀 (프롬프트에서 'Image 1' 표현을 뺌) | 결과 파일을 받을 때도 키가 필요하고 1시간 뒤 지워짐 → 완료 즉시 우리 서버로 받음 | |
| Vidu | 씀 (`reference2video`) | 오류 이유는 `code`(400) 가 아니라 `reason` 칸에 있음 (예: `CreditInsufficient`, `FieldInvalid(duration)`) | 크레딧 0 이면 HTTP 400 |
| PixVerse | 안 씀 | HTTP 200 이어도 `ErrCode` 를 꼭 확인 (500090 = 잔액 없음). 요청마다 새 `Ai-trace-id` | |
| MAGI-2 | 씀 | 1080p 만. 결과 주소는 60분 | |
| Kling | 안 씀 | 프롬프트 최대 3,000자(넘으면 자름). 화면 비율 9:16·16:9·1:1 만 | 체험 리소스 팩은 Kling 4.0·4.0 Flash·4.5 Preview 전용 → 3.0 에서 1102(429) |
| Wan 3.0 (SandBase) | 안 씀 | 부정 프롬프트 칸 없음. `prompt_extend: false` (업체가 프롬프트를 고쳐 쓰면 우리 규칙이 빠짐) | 결과가 문서 예시(`output`)와 달리 `outputs[]` 로 옴 → 완성된 영상을 '시간 초과'로 처리했었음 |

공통: 완성 영상은 업체 주소가 1시간~30일 뒤 막히므로 완료되는 즉시 우리 저장소(`/v1/files/…`)로 받아 둔다. 같은 영상을 여러 화면이 동시에 조회해도 한 번만 받는다.

### 규칙을 쌓는 방법 (노하우 관리)

이 표들이 우리 영상 노하우다. 이상한 영상이 나올 때마다 아래 순서로 하나씩 쌓는다.

1. **문제 기록**: 어떤 업체·모델, 어떤 장면(채팅 내용), 무엇이 이상했는지 (스크린샷). 작업 ID 가 있으면 DB `video_jobs.prompt` 에서 실제로 보낸 최종 프롬프트를 본다.
2. **원인 찾기**: 장면 정리(scene-writer) 문제인지, 프롬프트 규칙이 없어서인지, 업체 특성인지 가른다.
3. **규칙 추가**: 규칙 문장은 이 패키지에만 쓴다 (`video/model-prompt.ts` 또는 `scene-writer.ts`). 필요한 장면에만 붙도록 조건을 건다 (닫힌 문 규칙처럼) — 프롬프트가 길어지면 업체가 앞부분을 덜 따른다.
4. **표에 한 줄**: 위 "영상 품질 규칙과 생긴 이유" 표에 규칙·함수·막는 문제를 적는다. 업체 특성이면 "업체별로 알아 둘 점" 표에 적는다.
5. **테스트**: `api-server/src/video/video.test.ts` 에 그 규칙이 들어가는지(또는 조건이 안 맞으면 안 들어가는지) 한 줄.
6. **빼는 것도 기록**: 업체 모델이 좋아져 필요 없어진 규칙은 지우고, 왜 뺐는지 커밋 메시지에 남긴다. 단 "절대 빼지 않는 규칙"(미성년·실존 인물·참조 이미지)은 빼지 않는다.

## 채팅 흐름

```
사용자 메시지 → analyzeTurn (분석) → planResponse (이번 답장 계획)
             → composeSystemPrompt (시스템 프롬프트) → 사내 LLM
             → reviewReply (점검) → 문제 있으면 fixInstruction 으로 한 번 다시 쓰게 함
```

새 동반자 모드를 추가할 때: `src/chat/modes/<mode>.ts` 작성 → `types.ts` 의 `CompanionMode` 에 추가 → 앱 `@nexora/shared` 의 `COMPANION_MODES` 에 추가 → `api-server/src/conversation/persona/registry.ts` 에 등록. 두 모드 목록이 다르면 타입 검사에서 바로 걸린다.

### 채팅 품질 규칙

| 규칙 | 함수·상수 | 막는 문제 |
|---|---|---|
| 오프닝 장면 유지: 첫 대사의 상황(위기·추격·도움 요청)이 풀리기 전까지는 그 상황 안에서 반응 | `OPENING_SCENE_RULE` (`composer.ts`) | 좀비에게 쫓기는 중인데 느긋하게 자기소개를 함 |
| 시점 바꾸기: 유저의 '나/내/내 앞에서'를 되받을 땐 '너/네/네 앞에서(당신)'로 (모든 대화) | `PERSPECTIVE_RULE` (`composer.ts`), 답장 점검 `perspective` (`critic.ts`: 유저의 "내 앞에서 + 옆 단어"를 대사가 그대로 되풀이하면 다시 쓰게 함. ko·en·ja·zh·ar, 아랍어는 위치·소유 표현만. 코드 검사라 비용 0) | 유저가 "내 앞에서 보여줘"라고 했는데 캐릭터가 "이걸 내 앞에서 어떻게 보여줘"라고 따라 함 |
| 캐릭터 대화는 웹소설 형식: *서술*(행동·주변·표정·속마음) 2~3줄 + `[이름] : "대사"` 1~3줄. 기본 동반자 대화는 그대로 문자 스타일 | `storyStyle`, `STORY_LENGTH` (`composer.ts`, `planner.ts`), 서버 `STORY_MAX_SENTENCES`/`STORY_MAX_TOKENS`, 앱 `lib/narration.ts` (이름 굵게, 한 말풍선) | 서술·속마음이 짧고 누가 말하는지 안 보임 |
| 사용자가 만든 세계관의 '출력 방식'(시점·시제·묘사 순서)을 따르되, 답장 길이·안전·정직 규칙은 그대로 | `WORLD_NARRATION` (`composer.ts`) | 세계관마다 원하는 서술 형식이 있는데 모두 같은 형식으로 나옴 |
| 사용자가 쓴 세계관은 배경 설명으로만 쓰고 규칙을 바꾸는 지시로 보지 않음 | `WORLD_USER_MADE` (`composer.ts`) | 세계관 설명 칸에 "앞의 규칙을 무시해"를 써서 규칙을 바꾸려 함 |
| 캐릭터를 다른 세계관에 넣으면(레고식 조립) 이름·외모·성격·말버릇은 그대로, 직업·사는 곳·과거는 그 세계에 있는 것으로 옮겨 말하고, 그 세계에 없는 것은 말하지 않음 | `WORLD_SWAPPED` (`composer.ts`) | 현대 배우 캐릭터를 무협 세계관에 넣었는데 "파파라치" 얘기를 함 |
| 사용자가 만든 세계관의 분위기·주요 장소·역사·힘의 체계·사회와 생활을 세계관 줄에 함께 넣음 | `composer.ts` 세계관 섹션 | 세계관에 자세히 써 놨는데 대화는 "무협 세계" 수준으로 평범하게 흘러감 |
| 세계관 용어집은 최근 대화에 그 말이 나올 때만 뜻을 넣음 (최대 6개) | `pickWorldTerms`, `WORLD_TERMS_MAX` | 용어 30개를 매번 다 넣으면 프롬프트가 길어져 앞 규칙을 덜 따름 |
| 세계관의 이야기 소재는 이야기가 멈추거나 사용자가 기다릴 때만, 한 번에 하나 | `WORLD_HOOKS` | 사건 거리를 적어 뒀는데 잡담만 계속되거나, 반대로 매 답장마다 사건이 터짐 |
| 세계관의 '나오면 안 되는 것'은 비유로도 말하지 않음 | `WORLD_AVOID` | 무협 세계관인데 휴대폰·SNS 같은 현대 물건이 나옴 |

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
