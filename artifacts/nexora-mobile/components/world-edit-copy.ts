/** 세계관 설정집 편집기 문구 (5개 언어). 기본 항목 이름은 world-copy.ts */
export const WORLD_SECTIONS = ['basic', 'stage', 'history', 'powers', 'society', 'groups', 'terms', 'story', 'rules', 'voice'] as const;
export type WorldSection = (typeof WORLD_SECTIONS)[number];

export interface WorldEditCopy {
  sections: Record<WorldSection, { title: string; guide: string }>;
  aiTitle: string; aiSub: string; aiPh: string; aiGo: string; aiBusy: string; aiDone: (n: number) => string; aiNone: string; aiNeedIdea: string;
  aiBlockedMinor: string; aiBlockedReal: string; aiFail: string; aiTag: string;
  progress: (n: number, total: number) => string; expandAll: string; collapseAll: string; requiredTag: string; contents: string;
  tone: string; tonePh: string;
  places: string; placesSub: string; placeName: string; placeAbout: string; addPlace: string;
  history: string; historyPh: string; powers: string; powersPh: string; society: string; societyPh: string;
  terms: string; termsSub: string; termWord: string; termMeaning: string; addTerm: string;
  hooks: string; hooksSub: string; hookPh: string; addHook: string;
  avoid: string; avoidSub: string; avoidPh: string; addAvoid: string;
  count: (n: number, max: number) => string;
}

export const WORLD_EDIT_COPY: Record<'ko' | 'en' | 'ja' | 'zh' | 'ar', WorldEditCopy> = {
  ko: {
    sections: {
      basic: { title: '기본 정보', guide: '마켓에서 사람들이 가장 먼저 보는 부분이에요. 이름과 한 줄 소개만 봐도 어떤 세계인지 느껴지게 써 주세요.' },
      stage: { title: '시대와 무대', guide: '언제, 어디인가요? 풍경·날씨·소리처럼 눈에 그려지게 쓰고, 이야기가 자주 벌어질 장소를 따로 적어 주세요.' },
      history: { title: '역사', guide: '지금 모습을 만든 과거 사건 2~4개. 전쟁, 몰락한 왕조, 큰 재난, 전설 같은 것이 있으면 대화에 깊이가 생겨요.' },
      powers: { title: '힘의 체계', guide: '이 세계에서 힘은 어떻게 작동하나요? 마법·무공·기술·돈·신분 등 누가 쓸 수 있고, 어떻게 배우고, 대가는 무엇인지.' },
      society: { title: '사회와 생활', guide: '사람들은 어떻게 사나요? 신분, 돈, 먹는 것, 직업, 서로 부르는 호칭, 풍습과 금기.' },
      groups: { title: '세력', guide: '국가·문파·회사·학교 등. 각자 무엇을 원하고 누구와 부딪치는지 쓰면 갈등이 생겨요.' },
      terms: { title: '용어집', guide: '이 세계에만 있는 말(계급, 지명, 칭호, 물건, 은어). 대화에 그 말이 나올 때만 AI가 뜻을 참고해서, 많이 써도 대화가 느려지지 않아요.' },
      story: { title: '지금 이야기', guide: '사용자가 들어왔을 때 벌어지고 있는 상황과, 대화가 멈출 때 AI가 꺼낼 수 있는 사건 거리.' },
      rules: { title: '규칙과 금기', guide: '이 세계에서 항상 지켜지는 법칙과, 절대 나오면 안 되는 것. 세계관이 흐트러지지 않게 지켜 줘요.' },
      voice: { title: '출력 방식', guide: '이 세계의 대화를 어떤 글로 쓸지. 시점, 먼저 묘사할 것, 대사의 말투.' },
    },
    aiTitle: 'AI로 빈 칸 채우기', aiSub: '아이디어를 한두 문장으로 적으면 회사 AI가 빈 칸을 채워 줘요. 이미 쓴 칸은 그대로 두고, 그 내용에 맞춰 나머지를 써요.', aiPh: '예: 달이 두 개 뜨는 사막 왕국. 물이 화폐이고, 물을 다스리는 무당들이 왕보다 힘이 세다.', aiGo: '빈 칸 채우기', aiBusy: 'AI가 쓰는 중… (1분 가까이 걸려요)', aiDone: (n) => `AI가 ${n}개 칸을 채웠어요. 'AI' 표시가 있는 곳을 읽어 보고 마음에 안 드는 부분은 고쳐 주세요. 저장해야 반영돼요.`, aiNone: '채울 빈 칸이 없어요.', aiNeedIdea: '아이디어를 한두 문장 적어 주세요.',
    aiBlockedMinor: '미성년자가 나오는 세계관은 만들 수 없어요.', aiBlockedReal: '실존 인물이 나오는 세계관은 만들 수 없어요.', aiFail: 'AI가 이번에는 쓰지 못했어요. 잠시 후 다시 해 주세요.', aiTag: 'AI',
    progress: (n, t) => `완성도 ${n}/${t}`, expandAll: '모두 펼치기', collapseAll: '모두 접기', requiredTag: '필수', contents: '목차',
    tone: '분위기', tonePh: '예: 쓸쓸하고 서늘한, 가끔 따뜻한',
    places: '주요 장소', placesSub: '이야기가 자주 벌어질 곳 (최대 12개)', placeName: '장소 이름', placeAbout: '어떤 곳이고 무슨 일이 벌어지나요', addPlace: '장소 추가',
    history: '역사', historyPh: '예: 300년 전 하늘이 갈라진 「낙천의 날」 이후 마법이 생겼다. 50년 전 북부 전쟁으로 왕가가 둘로 갈라졌다…',
    powers: '힘의 체계', powersPh: '예: 내공을 쌓아 무공을 쓴다. 문파에 들어가야 배울 수 있고, 무리하면 주화입마에 빠진다. 1류·2류·3류로 등급을 나눈다…',
    society: '사회와 생활', societyPh: '예: 은전 한 냥이면 객잔에서 사흘을 묵는다. 무림인은 관과 엮이지 않는다. 처음 보는 사람은 "형장", "소저"라고 부른다…',
    terms: '용어', termsSub: '이 세계에만 있는 말 (최대 30개)', termWord: '용어', termMeaning: '뜻', addTerm: '용어 추가',
    hooks: '이야기 소재', hooksSub: '대화가 멈출 때 AI가 하나씩 꺼내요 (최대 6개)', hookPh: '예: 객잔에 피 묻은 서찰을 든 낯선 사람이 들어온다', addHook: '소재 추가',
    avoid: '나오면 안 되는 것', avoidSub: '이 세계에 없는 것 (최대 8개)', avoidPh: '예: 휴대폰, 총, 현대식 말투', addAvoid: '추가',
    count: (n, m) => `${n}/${m}`,
  },
  en: {
    sections: {
      basic: { title: 'Basics', guide: 'What people see first in the market. Make the name and tagline alone tell what kind of world this is.' },
      stage: { title: 'Era and stage', guide: 'When and where? Describe landscape, weather and sounds so it can be pictured, and list the places where stories happen.' },
      history: { title: 'History', guide: '2–4 past events that made the present — wars, fallen dynasties, disasters, legends. They give chats depth.' },
      powers: { title: 'Power system', guide: 'How does power work here? Magic, martial arts, tech, money or status — who can use it, how it is learned, what it costs.' },
      society: { title: 'Society and daily life', guide: 'How do people live? Classes, money, food, jobs, how they address each other, customs and taboos.' },
      groups: { title: 'Factions', guide: 'Nations, clans, companies, schools. Write what each wants and who it clashes with, so there is conflict.' },
      terms: { title: 'Glossary', guide: 'Words that only exist here (ranks, places, titles, items, slang). The AI looks a word up only when it comes up in the chat, so a long glossary does not slow chats down.' },
      story: { title: 'Story now', guide: 'What is going on when the user steps in, and events the AI can bring up when the story stalls.' },
      rules: { title: 'Rules and taboos', guide: 'Laws that always hold here, and things that must never appear. They keep the world consistent.' },
      voice: { title: 'Narration', guide: 'How replies in this world are written: point of view, what to describe first, the style of dialogue.' },
    },
    aiTitle: 'Fill empty fields with AI', aiSub: 'Write your idea in a sentence or two and our AI fills the empty fields. Fields you already wrote stay as they are, and the rest is written to fit them.', aiPh: 'e.g. A desert kingdom under two moons. Water is money, and the water shamans are stronger than the king.', aiGo: 'Fill empty fields', aiBusy: 'The AI is writing… (up to a minute)', aiDone: (n) => `The AI filled ${n} fields. Read the parts marked 'AI' and change anything you don’t like. Save to keep them.`, aiNone: 'There are no empty fields to fill.', aiNeedIdea: 'Write your idea in a sentence or two.',
    aiBlockedMinor: 'Worlds with minors cannot be made.', aiBlockedReal: 'Worlds with real people cannot be made.', aiFail: 'The AI could not write it this time. Please try again shortly.', aiTag: 'AI',
    progress: (n, t) => `${n}/${t} done`, expandAll: 'Expand all', collapseAll: 'Collapse all', requiredTag: 'Required', contents: 'Contents',
    tone: 'Mood', tonePh: 'e.g. lonely and cold, warm at times',
    places: 'Key places', placesSub: 'Where stories often happen (up to 12)', placeName: 'Place name', placeAbout: 'What it is like and what happens there', addPlace: 'Add place',
    history: 'History', historyPh: 'e.g. Magic appeared 300 years ago on the Day the Sky Split. 50 years ago the Northern War split the royal house in two…',
    powers: 'Power system', powersPh: 'e.g. Fighters build inner energy to use martial arts. Only sect members can learn it, and pushing too hard drives you mad. Ranked first, second and third class…',
    society: 'Society and daily life', societyPh: 'e.g. One silver coin buys three nights at an inn. Martial artists stay away from officials. Strangers are called "brother" or "miss"…',
    terms: 'Terms', termsSub: 'Words only this world has (up to 30)', termWord: 'Term', termMeaning: 'Meaning', addTerm: 'Add term',
    hooks: 'Story seeds', hooksSub: 'The AI brings one up when the story stalls (up to 6)', hookPh: 'e.g. A stranger walks into the inn holding a bloodstained letter', addHook: 'Add seed',
    avoid: 'Never appears', avoidSub: 'Things this world does not have (up to 8)', avoidPh: 'e.g. phones, guns, modern slang', addAvoid: 'Add',
    count: (n, m) => `${n}/${m}`,
  },
  ja: {
    sections: {
      basic: { title: '基本情報', guide: 'マーケットで最初に見られる部分です。名前とひとこと紹介だけでどんな世界か伝わるように。' },
      stage: { title: '時代と舞台', guide: 'いつ、どこ？ 風景・天気・音など目に浮かぶように書き、物語がよく起きる場所を別に挙げてください。' },
      history: { title: '歴史', guide: '今の姿を作った過去の出来事を2〜4つ。戦争、滅んだ王朝、大災害、伝説があると会話に深みが出ます。' },
      powers: { title: '力の体系', guide: 'この世界で力はどう働く？ 魔法・武功・技術・お金・身分など、誰が使え、どう学び、代償は何か。' },
      society: { title: '社会と暮らし', guide: '人々はどう暮らしている？ 身分、お金、食べ物、仕事、呼び方、風習とタブー。' },
      groups: { title: '勢力', guide: '国・門派・会社・学校など。それぞれ何を望み、誰とぶつかるかを書くと対立が生まれます。' },
      terms: { title: '用語集', guide: 'この世界だけの言葉（階級、地名、称号、道具、隠語）。会話にその言葉が出た時だけAIが参照するので、多くても会話は遅くなりません。' },
      story: { title: 'いまの物語', guide: 'ユーザーが入った時に起きている状況と、会話が止まった時にAIが出せる出来事。' },
      rules: { title: 'ルールとタブー', guide: 'この世界で常に守られる法則と、絶対に出てはいけないもの。世界観がぶれないように守ります。' },
      voice: { title: '出力形式', guide: 'この世界の会話をどんな文で書くか。視点、先に描くもの、セリフの口調。' },
    },
    aiTitle: 'AIで空欄を埋める', aiSub: 'アイデアを1〜2文で書くと、会社のAIが空欄を埋めます。書いた欄はそのままで、内容に合わせて残りを書きます。', aiPh: '例: 月が二つ昇る砂漠の王国。水が通貨で、水を操る巫女たちは王より強い。', aiGo: '空欄を埋める', aiBusy: 'AIが書いています…（1分ほど）', aiDone: (n) => `AIが${n}個の欄を埋めました。「AI」の印がある所を読んで、気に入らない部分は直してください。保存すると反映されます。`, aiNone: '埋める空欄がありません。', aiNeedIdea: 'アイデアを1〜2文書いてください。',
    aiBlockedMinor: '未成年が登場する世界観は作れません。', aiBlockedReal: '実在の人物が登場する世界観は作れません。', aiFail: '今回はAIが書けませんでした。しばらくしてからお試しください。', aiTag: 'AI',
    progress: (n, t) => `完成度 ${n}/${t}`, expandAll: 'すべて開く', collapseAll: 'すべて閉じる', requiredTag: '必須', contents: '目次',
    tone: '雰囲気', tonePh: '例: 寂しく冷ややか、時々あたたかい',
    places: '主な場所', placesSub: '物語がよく起きる場所（最大12）', placeName: '場所の名前', placeAbout: 'どんな所で何が起きるか', addPlace: '場所を追加',
    history: '歴史', historyPh: '例: 300年前「天裂けの日」以来、魔法が生まれた。50年前の北部戦争で王家は二つに割れた…',
    powers: '力の体系', powersPh: '例: 内功を積んで武功を使う。門派に入らないと学べず、無理をすると走火入魔に陥る。一流・二流・三流に分かれる…',
    society: '社会と暮らし', societyPh: '例: 銀一両で宿に三日泊まれる。武林の者は役人と関わらない。初対面の人は「兄台」「お嬢さん」と呼ぶ…',
    terms: '用語', termsSub: 'この世界だけの言葉（最大30）', termWord: '用語', termMeaning: '意味', addTerm: '用語を追加',
    hooks: '物語の種', hooksSub: '会話が止まった時にAIが一つずつ出します（最大6）', hookPh: '例: 血のついた書状を持った見知らぬ男が宿に入ってくる', addHook: '種を追加',
    avoid: '出てはいけないもの', avoidSub: 'この世界にないもの（最大8）', avoidPh: '例: 携帯電話、銃、現代の言葉遣い', addAvoid: '追加',
    count: (n, m) => `${n}/${m}`,
  },
  zh: {
    sections: {
      basic: { title: '基本信息', guide: '这是大家在市场里最先看到的部分。让人只看名字和一句话简介就能感受到这是什么样的世界。' },
      stage: { title: '时代与舞台', guide: '什么时候，在哪里？把风景、天气、声音写得有画面感，并单独列出故事常发生的地点。' },
      history: { title: '历史', guide: '塑造了现在的 2~4 个过去事件。战争、覆灭的王朝、大灾难、传说，会让对话更有深度。' },
      powers: { title: '力量体系', guide: '这个世界的力量如何运作？魔法、武功、科技、金钱或身份——谁能用、怎么学、代价是什么。' },
      society: { title: '社会与生活', guide: '人们怎么生活？身份、金钱、吃的、职业、彼此的称呼、风俗与禁忌。' },
      groups: { title: '势力', guide: '国家、门派、公司、学校等。写出各自想要什么、和谁对立，就会产生冲突。' },
      terms: { title: '术语表', guide: '只在这个世界存在的词（等级、地名、称号、物品、黑话）。只有对话里出现这个词时 AI 才会参考，所以写得多也不会拖慢对话。' },
      story: { title: '当前故事', guide: '用户进入时正在发生的情况，以及对话停滞时 AI 可以抛出的事件。' },
      rules: { title: '规则与禁忌', guide: '这个世界里始终成立的法则，以及绝不能出现的东西。让世界观不走样。' },
      voice: { title: '输出方式', guide: '这个世界的对话用什么样的文字来写：视角、先描写什么、台词的语气。' },
    },
    aiTitle: '用 AI 填写空白项', aiSub: '用一两句话写下你的想法，公司 AI 会帮你填写空白项。已写好的内容保持不变，其余部分会配合它来写。', aiPh: '例如：两个月亮升起的沙漠王国。水就是货币，掌管水的巫女比国王更有权势。', aiGo: '填写空白项', aiBusy: 'AI 正在写…（大约 1 分钟）', aiDone: (n) => `AI 填写了 ${n} 项。请读一读标有“AI”的部分，不满意的地方可以修改。保存后才会生效。`, aiNone: '没有需要填写的空白项。', aiNeedIdea: '请用一两句话写下你的想法。',
    aiBlockedMinor: '不能创建有未成年人出现的世界观。', aiBlockedReal: '不能创建有真实人物出现的世界观。', aiFail: 'AI 这次没能写出来，请稍后再试。', aiTag: 'AI',
    progress: (n, t) => `完成度 ${n}/${t}`, expandAll: '全部展开', collapseAll: '全部收起', requiredTag: '必填', contents: '目录',
    tone: '氛围', tonePh: '例如：冷清萧瑟，偶尔温暖',
    places: '主要地点', placesSub: '故事常发生的地方（最多 12 个）', placeName: '地点名称', placeAbout: '是什么样的地方，会发生什么', addPlace: '添加地点',
    history: '历史', historyPh: '例如：三百年前“天裂之日”后出现了魔法。五十年前的北境之战让王室一分为二……',
    powers: '力量体系', powersPh: '例如：积累内力施展武功。只有入门派才能学，强行修炼会走火入魔。分一流、二流、三流……',
    society: '社会与生活', societyPh: '例如：一两银子能在客栈住三天。江湖人不与官府来往。初次见面称“兄台”“姑娘”……',
    terms: '术语', termsSub: '只有这个世界才有的词（最多 30 个）', termWord: '术语', termMeaning: '意思', addTerm: '添加术语',
    hooks: '故事素材', hooksSub: '对话停滞时 AI 会逐个抛出（最多 6 个）', hookPh: '例如：一个拿着带血书信的陌生人走进客栈', addHook: '添加素材',
    avoid: '不能出现的东西', avoidSub: '这个世界没有的东西（最多 8 个）', avoidPh: '例如：手机、枪、现代用语', addAvoid: '添加',
    count: (n, m) => `${n}/${m}`,
  },
  ar: {
    sections: {
      basic: { title: 'الأساسيات', guide: 'أول ما يراه الناس في السوق. اجعل الاسم والوصف المختصر وحدهما يوضحان نوع هذا العالم.' },
      stage: { title: 'العصر والمسرح', guide: 'متى وأين؟ صِف المناظر والطقس والأصوات بحيث يمكن تخيّلها، واذكر الأماكن التي تقع فيها القصص.' },
      history: { title: 'التاريخ', guide: 'من حدثين إلى أربعة أحداث ماضية صنعت الحاضر — حروب، سلالات سقطت، كوارث، أساطير. تمنح المحادثات عمقًا.' },
      powers: { title: 'نظام القوة', guide: 'كيف تعمل القوة هنا؟ سحر أو فنون قتالية أو تقنية أو مال أو مكانة — من يستخدمها، وكيف تُتعلَّم، وما ثمنها.' },
      society: { title: 'المجتمع والحياة اليومية', guide: 'كيف يعيش الناس؟ الطبقات والمال والطعام والمهن وكيف يخاطب بعضهم بعضًا والعادات والمحظورات.' },
      groups: { title: 'القوى', guide: 'دول وعشائر وشركات ومدارس. اكتب ما يريده كل منها ومن يصطدم به، ليظهر الصراع.' },
      terms: { title: 'المصطلحات', guide: 'كلمات لا توجد إلا هنا (رتب، أماكن، ألقاب، أدوات، عامية). يرجع الذكاء الاصطناعي إلى الكلمة فقط حين تظهر في المحادثة، فلا تبطئ القائمة الطويلة المحادثات.' },
      story: { title: 'القصة الآن', guide: 'ما يجري حين يدخل المستخدم، وأحداث يمكن للذكاء الاصطناعي طرحها حين تتوقف القصة.' },
      rules: { title: 'القواعد والمحظورات', guide: 'قوانين ثابتة دائمًا هنا، وأشياء يجب ألا تظهر أبدًا. تحافظ على تماسك العالم.' },
      voice: { title: 'أسلوب السرد', guide: 'كيف تُكتب الردود في هذا العالم: وجهة النظر، وما يُوصف أولًا، وأسلوب الحوار.' },
    },
    aiTitle: 'املأ الخانات الفارغة بالذكاء الاصطناعي', aiSub: 'اكتب فكرتك في جملة أو جملتين ليملأ الذكاء الاصطناعي الخانات الفارغة. ما كتبته يبقى كما هو، ويُكتب الباقي بما يتناسب معه.', aiPh: 'مثال: مملكة صحراوية تحت قمرين. الماء هو المال، وكاهنات الماء أقوى من الملك.', aiGo: 'املأ الفراغات', aiBusy: 'الذكاء الاصطناعي يكتب… (حتى دقيقة)', aiDone: (n) => `ملأ الذكاء الاصطناعي ${n} خانة. اقرأ الأجزاء المعلَّمة بـ AI وعدّل ما لا يعجبك. احفظ لتثبيتها.`, aiNone: 'لا توجد خانات فارغة لملئها.', aiNeedIdea: 'اكتب فكرتك في جملة أو جملتين.',
    aiBlockedMinor: 'لا يمكن إنشاء عالم فيه قاصرون.', aiBlockedReal: 'لا يمكن إنشاء عالم فيه أشخاص حقيقيون.', aiFail: 'لم يتمكن الذكاء الاصطناعي من الكتابة هذه المرة. حاول بعد قليل.', aiTag: 'AI',
    progress: (n, t) => `مكتمل ${n}/${t}`, expandAll: 'فتح الكل', collapseAll: 'طي الكل', requiredTag: 'مطلوب', contents: 'المحتويات',
    tone: 'الجو العام', tonePh: 'مثال: موحش وبارد، ودافئ أحيانًا',
    places: 'أماكن رئيسية', placesSub: 'حيث تقع القصص غالبًا (حتى 12)', placeName: 'اسم المكان', placeAbout: 'كيف يبدو وماذا يحدث فيه', addPlace: 'إضافة مكان',
    history: 'التاريخ', historyPh: 'مثال: ظهر السحر قبل 300 عام في يوم انشقاق السماء. قبل 50 عامًا قسمت حرب الشمال الأسرة المالكة إلى نصفين…',
    powers: 'نظام القوة', powersPh: 'مثال: يجمع المقاتلون الطاقة الداخلية لاستخدام الفنون القتالية. لا يتعلمها إلا أعضاء الطوائف، والإفراط يُفقد العقل…',
    society: 'المجتمع والحياة اليومية', societyPh: 'مثال: قطعة فضة واحدة تكفي ثلاث ليالٍ في نُزل. المقاتلون يبتعدون عن المسؤولين. يُنادى الغرباء بـ"يا أخي" أو "يا آنسة"…',
    terms: 'المصطلحات', termsSub: 'كلمات لا توجد إلا في هذا العالم (حتى 30)', termWord: 'المصطلح', termMeaning: 'المعنى', addTerm: 'إضافة مصطلح',
    hooks: 'بذور القصة', hooksSub: 'يطرح الذكاء الاصطناعي واحدة حين تتوقف القصة (حتى 6)', hookPh: 'مثال: يدخل غريب إلى النُزل يحمل رسالة ملطخة بالدم', addHook: 'إضافة بذرة',
    avoid: 'لا يظهر أبدًا', avoidSub: 'أشياء لا يملكها هذا العالم (حتى 8)', avoidPh: 'مثال: الهواتف، الأسلحة النارية، العامية الحديثة', addAvoid: 'إضافة',
    count: (n, m) => `${n}/${m}`,
  },
};
