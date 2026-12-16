import type { AppLocale } from '@/contexts/LocaleContext';

/** Creator Studio 확장 문구: 미리보기 대화 · 등장인물 · 에피소드 · 이야기 표지 · 순서. 5개 언어. */
export type StudioCopyX = {
  preview: { open: string; title: string; sub: string; ph: string; send: string; reset: string; openChat: string; full: string; ended: string; close: string; story: string; need: string };
  cast: { title: string; sub: string; add: string; name: string; role: string; rolePh: string; personality: string; speech: string; up: string; down: string; remove: string };
  ep: { mode: string; modeHint: string; end: string; none: string; turns: string; variable: string; keyword: string; count: string; noVars: string; episode: (n: number) => string; next: string; locked: string; done: string; endedNote: string; branches: string; branchHint: string; always: string; addBranch: string; to: string; ending: string; flow: string; linear: string };
  choices: { label: string; hint: string };
  cover: { title: string; ph: string };
  order: { up: string; down: string };
  welcome: { name: string; title: string; sub: string; steps: [string, string, string]; examplesTitle: string; examplesHint: string; examples: { emoji: string; title: string; text: string }[]; photoTip: string };
  photo: { add: string; checking: string; keep: string; kept: string; keeping: string; rule: string; tooBig: string; note: string; minor: string; realPerson: string; failed: string };
  model: { title: string; hint: string; creativity: string; low: string; normal: string; high: string; debug: string; debugHint: string; lore: string; events: string; vars: string; turns: string; ended: string; none: string };
  flow: {
    next: string; back: string; step: (n: number) => string; ratio: Record<'beginner' | 'advanced' | 'professional', string>; aiShare: string; meShare: string;
    advTitle: string; advSub: string; mine: string; aiFills: string; aiList: string;
    name: string; namePh: string; age: string; occupation: string; occupationPh: string; personality: string; personalityPh: string;
    relationship: string; relationshipPh: string; speech: string; speechPh: string; backstory: string; backstoryPh: string; need: string; make: string;
    proTitle: string; proSub: string; blueprint: string[]; proAiLabel: string; proAiHint: string; proAiPh: string; proAiStart: string; proBlank: string; proAiNote: string;
    skeleton: { story: string; affection: string };
    interview: { label: string; sub: string; for: string; has: string; start: string };
    modeChange: string;
  };
};

const ko: StudioCopyX = {
  preview: { open: '미리보기', title: '미리보기 대화', sub: '저장하지 않은 지금 설정으로 대화해 봐요. 기록은 남지 않고, AI 작가 하루 사용량에 포함돼요.', ph: '말을 걸어 보세요', send: '보내기', reset: '처음부터', openChat: '저장하고 실제 대화로 열기', full: '미리보기는 여기까지예요. 처음부터 다시 해 보세요.', ended: '이번 화가 끝났어요', close: '닫기', story: '이야기', need: '이름·나이·성격을 먼저 채워 주세요.' },
  cast: { title: '등장인물', sub: '주인공 말고도 장면에 함께 나오는 인물이에요 (최대 3명, 19세 이상). 위에 있을수록 자주 나와요.', add: '등장인물 추가', name: '이름', role: '관계 · 역할', rolePh: '예: 주인공의 소꿉친구, 나를 경계함', personality: '성격', speech: '말투 (선택)', up: '위로', down: '아래로', remove: '삭제' },
  ep: { mode: '에피소드 방식', modeHint: '켜면 스토리를 1화부터 순서대로 열어요. 앞 화가 끝나야 다음 화를 할 수 있어요.', end: '이번 화가 끝나는 조건', none: '없음', turns: '대화 수', variable: '변수 값', keyword: '키워드', count: '내 메시지 수', noVars: '전문가 모드에서 상태창 변수를 먼저 만들어 주세요.', episode: (n) => `${n}화`, next: '다음 화 시작', locked: '앞 화를 끝내면 열려요', done: '완료', endedNote: '이번 화가 끝났어요. 다음 화로 넘어갈까요?' , branches: '다음 화 갈래', branchHint: '위에서부터 조건이 맞는 첫 갈래로 가요. 갈래가 없으면 목록의 다음 화, 맞는 갈래가 없으면 엔딩이에요.', always: '그 외', addBranch: '갈래 추가', to: '다음 화', ending: '엔딩', flow: '이야기 흐름', linear: '다음 화' },
  choices: { label: '게임형 선택지', hint: '답장 끝에 내가 고를 수 있는 선택지 2~3개가 버튼으로 나와요.' },
  cover: { title: '표지 이미지', ph: '표지 장면을 설명해 주세요\n예: 비 오는 밤, 불 켜진 작은 카페 창가' },
  order: { up: '위로', down: '아래로' },
  welcome: { name: 'AI 작가', title: '질문 몇 개면 캐릭터가 완성돼요', sub: '떠오르는 걸 편하게 말해 주세요. 짧아도, 길어도 괜찮아요. 제가 하나씩 물어보면서 같이 다듬을게요.', steps: ['어떤 이야기?', '어떤 인물?', '캐릭터 완성'],
    examplesTitle: '이렇게 시작해 보세요', examplesHint: '누르면 입력칸에 채워져요. 고쳐서 보내도 돼요',
    examples: [
      { emoji: '💼', title: '오피스 로맨스', text: '차갑고 완벽주의인 30살 팀장인데, 야근하는 날만 나한테 커피를 챙겨 줘요. 나는 새로 온 신입이에요.' },
      { emoji: '🗡️', title: '판타지 모험', text: '몰락한 왕국의 기사단장. 말수는 적지만 나를 끝까지 지키겠다고 맹세했어요. 나는 마법을 잃은 왕녀예요.' },
      { emoji: '☕', title: '일상 힐링', text: '비 오는 날만 문을 여는 작은 카페 사장. 무뚝뚝하지만 단골인 나에게만 새 메뉴를 먼저 맛보여 줘요.' },
      { emoji: '🌙', title: '미스터리', text: '밤에만 여는 골동품 가게 주인. 손님의 기억을 사고판다는 소문이 있어요. 나는 잃어버린 기억을 찾으러 왔어요.' },
      { emoji: '🚀', title: 'SF', text: '우주 정거장의 냉정한 AI 연구원. 감정이 없는 척하지만 나랑 이야기할 때만 계산이 자꾸 틀려요.' },
      { emoji: '🎤', title: '연예계', text: '은퇴를 고민하는 27살 밴드 보컬. 무대 위에선 자신만만한데 무대 밖에선 서툴고 조용해요. 나는 새 매니저예요.' },
    ], photoTip: '그림이나 풍경 사진을 올려도 돼요. 그 분위기로 만들어 드릴게요.' },
  photo: { add: '사진 넣기', keep: '이 그림을 캐릭터 대표 이미지로 쓰기', kept: '대표 이미지로 쓸게요', keeping: '저장하는 중…', checking: '사진을 확인하는 중…', rule: '그림·일러스트·풍경 사진만 쓸 수 있어요. 실제 사람 사진(실사풍 포함)과 미성년자로 보이는 사진은 안 돼요. 사진은 저장되지 않아요 (대표 이미지로 고른 그림만 저장돼요).', tooBig: '사진이 너무 커요. 다른 사진을 골라 주세요.', note: '참고 사진', minor: '미성년자로 보이는 사진은 쓸 수 없어요.', realPerson: '실제 사람이 찍힌 사진(실사풍 포함)은 쓸 수 없어요. 그림이나 풍경 사진을 올려 주세요.', failed: '사진을 확인하지 못했어요. 다른 사진으로 다시 해 주세요.' },
  model: { title: '모델 설정', hint: '답장의 다양함을 정해요. 낮으면 설정을 더 꼼꼼히 지키고, 높으면 더 자유롭고 예측하기 어려워요.', creativity: '창의성', low: '낮음 · 안정적', normal: '보통', high: '높음 · 자유롭게', debug: '디버그 보기', debugHint: '이번 답장에 쓰인 설정을 보여 줘요 (미리보기에서만).', lore: '쓰인 설정집', events: '일어난 이벤트', vars: '상태 값', turns: '대화 수', ended: '이번 화 끝남', none: '없음' },
  flow: {
    next: '다음', back: '모드 다시 고르기', step: (n) => `${n}단계`, ratio: { beginner: 'AI 90% · 나 10%', advanced: 'AI 50% · 나 50%', professional: 'AI 20% · 나 80%' }, aiShare: 'AI', meShare: '나',
    advTitle: '핵심은 내가 쓰고, 나머지는 AI가 채워요', advSub: '아래 칸에 쓴 내용은 AI가 바꾸지 않아요. 비워 둔 칸과 나머지 설정은 AI가 어울리게 채워요.', mine: '내가 쓰는 부분', aiFills: 'AI가 채우는 부분', aiList: '소개 · 첫 대사 · 예시 대사 · 취향 · 스토리 · 외모 설명 · 태그',
    name: '이름', namePh: '예: 윤서하', age: '나이 (19세 이상)', occupation: '직업', occupationPh: '예: 바텐더', personality: '성격', personalityPh: '예: 말수는 적지만 행동으로 챙겨 준다',
    relationship: '나와의 관계', relationshipPh: '예: 단골 손님인 나를 신경 쓰는 사이', speech: '말투', speechPh: '예: 낮고 느린 존댓말', backstory: '과거 · 사연 (선택)', backstoryPh: '예: 3년 전 가게를 물려받았다', need: '이름과 성격은 꼭 써 주세요.', make: 'AI와 함께 완성하기',
    proTitle: '빈 설계도로 시작해요', proSub: '모든 설계 칸이 처음부터 열린 편집 화면으로 가요. 직접 채우고, 막히는 칸만 AI에게 부탁하세요.', blueprint: ['기본 정보 · 성격 · 말투', '설정집 (키워드북)', '상태창 변수 (예: 호감도)', '조건부 이벤트', '스토리 · 에피소드 · 갈래', '등장인물', '모델 설정 · 출력 스타일'],
    proAiLabel: 'AI 기본안 (선택)', proAiHint: '한 줄을 쓰면 AI는 이름·나이·직업·성격 같은 기본만 제안해요. 설정집·변수·이벤트·스토리는 비워 둬요.', proAiPh: '예: 비밀을 숨긴 왕실 근위대장', proAiStart: 'AI 기본안으로 시작', proBlank: '빈 설계도로 시작', proAiNote: 'AI 기본안은 기본 정보만 채워요',
    skeleton: { story: '1화', affection: '호감도' },
    modeChange: '모드 바꾸기',
    interview: { start: '대화 시작', label: 'AI와 대화하며 만들기', sub: 'AI 작가의 질문에 답하면 캐릭터가 완성돼요', for: '무엇을 만들지 아직 막연한 분', has: '질문 하나씩 차근차근 · 답한 내용으로 캐릭터 시트 완성 · 다 만든 뒤 간편 편집 화면에서 다듬기' },
  },
};

const en: StudioCopyX = {
  preview: { open: 'Preview', title: 'Preview chat', sub: 'Chat with your current, unsaved settings. Nothing is kept, and it counts toward the daily AI writer limit.', ph: 'Say something', send: 'Send', reset: 'Restart', openChat: 'Save and open the real chat', full: 'That is the end of the preview. Restart to try again.', ended: 'This episode has ended', close: 'Close', story: 'Story', need: 'Fill in the name, age and personality first.' },
  cast: { title: 'Supporting cast', sub: 'Other people who appear in scenes (up to 3, age 19+). Higher in the list means they appear more.', add: 'Add a cast member', name: 'Name', role: 'Relationship · role', rolePh: 'e.g. childhood friend of the lead, wary of me', personality: 'Personality', speech: 'Speech style (optional)', up: 'Move up', down: 'Move down', remove: 'Remove' },
  ep: { mode: 'Episodes', modeHint: 'Stories unlock in order from episode 1. Finish one to open the next.', end: 'This episode ends when', none: 'None', turns: 'Message count', variable: 'Variable value', keyword: 'Keyword', count: 'My messages', noVars: 'Create a status variable in Pro mode first.', episode: (n) => `Ep. ${n}`, next: 'Start next episode', locked: 'Finish the previous episode to unlock', done: 'Done', endedNote: 'This episode has ended. Move on to the next one?' , branches: 'Next episode branches', branchHint: 'The first branch whose condition holds wins. No branches means the next story in the list; branches with none matching means an ending.', always: 'Otherwise', addBranch: 'Add branch', to: 'Next', ending: 'Ending', flow: 'Story flow', linear: 'Next' },
  choices: { label: 'Game-style choices', hint: 'Each reply ends with 2–3 options shown as buttons.' },
  cover: { title: 'Cover image', ph: 'Describe the cover scene\ne.g. a rainy night, the lit window of a small café' },
  order: { up: 'Move up', down: 'Move down' },
  welcome: { name: 'AI writer', title: 'A few questions and your character is ready', sub: 'Tell me whatever comes to mind, short or long. I’ll ask one thing at a time and we’ll shape it together.', steps: ['What story?', 'Who are they?', 'Character ready'],
    examplesTitle: 'Try starting like this', examplesHint: 'Tap to fill the box. Edit it before sending if you like',
    examples: [
      { emoji: '💼', title: 'Office romance', text: 'A cold, perfectionist team lead, 30, who only brings me coffee on nights we work late. I’m the new hire.' },
      { emoji: '🗡️', title: 'Fantasy adventure', text: 'The knight commander of a fallen kingdom. He barely talks, but swore to protect me to the end. I’m a princess who lost her magic.' },
      { emoji: '☕', title: 'Slice of life', text: 'The owner of a tiny café that only opens on rainy days. Blunt, but lets me, a regular, taste new drinks first.' },
      { emoji: '🌙', title: 'Mystery', text: 'An antique shop owner who only opens at night. Rumour says they trade in customers’ memories. I came to find one I lost.' },
      { emoji: '🚀', title: 'Sci-fi', text: 'A cool-headed AI researcher on a space station who claims to have no feelings, yet keeps miscalculating when we talk.' },
      { emoji: '🎤', title: 'Showbiz', text: 'A 27-year-old band vocalist thinking about quitting. Fearless on stage, awkward and quiet off it. I’m the new manager.' },
    ], photoTip: 'You can also upload a drawing or a scenery photo, and I’ll build on its mood.' },
  photo: { add: 'Add a picture', keep: 'Use this as the character’s main image', kept: 'Will be the main image', keeping: 'Saving…', checking: 'Checking the picture…', rule: 'Only drawings, illustrations and scenery photos. No photos of real people (including photorealistic images) and nothing that looks like a minor. Pictures are not stored, unless you pick one as the main image.', tooBig: 'That picture is too large. Pick another one.', note: 'Reference picture', minor: 'Pictures that look like minors can’t be used.', realPerson: 'Pictures of real people (including photorealistic ones) can’t be used. Try a drawing or a scenery photo.', failed: 'The picture couldn’t be checked. Try another one.' },
  model: { title: 'Model settings', hint: 'How varied replies are. Low follows your settings more closely; high is freer and less predictable.', creativity: 'Creativity', low: 'Low · steady', normal: 'Normal', high: 'High · free', debug: 'Show debug', debugHint: 'Shows which settings the last reply used (preview only).', lore: 'Lore used', events: 'Events fired', vars: 'Values', turns: 'Turns', ended: 'Episode ended', none: 'None' },
  flow: {
    next: 'Next', back: 'Choose the mode again', step: (n) => `Step ${n}`, ratio: { beginner: 'AI 90% · You 10%', advanced: 'AI 50% · You 50%', professional: 'AI 20% · You 80%' }, aiShare: 'AI', meShare: 'You',
    advTitle: 'You write the core, the AI fills in the rest', advSub: 'The AI will not change what you write below. It fills empty fields and everything else to fit.', mine: 'You write', aiFills: 'The AI fills in', aiList: 'Bio · first line · sample lines · tastes · stories · looks · tags',
    name: 'Name', namePh: 'e.g. Seoha Yoon', age: 'Age (19+)', occupation: 'Occupation', occupationPh: 'e.g. bartender', personality: 'Personality', personalityPh: 'e.g. quiet, but shows care through actions',
    relationship: 'Relationship with you', relationshipPh: 'e.g. keeps an eye on me, a regular', speech: 'Speech style', speechPh: 'e.g. low, slow and polite', backstory: 'Past · story (optional)', backstoryPh: 'e.g. inherited the bar three years ago', need: 'Please write a name and a personality.', make: 'Finish it with the AI',
    proTitle: 'Start from a blank blueprint', proSub: 'You go straight to the editor with every design section open. Fill it in yourself and ask the AI only where you get stuck.', blueprint: ['Basics · personality · voice', 'Lorebook', 'Status variables (e.g. affection)', 'Conditional events', 'Stories · episodes · branches', 'Supporting cast', 'Model settings · output style'],
    proAiLabel: 'AI basics (optional)', proAiHint: 'Write one line and the AI only suggests the basics: name, age, occupation, personality. Lore, variables, events and stories stay empty.', proAiPh: 'e.g. a royal guard captain hiding a secret', proAiStart: 'Start from AI basics', proBlank: 'Start from a blank blueprint', proAiNote: 'AI basics fill in only the basic info',
    skeleton: { story: 'Episode 1', affection: 'Affection' },
    modeChange: 'Change mode',
    interview: { start: 'Start chatting', label: 'Create by chatting with the AI', sub: 'Answer the AI writer’s questions and your character comes together', for: 'Anyone not sure yet what to make', has: 'One question at a time · Your answers become the character sheet · Polish it afterwards in the Easy editor' },
  },
};

const ja: StudioCopyX = {
  preview: { open: 'プレビュー', title: 'プレビュー会話', sub: '保存前の今の設定で話してみましょう。記録は残らず、AI作家の1日の利用回数に含まれます。', ph: '話しかけてみてください', send: '送信', reset: '最初から', openChat: '保存して本番の会話を開く', full: 'プレビューはここまでです。最初からやり直してください。', ended: 'この話は終わりました', close: '閉じる', story: 'ストーリー', need: '名前・年齢・性格を先に入力してください。' },
  cast: { title: '登場人物', sub: '主人公以外に場面に出てくる人物です（最大3人、19歳以上）。上にいるほどよく登場します。', add: '登場人物を追加', name: '名前', role: '関係・役割', rolePh: '例：主人公の幼なじみ、私を警戒している', personality: '性格', speech: '口調（任意）', up: '上へ', down: '下へ', remove: '削除' },
  ep: { mode: 'エピソード形式', modeHint: 'オンにすると1話から順番に開きます。前の話が終わると次の話ができます。', end: 'この話が終わる条件', none: 'なし', turns: '会話数', variable: '変数の値', keyword: 'キーワード', count: '自分のメッセージ数', noVars: 'プロモードで先にステータス変数を作ってください。', episode: (n) => `第${n}話`, next: '次の話を始める', locked: '前の話を終えると開きます', done: '完了', endedNote: 'この話は終わりました。次の話に進みますか？' , branches: '次の話の分岐', branchHint: '上から条件に合う最初の分岐へ進みます。分岐がなければ次の話、合う分岐がなければエンディングです。', always: 'それ以外', addBranch: '分岐を追加', to: '次の話', ending: 'エンディング', flow: 'ストーリーの流れ', linear: '次の話' },
  choices: { label: 'ゲーム風の選択肢', hint: '返信の最後に選べる選択肢が2〜3個ボタンで表示されます。' },
  cover: { title: '表紙画像', ph: '表紙の場面を説明してください\n例：雨の夜、明かりのついた小さなカフェの窓辺' },
  order: { up: '上へ', down: '下へ' },
  welcome: { name: 'AI作家', title: 'いくつか質問に答えればキャラクターが完成', sub: '思いついたことを気軽に話してください。短くても長くても大丈夫。一つずつ質問しながら一緒に仕上げます。', steps: ['どんな物語?', 'どんな人物?', '完成'],
    examplesTitle: 'こんなふうに始めてみて', examplesHint: 'タップすると入力欄に入ります。直してから送ってもOK',
    examples: [
      { emoji: '💼', title: 'オフィスラブ', text: '冷たくて完璧主義な30歳のチーム長。残業の日だけ私にコーヒーを用意してくれる。私は新入社員。' },
      { emoji: '🗡️', title: 'ファンタジー冒険', text: '滅びた王国の騎士団長。口数は少ないけれど、最後まで私を守ると誓った。私は魔法を失った王女。' },
      { emoji: '☕', title: '日常ほっこり', text: '雨の日だけ開く小さなカフェの店主。無愛想だけど、常連の私にだけ新メニューを先に味見させてくれる。' },
      { emoji: '🌙', title: 'ミステリー', text: '夜だけ開く骨董店の主人。客の記憶を売り買いするという噂がある。私はなくした記憶を探しに来た。' },
      { emoji: '🚀', title: 'SF', text: '宇宙ステーションの冷静なAI研究員。感情がないふりをしているのに、私と話す時だけ計算を間違える。' },
      { emoji: '🎤', title: '芸能界', text: '引退を考えている27歳のバンドボーカル。ステージでは自信満々なのに、普段は不器用で静か。私は新しいマネージャー。' },
    ], photoTip: '絵や風景写真をアップロードしてもOK。その雰囲気で作ります。' },
  photo: { add: '画像を追加', keep: 'この絵をキャラクターのメイン画像にする', kept: 'メイン画像に設定します', keeping: '保存中…', checking: '画像を確認中…', rule: '絵・イラスト・風景写真のみ使えます。実在の人物の写真（実写風を含む）や未成年に見える画像は使えません。画像は保存されません（メイン画像に選んだ絵だけ保存されます）。', tooBig: '画像が大きすぎます。別の画像を選んでください。', note: '参考画像', minor: '未成年に見える画像は使えません。', realPerson: '実在の人物が写った画像（実写風を含む）は使えません。絵や風景写真をアップロードしてください。', failed: '画像を確認できませんでした。別の画像でお試しください。' },
  model: { title: 'モデル設定', hint: '返信の多様さを決めます。低いと設定をより忠実に守り、高いとより自由で予測しにくくなります。', creativity: '創造性', low: '低い・安定', normal: '普通', high: '高い・自由', debug: 'デバッグ表示', debugHint: '直前の返信で使われた設定を表示します（プレビューのみ）。', lore: '使われた設定集', events: '起きたイベント', vars: 'ステータス値', turns: '会話数', ended: 'この話が終了', none: 'なし' },
  flow: {
    next: '次へ', back: 'モードを選び直す', step: (n) => `ステップ${n}`, ratio: { beginner: 'AI 90% · 自分 10%', advanced: 'AI 50% · 自分 50%', professional: 'AI 20% · 自分 80%' }, aiShare: 'AI', meShare: '自分',
    advTitle: '核心は自分で書き、残りはAIが埋めます', advSub: '下の欄に書いた内容はAIが変えません。空欄とその他の設定はAIが合うように埋めます。', mine: '自分で書く部分', aiFills: 'AIが埋める部分', aiList: '紹介 · 最初のセリフ · セリフ例 · 好み · ストーリー · 外見 · タグ',
    name: '名前', namePh: '例：ユン・ソハ', age: '年齢（19歳以上）', occupation: '職業', occupationPh: '例：バーテンダー', personality: '性格', personalityPh: '例：口数は少ないが行動で気遣う',
    relationship: '私との関係', relationshipPh: '例：常連の私を気にかけている', speech: '口調', speechPh: '例：低くゆっくりした敬語', backstory: '過去・事情（任意）', backstoryPh: '例：3年前に店を継いだ', need: '名前と性格は必ず書いてください。', make: 'AIと一緒に仕上げる',
    proTitle: '白紙の設計図から始めます', proSub: 'すべての設計欄が開いた編集画面へ進みます。自分で埋めて、詰まった欄だけAIに頼みましょう。', blueprint: ['基本情報・性格・口調', '設定集（キーワードブック）', 'ステータス変数（例：好感度）', '条件付きイベント', 'ストーリー・エピソード・分岐', '登場人物', 'モデル設定・出力スタイル'],
    proAiLabel: 'AIの基本案（任意）', proAiHint: '一行書くと、AIは名前・年齢・職業・性格などの基本だけを提案します。設定集・変数・イベント・ストーリーは空のままです。', proAiPh: '例：秘密を隠した王室近衛隊長', proAiStart: 'AIの基本案で始める', proBlank: '白紙の設計図で始める', proAiNote: 'AIの基本案は基本情報だけを埋めます',
    skeleton: { story: '第1話', affection: '好感度' },
    modeChange: 'モード変更',
    interview: { start: '会話を始める', label: 'AIと話しながら作る', sub: 'AI作家の質問に答えるとキャラクターが完成します', for: '何を作るかまだ漠然としている人', has: '質問に一つずつ答える · 答えからキャラクターシートを作成 · 完成後にかんたん編集画面で仕上げ' },
  },
};

const zh: StudioCopyX = {
  preview: { open: '预览', title: '预览对话', sub: '用当前未保存的设定试聊。不会留下记录，计入 AI 作家每日使用次数。', ph: '说点什么吧', send: '发送', reset: '重新开始', openChat: '保存并打开正式对话', full: '预览到此为止，请重新开始。', ended: '本集已结束', close: '关闭', story: '故事', need: '请先填写名字、年龄和性格。' },
  cast: { title: '登场人物', sub: '除主角外在场景中出现的人物（最多 3 人，19 岁以上）。越靠前出场越多。', add: '添加登场人物', name: '名字', role: '关系 · 角色', rolePh: '例如：主角的青梅竹马，对我有戒心', personality: '性格', speech: '语气（可选）', up: '上移', down: '下移', remove: '删除' },
  ep: { mode: '分集模式', modeHint: '开启后从第 1 集按顺序解锁，上一集结束后才能开始下一集。', end: '本集结束条件', none: '无', turns: '对话数', variable: '变量值', keyword: '关键词', count: '我的消息数', noVars: '请先在专业模式中创建状态变量。', episode: (n) => `第${n}集`, next: '开始下一集', locked: '完成上一集后解锁', done: '已完成', endedNote: '本集已结束，要进入下一集吗？' , branches: '下一集分支', branchHint: '从上往下走第一个满足条件的分支。没有分支就进入列表中的下一集，有分支但都不满足就是结局。', always: '其他情况', addBranch: '添加分支', to: '下一集', ending: '结局', flow: '故事流程', linear: '下一集' },
  choices: { label: '游戏式选项', hint: '每条回复结尾会出现 2~3 个可选按钮。' },
  cover: { title: '封面图片', ph: '描述封面场景\n例如：雨夜，亮着灯的小咖啡馆窗边' },
  order: { up: '上移', down: '下移' },
  welcome: { name: 'AI 作家', title: '回答几个问题，角色就完成了', sub: '想到什么就随便说，短也好长也好。我会一个一个地问，和你一起打磨。', steps: ['什么故事?', '什么人物?', '角色完成'],
    examplesTitle: '可以这样开始', examplesHint: '点一下就会填进输入框，可以修改后再发送',
    examples: [
      { emoji: '💼', title: '职场恋爱', text: '冷淡又完美主义的30岁组长，只有加班的晚上会给我带咖啡。我是新来的职员。' },
      { emoji: '🗡️', title: '奇幻冒险', text: '没落王国的骑士团长。话不多，却发誓要守护我到最后。我是失去魔法的公主。' },
      { emoji: '☕', title: '日常治愈', text: '只在雨天营业的小咖啡店老板。不爱说话，却只让常客的我先尝新品。' },
      { emoji: '🌙', title: '悬疑', text: '只在夜里开门的古董店主人。传说他买卖客人的记忆。我来找回一段丢失的记忆。' },
      { emoji: '🚀', title: '科幻', text: '空间站里冷静的 AI 研究员。装作没有感情，却只在和我说话时总是算错。' },
      { emoji: '🎤', title: '娱乐圈', text: '正在考虑退出的27岁乐队主唱。台上自信满满，台下笨拙又安静。我是新来的经纪人。' },
    ], photoTip: '也可以上传绘画或风景照片，我会按那种氛围来创作。' },
  photo: { add: '添加图片', keep: '用这张图作为角色主图', kept: '将作为主图', keeping: '保存中…', checking: '正在检查图片…', rule: '只能使用绘画、插画和风景照片。不能使用真人照片（包括写实风格）以及看起来像未成年人的图片。图片不会被保存（只保存你选作主图的图片）。', tooBig: '图片太大，请换一张。', note: '参考图片', minor: '看起来像未成年人的图片不能使用。', realPerson: '拍到真人的图片（包括写实风格）不能使用。请上传绘画或风景照片。', failed: '无法检查这张图片，请换一张再试。' },
  model: { title: '模型设置', hint: '决定回复的多样程度。低则更严格遵守设定，高则更自由、更难预测。', creativity: '创造性', low: '低 · 稳定', normal: '普通', high: '高 · 自由', debug: '显示调试', debugHint: '显示上一条回复用到了哪些设定（仅预览）。', lore: '用到的设定集', events: '触发的事件', vars: '状态值', turns: '对话数', ended: '本集已结束', none: '无' },
  flow: {
    next: '下一步', back: '重新选择模式', step: (n) => `第${n}步`, ratio: { beginner: 'AI 90% · 我 10%', advanced: 'AI 50% · 我 50%', professional: 'AI 20% · 我 80%' }, aiShare: 'AI', meShare: '我',
    advTitle: '核心由我来写，其余交给 AI', advSub: '下面填写的内容 AI 不会改动。空着的栏和其他设定由 AI 合理补全。', mine: '我来写', aiFills: 'AI 补全', aiList: '简介 · 第一句台词 · 示例台词 · 喜好 · 故事 · 外貌描述 · 标签',
    name: '名字', namePh: '例：尹瑞夏', age: '年龄（19岁以上）', occupation: '职业', occupationPh: '例：调酒师', personality: '性格', personalityPh: '例：话不多，但会用行动照顾人',
    relationship: '和我的关系', relationshipPh: '例：很在意我这个常客', speech: '说话方式', speechPh: '例：低沉缓慢的敬语', backstory: '过去 · 经历（可选）', backstoryPh: '例：三年前接手了这家店', need: '请填写名字和性格。', make: '和 AI 一起完成',
    proTitle: '从空白设计图开始', proSub: '直接进入所有设计栏都已展开的编辑页面。自己填写，卡住的地方再请 AI 帮忙。', blueprint: ['基本信息 · 性格 · 说话方式', '设定集（关键词书）', '状态栏变量（例：好感度）', '条件事件', '故事 · 剧集 · 分支', '登场人物', '模型设置 · 输出风格'],
    proAiLabel: 'AI 基础方案（可选）', proAiHint: '写一句话，AI 只建议名字、年龄、职业、性格等基础信息。设定集、变量、事件和故事保持空白。', proAiPh: '例：隐藏秘密的王室近卫队长', proAiStart: '用 AI 基础方案开始', proBlank: '用空白设计图开始', proAiNote: 'AI 基础方案只填写基本信息',
    skeleton: { story: '第1集', affection: '好感度' },
    modeChange: '切换模式',
    interview: { start: '开始对话', label: '和 AI 聊着创建', sub: '回答 AI 作家的问题，角色就会完成', for: '还没想好要做什么的人', has: '一次回答一个问题 · 用回答生成角色设定 · 完成后在简易编辑页面润色' },
  },
};

const ar: StudioCopyX = {
  preview: { open: 'معاينة', title: 'محادثة تجريبية', sub: 'تحدث بالإعدادات الحالية غير المحفوظة. لا يُحفظ شيء، وتُحتسب ضمن الحد اليومي للكاتب الذكي.', ph: 'قل شيئًا', send: 'إرسال', reset: 'من البداية', openChat: 'احفظ وافتح المحادثة الحقيقية', full: 'انتهت المعاينة. ابدأ من جديد للمحاولة مرة أخرى.', ended: 'انتهت هذه الحلقة', close: 'إغلاق', story: 'القصة', need: 'املأ الاسم والعمر والشخصية أولًا.' },
  cast: { title: 'الشخصيات المساندة', sub: 'أشخاص آخرون يظهرون في المشاهد (حتى 3، بعمر 19+). الأعلى في القائمة يظهر أكثر.', add: 'إضافة شخصية', name: 'الاسم', role: 'العلاقة · الدور', rolePh: 'مثال: صديق طفولة البطل، يحذر مني', personality: 'الشخصية', speech: 'أسلوب الكلام (اختياري)', up: 'لأعلى', down: 'لأسفل', remove: 'حذف' },
  ep: { mode: 'نظام الحلقات', modeHint: 'تُفتح القصص بالترتيب من الحلقة 1. أنهِ حلقة لتُفتح التالية.', end: 'تنتهي هذه الحلقة عند', none: 'لا شيء', turns: 'عدد الرسائل', variable: 'قيمة متغير', keyword: 'كلمة مفتاحية', count: 'رسائلي', noVars: 'أنشئ متغير حالة في الوضع الاحترافي أولًا.', episode: (n) => `الحلقة ${n}`, next: 'ابدأ الحلقة التالية', locked: 'أنهِ الحلقة السابقة لفتحها', done: 'مكتملة', endedNote: 'انتهت هذه الحلقة. هل تنتقل إلى التالية؟' , branches: 'فروع الحلقة التالية', branchHint: 'يُختار أول فرع يتحقق شرطه. بلا فروع تُفتح القصة التالية، ومع فروع لا يتحقق أي منها تكون النهاية.', always: 'غير ذلك', addBranch: 'إضافة فرع', to: 'التالية', ending: 'نهاية', flow: 'مسار القصة', linear: 'التالية' },
  choices: { label: 'خيارات بأسلوب الألعاب', hint: 'ينتهي كل رد بخيارين أو ثلاثة كأزرار.' },
  cover: { title: 'صورة الغلاف', ph: 'صف مشهد الغلاف\nمثال: ليلة ممطرة، نافذة مقهى صغير مضاءة' },
  order: { up: 'لأعلى', down: 'لأسفل' },
  welcome: { name: 'الكاتب الذكي', title: 'بضعة أسئلة وتكتمل شخصيتك', sub: 'قل ما يخطر ببالك، قصيرًا كان أو طويلًا. سأسأل سؤالًا واحدًا في كل مرة ونصقلها معًا.', steps: ['أي قصة؟', 'من الشخصية؟', 'اكتملت'],
    examplesTitle: 'جرّب أن تبدأ هكذا', examplesHint: 'اضغط لتعبئة الخانة، ويمكنك التعديل قبل الإرسال',
    examples: [
      { emoji: '💼', title: 'رومانسية في المكتب', text: 'قائد فريق بارد ومثالي في الثلاثين، لا يحضر لي القهوة إلا في ليالي العمل المتأخر. أنا الموظفة الجديدة.' },
      { emoji: '🗡️', title: 'مغامرة خيالية', text: 'قائد فرسان مملكة سقطت. قليل الكلام لكنه أقسم أن يحميني حتى النهاية. أنا أميرة فقدت سحرها.' },
      { emoji: '☕', title: 'حياة يومية', text: 'صاحب مقهى صغير لا يفتح إلا في الأيام الممطرة. جاف الطباع لكنه يدعني، كزبونة دائمة، أتذوق الجديد أولًا.' },
      { emoji: '🌙', title: 'غموض', text: 'صاحب متجر تحف لا يفتح إلا ليلًا. يقال إنه يتاجر بذكريات الزبائن. جئت لأستعيد ذكرى فقدتها.' },
      { emoji: '🚀', title: 'خيال علمي', text: 'باحث ذكاء اصطناعي هادئ في محطة فضائية، يدّعي أنه بلا مشاعر لكنه يخطئ في الحساب كلما تحدثنا.' },
      { emoji: '🎤', title: 'عالم الفن', text: 'مغني فرقة في السابعة والعشرين يفكر في الاعتزال. واثق على المسرح، خجول وهادئ خارجه. أنا مديرة أعماله الجديدة.' },
    ], photoTip: 'يمكنك أيضًا رفع رسم أو صورة منظر، وسأبني على أجوائها.' },
  photo: { add: 'إضافة صورة', keep: 'استخدمها كصورة رئيسية للشخصية', kept: 'ستكون الصورة الرئيسية', keeping: 'جارٍ الحفظ…', checking: 'جارٍ فحص الصورة…', rule: 'الرسومات والصور التوضيحية وصور المناظر فقط. لا صور لأشخاص حقيقيين (بما فيها الواقعية) ولا ما يبدو قاصرًا. لا يتم حفظ الصور إلا التي تختارها كصورة رئيسية.', tooBig: 'الصورة كبيرة جدًا. اختر صورة أخرى.', note: 'صورة مرجعية', minor: 'لا يمكن استخدام صور تبدو لقاصرين.', realPerson: 'لا يمكن استخدام صور أشخاص حقيقيين (بما فيها الواقعية). جرّب رسمًا أو صورة منظر.', failed: 'تعذر فحص الصورة. جرّب صورة أخرى.' },
  model: { title: 'إعدادات النموذج', hint: 'مدى تنوع الردود. المنخفض يلتزم بإعداداتك أكثر، والمرتفع أكثر حرية وأقل توقعًا.', creativity: 'الإبداع', low: 'منخفض · ثابت', normal: 'عادي', high: 'مرتفع · حر', debug: 'عرض التصحيح', debugHint: 'يعرض الإعدادات التي استخدمها آخر رد (في المعاينة فقط).', lore: 'المعارف المستخدمة', events: 'الأحداث التي وقعت', vars: 'القيم', turns: 'عدد الرسائل', ended: 'انتهت الحلقة', none: 'لا شيء' },
  flow: {
    next: 'التالي', back: 'اختر الوضع من جديد', step: (n) => `الخطوة ${n}`, ratio: { beginner: 'الذكاء 90% · أنت 10%', advanced: 'الذكاء 50% · أنت 50%', professional: 'الذكاء 20% · أنت 80%' }, aiShare: 'الذكاء', meShare: 'أنت',
    advTitle: 'أنت تكتب الأساس والذكاء الاصطناعي يكمل الباقي', advSub: 'لن يغيّر الذكاء الاصطناعي ما تكتبه أدناه، بل يملأ الحقول الفارغة وبقية الإعدادات بما يناسبها.', mine: 'ما تكتبه أنت', aiFills: 'ما يكمله الذكاء الاصطناعي', aiList: 'النبذة · الجملة الأولى · جمل نموذجية · الأذواق · القصص · وصف المظهر · الوسوم',
    name: 'الاسم', namePh: 'مثال: يون سوها', age: 'العمر (19+)', occupation: 'المهنة', occupationPh: 'مثال: نادل', personality: 'الشخصية', personalityPh: 'مثال: قليل الكلام لكنه يهتم بالأفعال',
    relationship: 'علاقته بك', relationshipPh: 'مثال: يهتم بي لأني زبون دائم', speech: 'أسلوب الكلام', speechPh: 'مثال: هادئ وبطيء ومهذب', backstory: 'الماضي · القصة (اختياري)', backstoryPh: 'مثال: ورث المكان قبل ثلاث سنوات', need: 'اكتب الاسم والشخصية من فضلك.', make: 'أكمله مع الذكاء الاصطناعي',
    proTitle: 'ابدأ من مخطط فارغ', proSub: 'تنتقل مباشرة إلى المحرر وكل أقسام التصميم مفتوحة. املأها بنفسك واطلب المساعدة فقط حين تتوقف.', blueprint: ['الأساسيات · الشخصية · الأسلوب', 'كتاب المعرفة', 'متغيرات الحالة (مثل الإعجاب)', 'أحداث مشروطة', 'القصص · الحلقات · التفرعات', 'الشخصيات المساندة', 'إعدادات النموذج · أسلوب الإخراج'],
    proAiLabel: 'أساسيات من الذكاء الاصطناعي (اختياري)', proAiHint: 'اكتب سطرًا واحدًا وسيقترح الذكاء الاصطناعي الأساسيات فقط: الاسم والعمر والمهنة والشخصية. تبقى المعرفة والمتغيرات والأحداث والقصص فارغة.', proAiPh: 'مثال: قائد حرس ملكي يخفي سرًا', proAiStart: 'ابدأ بالأساسيات المقترحة', proBlank: 'ابدأ بمخطط فارغ', proAiNote: 'الأساسيات المقترحة تملأ المعلومات الأساسية فقط',
    skeleton: { story: 'الحلقة 1', affection: 'الإعجاب' },
    modeChange: 'تغيير الوضع',
    interview: { start: 'ابدأ المحادثة', label: 'أنشئ بالدردشة مع الذكاء الاصطناعي', sub: 'أجب عن أسئلة الكاتب الذكي وستكتمل شخصيتك', for: 'من لم يقرر بعد ماذا يصنع', has: 'سؤال واحد في كل مرة · إجاباتك تصبح ورقة الشخصية · حسّنها بعد ذلك في المحرر السهل' },
  },
};

export const STUDIO_COPY_X: Record<AppLocale, StudioCopyX> = { ko, en, ja, zh, ar };
