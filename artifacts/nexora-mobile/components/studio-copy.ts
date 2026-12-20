import type { CreatorTrait } from '@nexora/shared';
import type { AppLocale } from '@/contexts/LocaleContext';

/** Creator Studio 화면 문구 (스튜디오 시작·AI 인터뷰·편집기). 5개 언어. */
export type StudioCopy = {
  back: string; title: string; editTitle: string;
  // 시작 화면
  startTitle: string; startSub: string; ideaLabel: string; ideaPh: string; ideaExamples: string[]; exampleLabel: string;
  aiMake: string; making: string; makingSub: string;
  otherWays: string; interview: string; interviewSub: string; manual: string; manualSub: string; importTitle: string; importSub: string;
  female: string; male: string; any: string;
  // 인터뷰
  interviewTitle: string; interviewHello: string; interviewPh: string; interviewPhNext: string; send: string; makeNow: string; restart: string;
  // 가져오기
  importPh: string; importRun: string; importBad: string; importAge: string; importFile: string;
  // 편집기 공통
  modes: Record<'beginner' | 'advanced' | 'professional', string>; modeSub: Record<'beginner' | 'advanced' | 'professional', string>; modePick: string; modePickSub: string; modeHas: Record<'beginner' | 'advanced' | 'professional', string>; modeFor: Record<'beginner' | 'advanced' | 'professional', string>; modeForLabel: string; modeHasLabel: string;
  save: string; saved: string; saving: string; test: string; del: string; delQ: string; cancel: string; need: string;
  syncedNote: string; localNote: string;
  // Beginner
  aiEdit: string; aiEditSub: string; aiEditPh: string; aiEditRun: string; aiEditing: string; aiEditDone: string; aiEditExamples: string[]; lookChanged: string;
  basics: string; look: string; name: string; age: string; gender: string; job: string; personality: string; bio: string; opening: string; openingHint: string; world: string; none: string;
  // Advanced
  sections: { identity: string; looks: string; character: string; past: string; voice: string; tendency: string; output: string; stories: string; listing: string; publishing: string };
  f: { nickname: string; nationality: string; outfit: string; likes: string; dislikes: string; habits: string; values: string; backstory: string; secret: string; secretHint: string; relationship: string; speechStyle: string; sampleLines: string; neverDo: string; tagline: string; tags: string; lookPrompt: string };
  addLine: string; remove: string;
  traits: Record<CreatorTrait, [string, string, string]>;
  traitNote: string;
  style: { speech: string; formal: string; casual: string; auto: string; length: string; short: string; medium: string; long: string; narration: string; story: string; chat: string; pov: string; third: string; first: string; emoji: string; on: string; off: string };
  story: { add: string; title: string; genre: string; setting: string; userRole: string; opening: string; ending: string; hint: string };
  // Professional
  pro: { lore: string; loreHint: string; keys: string; keysPh: string; content: string; addLore: string; vars: string; varsHint: string; varKey: string; varLabel: string; init: string; min: string; max: string; rule: string; rulePh: string; delta: string; addVar: string; addRule: string; hidden: string; events: string; eventsHint: string; when: string; whenVar: string; whenKeyword: string; then: string; thenPh: string; once: string; addEvent: string; history: string; historyEmpty: string; restore: string; export: string; exportDone: string; limits: string };
  // 시나리오 선택 (채팅)
  pickStory: string;
  errors: { minor: string; real_person: string; failed: string; network: string; limit: string; off: string };
};

const ko: StudioCopy = {
  back: '뒤로', title: '캐릭터 만들기', editTitle: '캐릭터 편집',
  startTitle: '어떤 캐릭터를 만들고 싶으세요?', startSub: '한 문장만 쓰면 AI가 성격·서사·첫 대사까지 만들어 드려요. 마음에 안 드는 부분만 고치면 돼요.',
  ideaLabel: '캐릭터 아이디어', ideaPh: '예: 차갑고 까칠하지만 나에게만 다정한 재벌 2세 남자친구',
  ideaExamples: ['겉으로는 차갑지만 나에게만 다정한 28살 CEO', '비 오는 날만 문을 여는 카페의 무뚝뚝한 사장', '마법 학교의 천재 교수, 나는 새로 온 조교'],
  aiMake: 'AI로 만들기', making: 'AI가 캐릭터를 만들고 있어요', makingSub: '성격, 과거, 말투, 서사, 첫 대사까지 쓰는 중이에요. 30초쯤 걸려요.',
  otherWays: '다른 방법으로 만들기', interview: 'AI 작가와 대화하며 만들기', interviewSub: '질문에 답하다 보면 캐릭터가 완성돼요',
  manual: '직접 만들기', manualSub: '항목을 하나씩 직접 채워요', importTitle: '캐릭터 가져오기', importSub: '캐릭터 카드(JSON)를 붙여 넣어요',
  female: '여자', male: '남자', any: '상관없음',
  interviewTitle: 'AI 작가와 만들기', interviewHello: '안녕하세요! 같이 캐릭터를 만들어 봐요. 어떤 이야기를 떠올리고 있어요? (예: 오피스 로맨스, 판타지 모험, 일상 힐링)',
  interviewPh: '만들고 싶은 캐릭터나 이야기를 적어 주세요', interviewPhNext: 'AI 작가에게 메시지 보내기', send: '보내기', makeNow: '이대로 캐릭터 만들기', restart: '처음부터',
  importPh: '캐릭터 카드 JSON을 붙여 넣으세요', importRun: '불러오기', importBad: '읽을 수 없는 형식이에요. JSON 캐릭터 카드인지 확인해 주세요.', importAge: '가져온 캐릭터의 나이를 확인해 주세요 (19세 이상).', importFile: '파일 선택',
  modes: { beginner: '간편 · Beginner', advanced: '상세 · Advanced', professional: '전문가 · Pro' },
  modeSub: { beginner: 'AI가 만들고 내가 골라요', advanced: '항목별로 직접 다듬어요', professional: '설정집·변수·이벤트까지 설계해요' },
  modePick: '편집 모드 선택', modePickSub: '만든 뒤 이 모드로 편집 화면이 열려요. 편집 화면 위쪽 모드 표시를 눌러 언제든 바꿀 수 있어요.',
  exampleLabel: '예시 · 누르면 입력칸에 채워져요',
  modeFor: { beginner: '처음 만들어 보는 분', advanced: '성격·과거·말투를 직접 다듬고 싶은 분', professional: '호감도·이벤트로 게임처럼 설계하고 싶은 분' }, modeForLabel: '추천', modeHasLabel: '이 모드에서 할 수 있는 것',
  modeHas: { beginner: '미리보기 카드 · AI에게 수정 요청 · 외모 · 기본 정보(이름·나이·성격·첫 대사)', advanced: '간편 항목 전부 + 외모·의상 · 성격·취향 · 과거·비밀 · 관계·말투 · 대화 성향 · 출력 스타일 · 여러 스토리 · 등록 정보', professional: '상세 항목 전부 + 키워드북·설정집 · 상태창 변수 · 조건부 이벤트 · 버전 기록·되돌리기 · 캐릭터 카드 내보내기' },
  save: '저장', saved: '저장했어요', saving: '저장 중…', test: '대화 테스트', del: '삭제', delQ: '이 캐릭터를 삭제할까요?', cancel: '취소',
  need: '이름, 나이(19세 이상), 성격은 꼭 필요해요.',
  syncedNote: '내 계정에 저장돼요. 모드를 바꿔도 내용은 그대로예요.', localNote: '지금은 이 기기에 저장되고, 연결되면 서버에 올라가요.',
  aiEdit: 'AI에게 수정 요청', aiEditSub: '위 내용을 먼저 적어 보고, 아쉬운 부분을 말로 부탁하세요. AI가 그 부분만 고쳐요.', aiEditPh: '예: 조금 더 다정하게, 배경을 뉴욕으로', aiEditRun: '수정하기', aiEditing: 'AI가 고치는 중…', aiEditDone: '반영했어요',
  aiEditExamples: ['조금 더 다정하게', '말투를 반말로', '배경을 뉴욕으로', '유머 감각 추가'],
  lookChanged: '외모 설명이 바뀌었어요. 대표 이미지를 다시 만들어 주세요.',
  basics: '기본 정보', look: '외모', name: '이름', age: '나이', gender: '성별', job: '직업', personality: '성격', bio: '소개 · 지금 상황',
  opening: '첫 대사', openingHint: '*서술* 다음 [이름] : "대사" 형식이면 웹소설처럼 보여요', world: '세계관', none: '없음 (현실)',
  sections: { identity: '기본 정보', looks: '외모 · 의상', character: '성격 · 취향', past: '과거 · 비밀', voice: '관계 · 말투', tendency: '대화 성향', output: '출력 스타일', stories: '서사 (여러 스토리)', listing: '등록 정보', publishing: '공개 · 권리' },
  f: { nickname: '별명', nationality: '국적', outfit: '평소 의상', likes: '좋아하는 것', dislikes: '싫어하는 것', habits: '습관 · 행동 패턴', values: '가치관 · 목표', backstory: '과거 · 성장 배경', secret: '비밀', secretHint: '신뢰가 쌓이기 전에는 털어놓지 않아요', relationship: '나와의 관계', speechStyle: '말투', sampleLines: '말투 예시 (최대 5개)', neverDo: '절대 하지 않는 것', tagline: '한 줄 소개', tags: '태그', lookPrompt: '외모 설명 (이미지·영상용)' },
  addLine: '추가', remove: '삭제',
  traits: {
    warmth: ['친밀도', '거리감', '친근함'], expressiveness: ['감정 표현', '절제', '풍부'], initiative: ['대화 주도권', '수동적', '적극적'],
    humor: ['유머', '진지함', '유쾌함'], detail: ['묘사 수준', '간결', '상세'], pace: ['스토리 전개', '느리게', '빠르게'], fantasy: ['현실성', '현실적', '판타지'],
  },
  traitNote: '가운데는 기본값이에요. 양 끝으로 갈수록 그 성향이 분명해져요.',
  style: { speech: '존댓말 · 반말', formal: '존댓말', casual: '반말', auto: '첫 대사 따라', length: '답변 길이', short: '짧게', medium: '보통', long: '길게', narration: '형식', story: '웹소설형', chat: '문자형', pov: '서술 시점', third: '3인칭', first: '1인칭', emoji: '이모티콘', on: '사용', off: '안 씀' },
  story: { add: '스토리 추가', title: '제목', genre: '장르', setting: '배경 · 상황', userRole: '나의 역할', opening: '첫 장면', ending: '향하는 결말', hint: '한 캐릭터로 여러 이야기를 만들 수 있어요. 대화를 시작할 때 고를 수 있어요.' },
  pro: {
    lore: '키워드북 · 설정집', loreHint: '대화에 키워드가 나올 때만 AI에게 전달돼요 (한 번에 최대 4개).', keys: '키워드', keysPh: '쉼표로 구분 (예: 태성그룹, 회사)', content: '내용', addLore: '항목 추가',
    vars: '상태창 변수', varsHint: '서버가 계산해요. 키워드가 나오면 값이 바뀌고, 대화 화면에 상태창으로 보여요.', varKey: '영문 키', varLabel: '이름', init: '시작값', min: '최소', max: '최대',
    rule: '변화 규칙', rulePh: '이 말이 나오면 (쉼표로 구분)', delta: '변화량', addVar: '변수 추가', addRule: '규칙 추가', hidden: '상태창에 숨기기',
    events: '조건부 이벤트', eventsHint: '조건이 맞으면 다음 답장에서 그 일이 일어나요.', when: '조건', whenVar: '변수 값', whenKeyword: '키워드', then: '일어나는 일', thenPh: '예: 데이트를 신청한다', once: '한 번만', addEvent: '이벤트 추가',
    history: '버전 기록', historyEmpty: '아직 저장 기록이 없어요', restore: '이 버전으로 되돌리기', export: '캐릭터 카드 내보내기 (JSON)', exportDone: '복사했어요', limits: '항목별 길이 제한이 있어요. 긴 설정은 키워드북에 나눠 넣으면 AI가 더 잘 지켜요.',
  },
  pickStory: '어떤 이야기로 시작할까요?',
  errors: {
    minor: '19세 미만으로 보이는 캐릭터는 만들 수 없어요.', real_person: '실존 인물을 닮은 캐릭터는 만들 수 없어요. 가상의 인물로 바꿔 주세요.',
    failed: 'AI가 이번에는 완성하지 못했어요. 다시 시도해 주세요.', network: '서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.', limit: '오늘은 AI 작가를 많이 사용했어요. 내일 다시 이용해 주세요.', off: '지금은 AI 작가를 쓸 수 없어요. 직접 만들기를 이용해 주세요.',
  },
};

const en: StudioCopy = {
  back: 'Back', title: 'Create a character', editTitle: 'Edit character',
  startTitle: 'What character do you want to make?', startSub: 'Write one sentence and the AI builds the personality, story and opening line. Then just fix what you don’t like.',
  ideaLabel: 'Character idea', ideaPh: 'e.g. A cold, prickly heir who is only sweet to me',
  ideaExamples: ['A 28-year-old CEO, icy outside, warm only with me', 'The gruff owner of a café that opens only on rainy days', 'A genius professor at a magic academy; I’m the new assistant'],
  aiMake: 'Create with AI', making: 'The AI is building your character', makingSub: 'Writing personality, past, voice, stories and the opening line. About 30 seconds.',
  otherWays: 'Other ways to create', interview: 'Create by chatting with an AI writer', interviewSub: 'Answer a few questions and the character takes shape',
  manual: 'Build it yourself', manualSub: 'Fill in each field yourself', importTitle: 'Import a character', importSub: 'Paste a character card (JSON)',
  female: 'Female', male: 'Male', any: 'Any',
  interviewTitle: 'Create with an AI writer', interviewHello: 'Hi! Let’s make a character together. What kind of story do you have in mind? (e.g. office romance, fantasy adventure, cozy slice of life)',
  interviewPh: 'Describe the character or story you have in mind', interviewPhNext: 'Message the AI writer', send: 'Send', makeNow: 'Create this character', restart: 'Start over',
  importPh: 'Paste the character card JSON', importRun: 'Import', importBad: 'This format can’t be read. Check that it is a JSON character card.', importAge: 'Check the imported character’s age (19 or older).', importFile: 'Choose file',
  modes: { beginner: 'Easy', advanced: 'Detailed', professional: 'Pro' },
  modeSub: { beginner: 'The AI makes it, you choose', advanced: 'Fine-tune every field', professional: 'Design lore, variables and events' },
  modePick: 'Choose an editing mode', modePickSub: 'The editor opens in this mode. You can switch anytime by tapping the mode label at the top of the editor.',
  exampleLabel: 'Examples · tap one to fill it in',
  modeFor: { beginner: 'First-time creators', advanced: 'Shaping personality, past and voice yourself', professional: 'Designing it like a game with stats and events' }, modeForLabel: 'Best for', modeHasLabel: 'What you can do here',
  modeHas: { beginner: 'Preview card · Ask the AI to edit · Looks · Basics (name, age, personality, first line)', advanced: 'Everything in Easy + looks & outfit · personality & tastes · past & secrets · relationship & voice · chat tendency · output style · multiple stories · listing', professional: 'Everything in Detailed + Lorebook · status variables · conditional events · version history & restore · export character card' },
  save: 'Save', saved: 'Saved', saving: 'Saving…', test: 'Test chat', del: 'Delete', delQ: 'Delete this character?', cancel: 'Cancel',
  need: 'Name, age (19+) and personality are required.',
  syncedNote: 'Saved to your account. Switching modes keeps everything.', localNote: 'Saved on this device for now; it uploads when you’re connected.',
  aiEdit: 'Ask the AI to change it', aiEditSub: 'Fill in the fields above first, then describe what you’d like changed. The AI edits just that.', aiEditPh: 'e.g. a bit warmer, move the story to New York', aiEditRun: 'Apply', aiEditing: 'The AI is editing…', aiEditDone: 'Applied',
  aiEditExamples: ['A bit warmer', 'More casual speech', 'Set it in New York', 'Add a sense of humor'],
  lookChanged: 'The appearance changed. Please make the profile image again.',
  basics: 'Basics', look: 'Look', name: 'Name', age: 'Age', gender: 'Gender', job: 'Occupation', personality: 'Personality', bio: 'About · current situation',
  opening: 'Opening line', openingHint: '*narration* then [Name] : "line" reads like a web novel', world: 'World', none: 'None (real world)',
  sections: { identity: 'Identity', looks: 'Looks · outfit', character: 'Personality · tastes', past: 'Past · secret', voice: 'Relationship · voice', tendency: 'Chat tendencies', output: 'Output style', stories: 'Stories', listing: 'Listing', publishing: 'Sharing · rights' },
  f: { nickname: 'Nickname', nationality: 'Nationality', outfit: 'Usual outfit', likes: 'Likes', dislikes: 'Dislikes', habits: 'Habits', values: 'Values · goals', backstory: 'Past · upbringing', secret: 'Secret', secretHint: 'Kept hidden until trust grows', relationship: 'Relationship with me', speechStyle: 'Way of speaking', sampleLines: 'Voice examples (up to 5)', neverDo: 'Never does', tagline: 'Tagline', tags: 'Tags', lookPrompt: 'Appearance (for images and video)' },
  addLine: 'Add', remove: 'Remove',
  traits: {
    warmth: ['Closeness', 'Distant', 'Friendly'], expressiveness: ['Emotion', 'Reserved', 'Expressive'], initiative: ['Initiative', 'Passive', 'Leading'],
    humor: ['Humor', 'Serious', 'Playful'], detail: ['Description', 'Brief', 'Rich'], pace: ['Story pace', 'Slow', 'Fast'], fantasy: ['Realism', 'Realistic', 'Fantasy'],
  },
  traitNote: 'The middle is the default. Toward either end the trait gets stronger.',
  style: { speech: 'Speech level', formal: 'Polite', casual: 'Casual', auto: 'Like the opening', length: 'Reply length', short: 'Short', medium: 'Medium', long: 'Long', narration: 'Format', story: 'Web novel', chat: 'Texting', pov: 'Narration', third: '3rd person', first: '1st person', emoji: 'Emoji', on: 'On', off: 'Off' },
  story: { add: 'Add story', title: 'Title', genre: 'Genre', setting: 'Setting · situation', userRole: 'My role', opening: 'First scene', ending: 'Where it heads', hint: 'One character, many stories. You pick one when a chat starts.' },
  pro: {
    lore: 'Keyword book · lore', loreHint: 'Sent to the AI only when a keyword comes up (up to 4 at a time).', keys: 'Keywords', keysPh: 'Comma separated (e.g. Taesung Group, company)', content: 'Content', addLore: 'Add entry',
    vars: 'Status variables', varsHint: 'Calculated by the server. Keywords change the values, shown as a status panel in chat.', varKey: 'Key (a–z)', varLabel: 'Label', init: 'Start', min: 'Min', max: 'Max',
    rule: 'Change rule', rulePh: 'When these words appear (comma separated)', delta: 'Change', addVar: 'Add variable', addRule: 'Add rule', hidden: 'Hide from panel',
    events: 'Conditional events', eventsHint: 'When the condition is met, it happens in the next reply.', when: 'When', whenVar: 'Variable', whenKeyword: 'Keyword', then: 'What happens', thenPh: 'e.g. asks you out on a date', once: 'Only once', addEvent: 'Add event',
    history: 'Version history', historyEmpty: 'No saved versions yet', restore: 'Restore this version', export: 'Export character card (JSON)', exportDone: 'Copied', limits: 'Each field has a length limit. Splitting long lore into keyword entries helps the AI follow it.',
  },
  pickStory: 'Which story do you want to start?',
  errors: {
    minor: 'Characters who seem under 19 can’t be created.', real_person: 'Characters based on real people can’t be created. Please make them fictional.',
    failed: 'The AI couldn’t finish this time. Please try again.', network: 'Couldn’t reach the server. Please try again shortly.', limit: 'You’ve used the AI writer a lot today. Please try again tomorrow.', off: 'The AI writer is off right now. Please create it yourself.',
  },
};

const ja: StudioCopy = {
  ...en,
  back: '戻る', title: 'キャラクターを作る', editTitle: 'キャラクター編集',
  startTitle: 'どんなキャラクターを作りたいですか？', startSub: '一文書くだけで、AIが性格・物語・最初のセリフまで作ります。気に入らない所だけ直せばOK。',
  ideaLabel: 'キャラクターのアイデア', ideaPh: '例：冷たくてツンツンしているけど、私にだけ優しい御曹司',
  ideaExamples: ['外では冷たいけど私にだけ甘い28歳のCEO', '雨の日だけ開くカフェの無愛想な店主', '魔法学園の天才教授、私は新しい助手'],
  aiMake: 'AIで作る', making: 'AIがキャラクターを作っています', makingSub: '性格・過去・口調・物語・最初のセリフを書いています。30秒ほどかかります。',
  otherWays: 'ほかの作り方', interview: 'AI作家と話しながら作る', interviewSub: '質問に答えるだけでキャラクターが完成', manual: '自分で作る', manualSub: '項目を一つずつ入力', importTitle: 'キャラクターを読み込む', importSub: 'キャラクターカード(JSON)を貼り付け',
  female: '女性', male: '男性', any: '指定なし',
  interviewTitle: 'AI作家と作る', interviewHello: 'こんにちは！一緒にキャラクターを作りましょう。どんな物語を考えていますか？（例：オフィスラブ、ファンタジー冒険、日常の癒し）',
  interviewPh: '作りたいキャラクターや物語を書いてください', interviewPhNext: 'AI作家にメッセージ', send: '送信', makeNow: 'このキャラクターを作る', restart: '最初から',
  importPh: 'キャラクターカードのJSONを貼り付けてください', importRun: '読み込む', importBad: '読み込めない形式です。JSONのキャラクターカードか確認してください。', importAge: '読み込んだキャラクターの年齢を確認してください（19歳以上）。', importFile: 'ファイルを選択',
  modes: { beginner: 'かんたん', advanced: '詳細', professional: 'プロ' },
  modeSub: { beginner: 'AIが作って、私が選ぶ', advanced: '項目ごとに調整', professional: '設定集・変数・イベントまで設計' },
  modePick: '編集モードを選ぶ', modePickSub: '作成後、このモードで編集画面が開きます。編集画面上部のモード表示をタップしていつでも切り替えられます。',
  exampleLabel: '例 · タップすると入力欄に入ります',
  modeFor: { beginner: '初めて作る人', advanced: '性格・過去・口調を自分で整えたい人', professional: '好感度やイベントでゲームのように設計したい人' }, modeForLabel: 'おすすめ', modeHasLabel: 'このモードでできること',
  modeHas: { beginner: 'プレビューカード・AIに修正依頼・外見・基本情報(名前・年齢・性格・最初のセリフ)', advanced: 'かんたんの全項目+外見・衣装・性格・好み・過去・秘密・関係・口調・会話傾向・出力スタイル・複数ストーリー・登録情報', professional: '詳細の全項目+キーワードブック・ステータス変数・条件イベント・バージョン履歴と復元・キャラクターカード書き出し' },
  save: '保存', saved: '保存しました', saving: '保存中…', test: '会話テスト', del: '削除', delQ: 'このキャラクターを削除しますか？', cancel: 'キャンセル',
  need: '名前、年齢（19歳以上）、性格は必須です。', syncedNote: 'アカウントに保存されます。モードを変えても内容はそのままです。', localNote: '今はこの端末に保存され、接続するとアップロードされます。',
  aiEdit: 'AIに修正を頼む', aiEditSub: 'まず上の項目を書いてから、物足りない部分を言葉で頼んでください。AIがその部分だけ直します。', aiEditPh: '例：もう少し優しく、舞台をニューヨークに', aiEditRun: '修正する', aiEditing: 'AIが修正中…', aiEditDone: '反映しました',
  aiEditExamples: ['もう少し優しく', 'タメ口にする', '舞台をニューヨークに', 'ユーモアを追加'], lookChanged: '見た目の説明が変わりました。プロフィール画像を作り直してください。',
  basics: '基本情報', look: '見た目', name: '名前', age: '年齢', gender: '性別', job: '職業', personality: '性格', bio: '紹介・今の状況', opening: '最初のセリフ', openingHint: '*描写* の後に [名前] : "セリフ" の形式だとWeb小説風になります', world: '世界観', none: 'なし（現実）',
  sections: { identity: '基本情報', looks: '見た目・服装', character: '性格・好み', past: '過去・秘密', voice: '関係・口調', tendency: '会話の傾向', output: '出力スタイル', stories: '物語（複数）', listing: '登録情報', publishing: '公開・権利' },
  f: { nickname: 'ニックネーム', nationality: '国籍', outfit: 'いつもの服装', likes: '好きなもの', dislikes: '嫌いなもの', habits: '癖・行動パターン', values: '価値観・目標', backstory: '過去・生い立ち', secret: '秘密', secretHint: '信頼が深まるまで打ち明けません', relationship: '私との関係', speechStyle: '口調', sampleLines: '口調の例（最大5つ）', neverDo: '絶対にしないこと', tagline: 'ひとこと紹介', tags: 'タグ', lookPrompt: '見た目の説明（画像・動画用）' },
  addLine: '追加', remove: '削除',
  traits: { warmth: ['親密さ', '距離あり', '親しみ'], expressiveness: ['感情表現', '控えめ', '豊か'], initiative: ['主導権', '受け身', '積極的'], humor: ['ユーモア', '真面目', '陽気'], detail: ['描写', '簡潔', '詳細'], pace: ['展開', 'ゆっくり', '速く'], fantasy: ['現実性', '現実的', 'ファンタジー'] },
  traitNote: '真ん中が基本です。端に行くほどその傾向がはっきりします。',
  style: { speech: '敬語・タメ口', formal: '敬語', casual: 'タメ口', auto: '最初のセリフに合わせる', length: '返信の長さ', short: '短め', medium: '普通', long: '長め', narration: '形式', story: 'Web小説', chat: 'チャット', pov: '描写の視点', third: '三人称', first: '一人称', emoji: '絵文字', on: '使う', off: '使わない' },
  story: { add: '物語を追加', title: 'タイトル', genre: 'ジャンル', setting: '舞台・状況', userRole: '私の役', opening: '最初の場面', ending: '向かう結末', hint: '一人のキャラクターで複数の物語を作れます。会話を始めるときに選べます。' },
  pro: { ...en.pro, lore: 'キーワードブック・設定集', loreHint: '会話にキーワードが出たときだけAIに渡します（一度に最大4つ）。', keys: 'キーワード', keysPh: 'カンマ区切り', content: '内容', addLore: '項目を追加', vars: 'ステータス変数', varsHint: 'サーバーが計算します。キーワードで値が変わり、会話画面にステータスとして表示されます。', varKey: '英字キー', varLabel: '名前', init: '初期値', min: '最小', max: '最大', rule: '変化ルール', rulePh: 'この言葉が出たら（カンマ区切り）', delta: '変化量', addVar: '変数を追加', addRule: 'ルールを追加', hidden: 'ステータスに表示しない', events: '条件付きイベント', eventsHint: '条件を満たすと次の返信でそれが起きます。', when: '条件', whenVar: '変数の値', whenKeyword: 'キーワード', then: '起きること', thenPh: '例：デートに誘う', once: '一度だけ', addEvent: 'イベントを追加', history: 'バージョン履歴', historyEmpty: 'まだ保存履歴がありません', restore: 'このバージョンに戻す', export: 'キャラクターカードを書き出す（JSON）', exportDone: 'コピーしました', limits: '項目ごとに文字数制限があります。長い設定はキーワードブックに分けるとAIが守りやすくなります。' },
  pickStory: 'どの物語で始めますか？',
  errors: { minor: '19歳未満に見えるキャラクターは作れません。', real_person: '実在の人物に似たキャラクターは作れません。架空の人物にしてください。', failed: 'AIが今回は完成できませんでした。もう一度お試しください。', network: 'サーバーに接続できませんでした。少し後でお試しください。', limit: '今日はAIライターをたくさん使いました。明日またお試しください。', off: '今はAIライターを使えません。手動で作成してください。' },
};

const zh: StudioCopy = {
  ...en,
  back: '返回', title: '创建角色', editTitle: '编辑角色',
  startTitle: '你想创建什么样的角色？', startSub: '只写一句话，AI 就会生成性格、故事和开场白。只需修改不满意的部分。',
  ideaLabel: '角色创意', ideaPh: '例：外表冷漠傲娇、只对我温柔的财阀继承人',
  ideaExamples: ['外冷内热、只对我温柔的 28 岁 CEO', '只在雨天营业的咖啡馆里沉默寡言的老板', '魔法学院的天才教授，我是新来的助教'],
  aiMake: '用 AI 创建', making: 'AI 正在创建角色', makingSub: '正在撰写性格、过去、说话方式、故事和开场白，大约需要 30 秒。',
  otherWays: '其他创建方式', interview: '和 AI 作家边聊边创建', interviewSub: '回答几个问题，角色就完成了', manual: '自己创建', manualSub: '逐项填写', importTitle: '导入角色', importSub: '粘贴角色卡（JSON）',
  female: '女', male: '男', any: '不限',
  interviewTitle: '和 AI 作家一起创建', interviewHello: '你好！一起来创建角色吧。你在想什么样的故事？（例：办公室恋爱、奇幻冒险、日常治愈）',
  interviewPh: '写下你想创建的角色或故事', interviewPhNext: '给 AI 作家发消息', send: '发送', makeNow: '就这样创建角色', restart: '重新开始',
  importPh: '粘贴角色卡 JSON', importRun: '导入', importBad: '无法读取该格式，请确认是 JSON 角色卡。', importAge: '请确认导入角色的年龄（19 岁以上）。', importFile: '选择文件',
  modes: { beginner: '简单', advanced: '详细', professional: '专业' },
  modeSub: { beginner: 'AI 创建，我来选择', advanced: '逐项精细调整', professional: '设计设定集、变量和事件' },
  modePick: '选择编辑模式', modePickSub: '创建后将以此模式打开编辑页面，可随时点击编辑页顶部的模式标签切换。',
  exampleLabel: '示例 · 点击即可填入输入框',
  modeFor: { beginner: '第一次创作的人', advanced: '想亲自打磨性格、过去和语气的人', professional: '想用好感度和事件像游戏一样设计的人' }, modeForLabel: '推荐', modeHasLabel: '此模式可以做的事',
  modeHas: { beginner: '预览卡片 · 让AI修改 · 外貌 · 基本信息(姓名、年龄、性格、第一句台词)', advanced: '简易模式全部内容 + 外貌服装 · 性格喜好 · 过去秘密 · 关系语气 · 对话倾向 · 输出风格 · 多个故事 · 登记信息', professional: '详细模式全部内容 + 关键词设定集 · 状态变量 · 条件事件 · 版本记录与恢复 · 导出角色卡' },
  save: '保存', saved: '已保存', saving: '保存中…', test: '测试对话', del: '删除', delQ: '要删除这个角色吗？', cancel: '取消',
  need: '名字、年龄（19 岁以上）和性格为必填项。', syncedNote: '保存在你的账号中。切换模式内容不变。', localNote: '目前保存在此设备上，连接后会上传。',
  aiEdit: '让 AI 修改', aiEditSub: '先填写上面的内容，再用一句话说出想改的地方。AI 只修改那一部分。', aiEditPh: '例：更温柔一点，把背景改到纽约', aiEditRun: '修改', aiEditing: 'AI 正在修改…', aiEditDone: '已应用',
  aiEditExamples: ['更温柔一点', '说话更随意', '背景改到纽约', '加点幽默感'], lookChanged: '外貌描述已改变，请重新生成头像。',
  basics: '基本信息', look: '外貌', name: '名字', age: '年龄', gender: '性别', job: '职业', personality: '性格', bio: '简介 · 当前处境', opening: '开场白', openingHint: '*叙述* 后接 [名字] : "台词" 会像网络小说一样显示', world: '世界观', none: '无（现实）',
  sections: { identity: '基本信息', looks: '外貌 · 服装', character: '性格 · 喜好', past: '过去 · 秘密', voice: '关系 · 说话方式', tendency: '对话倾向', output: '输出风格', stories: '故事（多个）', listing: '登记信息', publishing: '公开 · 权利' },
  f: { nickname: '昵称', nationality: '国籍', outfit: '日常穿着', likes: '喜欢的', dislikes: '讨厌的', habits: '习惯', values: '价值观 · 目标', backstory: '过去 · 成长背景', secret: '秘密', secretHint: '在建立信任前不会说出', relationship: '和我的关系', speechStyle: '说话方式', sampleLines: '台词示例（最多 5 条）', neverDo: '绝不会做的事', tagline: '一句话介绍', tags: '标签', lookPrompt: '外貌描述（用于图片和视频）' },
  addLine: '添加', remove: '删除',
  traits: { warmth: ['亲密度', '有距离', '亲近'], expressiveness: ['情感表达', '克制', '丰富'], initiative: ['主导权', '被动', '主动'], humor: ['幽默', '严肃', '风趣'], detail: ['描写程度', '简洁', '详细'], pace: ['剧情节奏', '慢', '快'], fantasy: ['现实感', '现实', '奇幻'] },
  traitNote: '中间是默认值。越靠两端，该倾向越明显。',
  style: { speech: '敬语 · 随意', formal: '礼貌', casual: '随意', auto: '跟随开场白', length: '回复长度', short: '短', medium: '中', long: '长', narration: '形式', story: '网络小说', chat: '聊天', pov: '叙述视角', third: '第三人称', first: '第一人称', emoji: '表情', on: '使用', off: '不用' },
  story: { add: '添加故事', title: '标题', genre: '类型', setting: '背景 · 情境', userRole: '我的角色', opening: '第一幕', ending: '走向的结局', hint: '一个角色可以有多个故事，开始对话时可选择。' },
  pro: { ...en.pro, lore: '关键词书 · 设定集', loreHint: '只有对话中出现关键词时才发给 AI（一次最多 4 条）。', keys: '关键词', keysPh: '用逗号分隔', content: '内容', addLore: '添加条目', vars: '状态变量', varsHint: '由服务器计算。出现关键词时数值变化，并在对话中显示状态栏。', varKey: '英文键', varLabel: '名称', init: '初始值', min: '最小', max: '最大', rule: '变化规则', rulePh: '出现这些词时（逗号分隔）', delta: '变化量', addVar: '添加变量', addRule: '添加规则', hidden: '不在状态栏显示', events: '条件事件', eventsHint: '满足条件时，下一条回复中会发生。', when: '条件', whenVar: '变量值', whenKeyword: '关键词', then: '发生的事', thenPh: '例：约你去约会', once: '仅一次', addEvent: '添加事件', history: '版本记录', historyEmpty: '还没有保存记录', restore: '恢复到此版本', export: '导出角色卡（JSON）', exportDone: '已复制', limits: '每项都有长度限制。把较长的设定拆成关键词条目，AI 会更好地遵守。' },
  pickStory: '从哪个故事开始？',
  errors: { minor: '不能创建看起来未满 19 岁的角色。', real_person: '不能创建像真实人物的角色，请改为虚构人物。', failed: 'AI 这次没能完成，请重试。', network: '无法连接服务器，请稍后再试。', limit: '今天 AI 写手用得太多了，请明天再试。', off: 'AI 写手暂时不可用，请手动创建。' },
};

const ar: StudioCopy = {
  ...en,
  back: 'رجوع', title: 'أنشئ شخصية', editTitle: 'تعديل الشخصية',
  startTitle: 'أي شخصية تريد أن تصنع؟', startSub: 'اكتب جملة واحدة وسيكتب الذكاء الاصطناعي الشخصية والقصة وأول جملة. ثم عدّل ما لا يعجبك فقط.',
  ideaLabel: 'فكرة الشخصية', ideaPh: 'مثال: وريث بارد ومتعجرف لكنه لطيف معي وحدي',
  ideaExamples: ['مديرة تنفيذية عمرها 28، باردة مع الجميع ودافئة معي', 'صاحب مقهى صامت لا يفتح إلا في الأيام الممطرة', 'أستاذ عبقري في أكاديمية سحر، وأنا المساعد الجديد'],
  aiMake: 'أنشئ بالذكاء الاصطناعي', making: 'الذكاء الاصطناعي يصنع شخصيتك', makingSub: 'يكتب الشخصية والماضي وطريقة الكلام والقصص وأول جملة. نحو 30 ثانية.',
  otherWays: 'طرق أخرى', interview: 'أنشئ بالحديث مع كاتب ذكي', interviewSub: 'أجب عن بعض الأسئلة وتكتمل الشخصية', manual: 'أنشئها بنفسك', manualSub: 'املأ كل حقل بنفسك', importTitle: 'استيراد شخصية', importSub: 'الصق بطاقة شخصية (JSON)',
  female: 'أنثى', male: 'ذكر', any: 'أي',
  interviewTitle: 'أنشئ مع كاتب ذكي', interviewHello: 'مرحبًا! لنصنع شخصية معًا. أي قصة تفكر فيها؟ (مثال: رومانسية في المكتب، مغامرة خيالية، حياة يومية هادئة)',
  interviewPh: 'صف الشخصية أو القصة التي تتخيلها', interviewPhNext: 'أرسل رسالة إلى الكاتب الذكي', send: 'إرسال', makeNow: 'أنشئ هذه الشخصية', restart: 'من البداية',
  importPh: 'الصق JSON بطاقة الشخصية', importRun: 'استيراد', importBad: 'لا يمكن قراءة هذا التنسيق. تأكد أنه بطاقة شخصية JSON.', importAge: 'تحقق من عمر الشخصية المستوردة (19 أو أكثر).', importFile: 'اختر ملفًا',
  modes: { beginner: 'سهل', advanced: 'مفصل', professional: 'محترف' },
  modeSub: { beginner: 'الذكاء الاصطناعي يصنع وأنت تختار', advanced: 'اضبط كل حقل', professional: 'صمّم المعارف والمتغيرات والأحداث' },
  modePick: 'اختر وضع التحرير', modePickSub: 'سيفتح المحرر بهذا الوضع، ويمكنك التبديل في أي وقت بالضغط على اسم الوضع أعلى المحرر.',
  exampleLabel: 'أمثلة · اضغط لملء الحقل',
  modeFor: { beginner: 'من يصنع لأول مرة', advanced: 'من يريد ضبط الشخصية والماضي وأسلوب الكلام بنفسه', professional: 'من يريد تصميمها كلعبة بالمتغيرات والأحداث' }, modeForLabel: 'مناسب لـ', modeHasLabel: 'ما يمكنك فعله هنا',
  modeHas: { beginner: 'بطاقة معاينة · اطلب من الذكاء الاصطناعي التعديل · المظهر · المعلومات الأساسية', advanced: 'كل ما في الوضع السهل + المظهر والملابس · الشخصية · الماضي والأسرار · العلاقة وأسلوب الكلام · نمط المحادثة · أسلوب الإخراج · قصص متعددة · معلومات النشر', professional: 'كل ما في الوضع المفصل + كتاب المعارف · متغيرات الحالة · الأحداث المشروطة · سجل الإصدارات والاستعادة · تصدير بطاقة الشخصية' },
  save: 'حفظ', saved: 'تم الحفظ', saving: 'جارٍ الحفظ…', test: 'تجربة المحادثة', del: 'حذف', delQ: 'حذف هذه الشخصية؟', cancel: 'إلغاء',
  need: 'الاسم والعمر (19+) والشخصية مطلوبة.', syncedNote: 'محفوظة في حسابك. تغيير الوضع لا يغيّر المحتوى.', localNote: 'محفوظة على هذا الجهاز الآن، وتُرفع عند الاتصال.',
  aiEdit: 'اطلب من الذكاء الاصطناعي التعديل', aiEditSub: 'املأ الحقول أعلاه أولًا، ثم صف ما تريد تغييره. سيعدّل الذكاء الاصطناعي ذلك الجزء فقط.', aiEditPh: 'مثال: أكثر دفئًا، انقل القصة إلى نيويورك', aiEditRun: 'تطبيق', aiEditing: 'جارٍ التعديل…', aiEditDone: 'تم التطبيق',
  aiEditExamples: ['أكثر دفئًا', 'كلام أقل رسمية', 'اجعل المكان نيويورك', 'أضف حس الفكاهة'], lookChanged: 'تغيّر وصف المظهر. أعد إنشاء صورة الملف.',
  basics: 'الأساسيات', look: 'المظهر', name: 'الاسم', age: 'العمر', gender: 'الجنس', job: 'المهنة', personality: 'الشخصية', bio: 'نبذة · الوضع الحالي', opening: 'أول جملة', openingHint: '*سرد* ثم [الاسم] : "كلام" يظهر كرواية', world: 'العالم', none: 'بلا (الواقع)',
  sections: { identity: 'الهوية', looks: 'المظهر · الملابس', character: 'الشخصية · الأذواق', past: 'الماضي · السر', voice: 'العلاقة · الصوت', tendency: 'ميول المحادثة', output: 'أسلوب الرد', stories: 'القصص', listing: 'معلومات العرض', publishing: 'المشاركة · الحقوق' },
  f: { nickname: 'اللقب', nationality: 'الجنسية', outfit: 'الملابس المعتادة', likes: 'يحب', dislikes: 'يكره', habits: 'العادات', values: 'القيم · الأهداف', backstory: 'الماضي · النشأة', secret: 'السر', secretHint: 'يبقى مخفيًا حتى تنمو الثقة', relationship: 'العلاقة معي', speechStyle: 'طريقة الكلام', sampleLines: 'أمثلة على الكلام (حتى 5)', neverDo: 'لا يفعل أبدًا', tagline: 'سطر تعريفي', tags: 'وسوم', lookPrompt: 'وصف المظهر (للصور والفيديو)' },
  addLine: 'إضافة', remove: 'حذف',
  traits: { warmth: ['القرب', 'بعيد', 'ودود'], expressiveness: ['التعبير', 'متحفظ', 'معبّر'], initiative: ['المبادرة', 'سلبي', 'مبادر'], humor: ['الفكاهة', 'جاد', 'مرح'], detail: ['الوصف', 'موجز', 'غني'], pace: ['إيقاع القصة', 'بطيء', 'سريع'], fantasy: ['الواقعية', 'واقعي', 'خيالي'] },
  traitNote: 'المنتصف هو الافتراضي. كلما اتجهت للطرف صار الميل أوضح.',
  style: { speech: 'مستوى الكلام', formal: 'رسمي', casual: 'عفوي', auto: 'مثل أول جملة', length: 'طول الرد', short: 'قصير', medium: 'متوسط', long: 'طويل', narration: 'الشكل', story: 'رواية', chat: 'دردشة', pov: 'السرد', third: 'غائب', first: 'متكلم', emoji: 'رموز تعبيرية', on: 'نعم', off: 'لا' },
  story: { add: 'إضافة قصة', title: 'العنوان', genre: 'النوع', setting: 'المكان · الوضع', userRole: 'دوري', opening: 'المشهد الأول', ending: 'إلى أين تتجه', hint: 'شخصية واحدة وقصص كثيرة. تختار واحدة عند بدء المحادثة.' },
  pro: { ...en.pro, lore: 'كتاب الكلمات · المعارف', loreHint: 'يُرسل للذكاء الاصطناعي فقط عند ذكر الكلمة (حتى 4 في كل مرة).', keys: 'الكلمات', content: 'المحتوى', addLore: 'إضافة عنصر', vars: 'متغيرات الحالة', history: 'سجل النسخ', historyEmpty: 'لا توجد نسخ محفوظة بعد', restore: 'استعادة هذه النسخة', events: 'أحداث مشروطة', addEvent: 'إضافة حدث', addVar: 'إضافة متغير' },
  pickStory: 'بأي قصة تبدأ؟',
  errors: { minor: 'لا يمكن إنشاء شخصيات تبدو دون 19 عامًا.', real_person: 'لا يمكن إنشاء شخصيات تشبه أشخاصًا حقيقيين. اجعلها خيالية.', failed: 'لم يكمل الذكاء الاصطناعي هذه المرة. حاول مرة أخرى.', network: 'تعذّر الوصول إلى الخادم. حاول بعد قليل.', limit: 'استخدمت كاتب الذكاء الاصطناعي كثيرًا اليوم. حاول غدًا.', off: 'كاتب الذكاء الاصطناعي متوقف الآن. أنشئها بنفسك.' },
};

export const STUDIO_COPY: Record<AppLocale, StudioCopy> = { ko, en, ja, zh, ar };
