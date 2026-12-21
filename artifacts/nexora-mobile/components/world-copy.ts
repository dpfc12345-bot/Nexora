import type { UserWorldStatus } from '@nexora/shared';

/** 사용자가 만드는 세계관 화면 문구 (5개 언어) */
export interface WorldCopy {
  back: string; myWorlds: string; myWorldsSub: string; newWorld: string; memberOnly: string; signIn: string; creatorWorlds: string; creatorWorldsSub: string;
  editTitle: string; editSub: string; cover: string; name: string; namePh: string; genre: string; genrePh: string; tagline: string; taglinePh: string; era: string; eraPh: string;
  place: string; placePh: string; groups: string; groupsSub: string; groupName: string; groupAbout: string; addGroup: string; remove: string;
  premise: string; premisePh: string; rules: string; rulesSub: string; rulePh: string; addRule: string; narration: string; narrationPh: string;
  save: string; saving: string; saved: string; submit: string; unpublish: string; del: string; delAsk: string; cancel: string;
  status: Record<UserWorldStatus, string>; rejectedWhy: (n: string) => string; pendingNote: string; publicEditNote: string;
  required: string; blockedReal: string; blockedMinor: string; limit: string; fail: string;
  by: (n: string) => string; usedBy: (n: number) => string; notFound: string; notFoundBody: string; home: string; report: string; reportAlready: string; edit: string;
  userWorldTag: string; pickHint: string;
  market: string; marketSub: string; seeAll: string; searchPh: string; allGenres: string; sortNew: string; sortPopular: string; noResults: string; marketEmpty: string;
  playWorld: string; playWorldSub: string; original: string; inWorld: (n: string) => string; changeByReset: string; more: string;
}

export const WORLD_COPY: Record<'ko' | 'en' | 'ja' | 'zh' | 'ar', WorldCopy> = {
  ko: {
    back: '뒤로', myWorlds: '내 세계관', myWorldsSub: '캐릭터가 살아갈 배경과 규칙을 만들어요', newWorld: '새 세계관', memberOnly: '세계관은 로그인한 회원만 만들 수 있어요.', signIn: '로그인', creatorWorlds: '크리에이터 세계관', creatorWorldsSub: '사용자가 만들고 운영팀이 확인했어요',
    editTitle: '세계관 만들기', cover: '대표 그림', editSub: '여기에 쓴 내용이 이 세계관의 캐릭터와 나누는 대화와 영상의 배경이 돼요. 실제 인물이나 미성년자는 쓸 수 없어요.', name: '세계관 이름', namePh: '예: 청운 무림', genre: '장르', genrePh: '예: 무협, 학원 로맨스, 사이버펑크', tagline: '한 줄 소개', taglinePh: '예: 검 한 자루로 천하를 논한다', era: '시대', eraPh: '예: 가상의 고대 중원, 2090년대 근미래',
    place: '장소 · 배경', placePh: '어떤 곳인지 눈에 보이게 적어 주세요', groups: '국가 · 조직 · 학교', groupsSub: '이 세계의 세력이나 단체 (최대 8개)', groupName: '이름', groupAbout: '어떤 곳인지', addGroup: '추가', remove: '삭제',
    premise: '지금 벌어지는 이야기', premisePh: '이 세계에서 지금 어떤 일이 일어나고 있나요? (선택)', rules: '세계관 규칙', rulesSub: '이 세계에서 항상 지켜지는 것 (최대 8개)', rulePh: '예: 총과 전기는 없다', addRule: '규칙 추가', narration: '출력 방식', narrationPh: '서술·대사 형식. 예: 장면 묘사를 먼저, 대사는 짧고 고풍스럽게 (선택)',
    save: '저장', saving: '저장 중…', saved: '저장했어요.', submit: '공개 신청', unpublish: '비공개로 돌리기', del: '삭제', delAsk: '이 세계관을 지울까요? 이 세계관을 쓰던 캐릭터는 세계관 없이 대화하게 돼요.', cancel: '취소',
    status: { PRIVATE: '비공개', PENDING: '심사 중', PUBLISHED: '공개 중', REJECTED: '반려됨' }, rejectedWhy: (n) => `반려 사유: ${n}`, pendingNote: '운영팀이 확인하고 있어요. 승인되면 다른 사람도 이 세계관을 쓸 수 있어요.', publicEditNote: '공개 중인 세계관을 고치면 다시 심사를 받아요.',
    required: '이름(2자 이상), 장르, 장소는 꼭 적어 주세요.', blockedReal: '실제 인물의 이름이나 사칭으로 보이는 표현은 쓸 수 없어요.', blockedMinor: '미성년자로 보이는 표현이 있어 저장할 수 없어요.', limit: '세계관은 20개까지 만들 수 있어요.', fail: '처리하지 못했어요. 잠시 후 다시 시도해 주세요.',
    by: (n) => `작가 ${n}`, usedBy: (n) => `공개 캐릭터 ${n}명`, notFound: '세계관을 찾을 수 없어요', notFoundBody: '없는 세계관이거나 지금은 볼 수 없어요.', home: '홈으로', report: '신고하기', reportAlready: '이미 신고한 세계관이에요. 운영팀이 확인 중이에요.', edit: '수정',
    userWorldTag: '크리에이터', pickHint: '내 세계관과 공개된 크리에이터 세계관도 고를 수 있어요',
    market: '세계관 마켓', marketSub: '크리에이터가 만든 세계관을 둘러보고 내 캐릭터에 붙여 보세요', seeAll: '전체 보기', searchPh: '세계관 이름, 장르, 배경으로 검색', allGenres: '전체', sortNew: '최신순', sortPopular: '인기순', noResults: '찾는 세계관이 없어요. 다른 말로 검색해 보세요.', marketEmpty: '아직 공개된 세계관이 없어요.',
    playWorld: '어느 세계관에서 만날까요?', playWorldSub: '같은 캐릭터를 다른 세계관에 넣어 볼 수 있어요. 대화를 시작한 뒤에는 바꿀 수 없어요.', original: '원래 설정', inWorld: (n) => `세계관: ${n}`, changeByReset: '세계관을 바꾸려면 채팅을 리셋해 주세요.', more: '더 보기',
  },
  en: {
    back: 'Back', myWorlds: 'My worlds', myWorldsSub: 'Build the setting and rules your characters live in', newWorld: 'New world', memberOnly: 'Only signed-in members can make worlds.', signIn: 'Sign in', creatorWorlds: 'Creator worlds', creatorWorldsSub: 'Made by users, checked by our team',
    editTitle: 'Make a world', cover: 'Cover picture', editSub: 'What you write here becomes the backdrop of chats and videos with characters in this world. Real people and minors are not allowed.', name: 'World name', namePh: 'e.g. Azure Murim', genre: 'Genre', genrePh: 'e.g. wuxia, school romance, cyberpunk', tagline: 'Tagline', taglinePh: 'e.g. One sword against the world', era: 'Era', eraPh: 'e.g. a fictional ancient empire, the 2090s',
    place: 'Place · setting', placePh: 'Describe it so it can be pictured', groups: 'Nations · organizations · schools', groupsSub: 'Factions or groups in this world (up to 8)', groupName: 'Name', groupAbout: 'What it is', addGroup: 'Add', remove: 'Remove',
    premise: 'What is happening now', premisePh: 'What is going on in this world right now? (optional)', rules: 'World rules', rulesSub: 'Things that always hold in this world (up to 8)', rulePh: 'e.g. There are no guns or electricity', addRule: 'Add rule', narration: 'Narration format', narrationPh: 'How scenes and lines are written, e.g. describe the scene first, keep lines short and old-fashioned (optional)',
    save: 'Save', saving: 'Saving…', saved: 'Saved.', submit: 'Submit for review', unpublish: 'Make private', del: 'Delete', delAsk: 'Delete this world? Characters that used it will chat without a world.', cancel: 'Cancel',
    status: { PRIVATE: 'Private', PENDING: 'In review', PUBLISHED: 'Public', REJECTED: 'Rejected' }, rejectedWhy: (n) => `Reason: ${n}`, pendingNote: 'Our team is checking it. Once approved, other people can use this world too.', publicEditNote: 'Editing a public world sends it back to review.',
    required: 'Name (2+ characters), genre and place are required.', blockedReal: 'Names of real people or impersonation are not allowed.', blockedMinor: 'This can’t be saved because it suggests a minor.', limit: 'You can make up to 20 worlds.', fail: 'Something went wrong. Please try again.',
    by: (n) => `by ${n}`, usedBy: (n) => `${n} public character${n === 1 ? '' : 's'}`, notFound: 'World not found', notFoundBody: 'This world does not exist or is not available right now.', home: 'Home', report: 'Report', reportAlready: 'You already reported this world. Our team is reviewing it.', edit: 'Edit',
    userWorldTag: 'Creator', pickHint: 'You can also pick your own worlds and public creator worlds',
    market: 'World market', marketSub: 'Browse worlds made by creators and attach one to your character', seeAll: 'See all', searchPh: 'Search by world name, genre or setting', allGenres: 'All', sortNew: 'Newest', sortPopular: 'Popular', noResults: 'No worlds match. Try other words.', marketEmpty: 'No public worlds yet.',
    playWorld: 'Which world do you meet in?', playWorldSub: 'Put the same character into another world. It cannot be changed after the chat starts.', original: 'Original', inWorld: (n) => `World: ${n}`, changeByReset: 'Reset the chat to change the world.', more: 'More',
  },
  ja: {
    back: '戻る', myWorlds: 'マイ世界観', myWorldsSub: 'キャラクターが生きる舞台とルールを作ろう', newWorld: '新しい世界観', memberOnly: '世界観はログインした会員だけが作れます。', signIn: 'ログイン', creatorWorlds: 'クリエイターの世界観', creatorWorldsSub: 'ユーザーが作り、運営が確認しました',
    editTitle: '世界観を作る', cover: 'カバー画像', editSub: 'ここに書いた内容が、この世界観のキャラクターとの会話や動画の舞台になります。実在の人物や未成年は使えません。', name: '世界観の名前', namePh: '例: 青雲武林', genre: 'ジャンル', genrePh: '例: 武侠、学園ロマンス、サイバーパンク', tagline: 'ひとこと紹介', taglinePh: '例: 一振りの剣で天下を論ず', era: '時代', eraPh: '例: 架空の古代、2090年代の近未来',
    place: '場所・舞台', placePh: 'どんな場所か目に浮かぶように書いてください', groups: '国家・組織・学校', groupsSub: 'この世界の勢力や団体（最大8つ）', groupName: '名前', groupAbout: 'どんなところか', addGroup: '追加', remove: '削除',
    premise: 'いま起きていること', premisePh: 'この世界で今どんなことが起きていますか？（任意）', rules: '世界観のルール', rulesSub: 'この世界で常に守られること（最大8つ）', rulePh: '例: 銃と電気は存在しない', addRule: 'ルールを追加', narration: '出力形式', narrationPh: '地の文とセリフの形式。例: 情景描写を先に、セリフは短く古風に（任意）',
    save: '保存', saving: '保存中…', saved: '保存しました。', submit: '公開を申請', unpublish: '非公開に戻す', del: '削除', delAsk: 'この世界観を削除しますか？使っていたキャラクターは世界観なしで会話します。', cancel: 'キャンセル',
    status: { PRIVATE: '非公開', PENDING: '審査中', PUBLISHED: '公開中', REJECTED: '差し戻し' }, rejectedWhy: (n) => `理由: ${n}`, pendingNote: '運営が確認しています。承認されると他の人もこの世界観を使えます。', publicEditNote: '公開中の世界観を編集すると再審査になります。',
    required: '名前（2文字以上）、ジャンル、場所は必ず入力してください。', blockedReal: '実在の人物の名前やなりすましに見える表現は使えません。', blockedMinor: '未成年に見える表現があるため保存できません。', limit: '世界観は20個まで作れます。', fail: '処理できませんでした。しばらくしてからお試しください。',
    by: (n) => `作家 ${n}`, usedBy: (n) => `公開キャラクター ${n}人`, notFound: '世界観が見つかりません', notFoundBody: '存在しない世界観か、現在は表示できません。', home: 'ホームへ', report: '通報する', reportAlready: 'すでに通報済みです。運営が確認中です。', edit: '編集',
    userWorldTag: 'クリエイター', pickHint: '自分の世界観や公開されたクリエイターの世界観も選べます',
    market: '世界観マーケット', marketSub: 'クリエイターが作った世界観を見て、自分のキャラクターに付けてみよう', seeAll: 'すべて見る', searchPh: '世界観の名前・ジャンル・舞台で検索', allGenres: 'すべて', sortNew: '新着順', sortPopular: '人気順', noResults: '該当する世界観がありません。別の言葉で検索してください。', marketEmpty: 'まだ公開された世界観がありません。',
    playWorld: 'どの世界観で会いますか？', playWorldSub: '同じキャラクターを別の世界観に入れられます。会話を始めた後は変更できません。', original: '元の設定', inWorld: (n) => `世界観: ${n}`, changeByReset: '世界観を変えるにはチャットをリセットしてください。', more: 'もっと見る',
  },
  zh: {
    back: '返回', myWorlds: '我的世界观', myWorldsSub: '为角色打造生活的背景和规则', newWorld: '新建世界观', memberOnly: '只有登录的会员才能创建世界观。', signIn: '登录', creatorWorlds: '创作者世界观', creatorWorldsSub: '由用户创作，经运营团队审核',
    editTitle: '创建世界观', cover: '封面图', editSub: '这里写的内容会成为与该世界观角色聊天和生成视频时的背景。不能出现真实人物或未成年人。', name: '世界观名称', namePh: '例如：青云武林', genre: '类型', genrePh: '例如：武侠、校园恋爱、赛博朋克', tagline: '一句话简介', taglinePh: '例如：一剑论天下', era: '时代', eraPh: '例如：架空古代、2090 年代近未来',
    place: '地点 · 背景', placePh: '请把这个地方写得有画面感', groups: '国家 · 组织 · 学校', groupsSub: '这个世界里的势力或团体（最多 8 个）', groupName: '名称', groupAbout: '是什么样的地方', addGroup: '添加', remove: '删除',
    premise: '正在发生的故事', premisePh: '这个世界现在正在发生什么？（可选）', rules: '世界观规则', rulesSub: '这个世界里始终成立的事（最多 8 条）', rulePh: '例如：没有枪和电', addRule: '添加规则', narration: '输出方式', narrationPh: '叙述和台词的形式。例如：先写场景，台词简短古朴（可选）',
    save: '保存', saving: '保存中…', saved: '已保存。', submit: '申请公开', unpublish: '转为私密', del: '删除', delAsk: '要删除这个世界观吗？使用它的角色将在没有世界观的情况下聊天。', cancel: '取消',
    status: { PRIVATE: '私密', PENDING: '审核中', PUBLISHED: '已公开', REJECTED: '已驳回' }, rejectedWhy: (n) => `驳回原因：${n}`, pendingNote: '运营团队正在审核。通过后其他人也可以使用这个世界观。', publicEditNote: '修改已公开的世界观需要重新审核。',
    required: '名称（至少 2 个字）、类型和地点为必填。', blockedReal: '不能使用真实人物的名字或冒充他人的表述。', blockedMinor: '内容中有疑似未成年人的表述，无法保存。', limit: '最多可创建 20 个世界观。', fail: '处理失败，请稍后再试。',
    by: (n) => `作者 ${n}`, usedBy: (n) => `公开角色 ${n} 个`, notFound: '找不到这个世界观', notFoundBody: '世界观不存在，或暂时无法查看。', home: '回到首页', report: '举报', reportAlready: '你已举报过此世界观，正在审核中。', edit: '编辑',
    userWorldTag: '创作者', pickHint: '也可以选择自己的世界观和已公开的创作者世界观',
    market: '世界观市场', marketSub: '浏览创作者制作的世界观，并用到自己的角色上', seeAll: '查看全部', searchPh: '按世界观名称、类型、背景搜索', allGenres: '全部', sortNew: '最新', sortPopular: '热门', noResults: '没有找到相关世界观，换个词试试。', marketEmpty: '还没有公开的世界观。',
    playWorld: '在哪个世界观里相遇？', playWorldSub: '可以把同一个角色放进别的世界观。开始聊天后无法更改。', original: '原始设定', inWorld: (n) => `世界观：${n}`, changeByReset: '想更换世界观请重置聊天。', more: '更多',
  },
  ar: {
    back: 'رجوع', myWorlds: 'عوالمي', myWorldsSub: 'اصنع الخلفية والقواعد التي تعيش فيها شخصياتك', newWorld: 'عالم جديد', memberOnly: 'الأعضاء المسجّلون فقط يمكنهم إنشاء العوالم.', signIn: 'تسجيل الدخول', creatorWorlds: 'عوالم المبدعين', creatorWorldsSub: 'صنعها المستخدمون وراجعها فريقنا',
    editTitle: 'إنشاء عالم', cover: 'صورة الغلاف', editSub: 'ما تكتبه هنا يصبح خلفية المحادثات والفيديوهات مع شخصيات هذا العالم. لا يُسمح بأشخاص حقيقيين أو قاصرين.', name: 'اسم العالم', namePh: 'مثال: مملكة السحاب', genre: 'النوع', genrePh: 'مثال: فنون قتالية، رومانسية مدرسية، سايبربنك', tagline: 'وصف مختصر', taglinePh: 'مثال: سيف واحد في وجه العالم', era: 'العصر', eraPh: 'مثال: إمبراطورية قديمة خيالية، تسعينيات القرن الحادي والعشرين',
    place: 'المكان · الخلفية', placePh: 'صِف المكان بحيث يمكن تخيّله', groups: 'دول · منظمات · مدارس', groupsSub: 'قوى أو جماعات في هذا العالم (حتى 8)', groupName: 'الاسم', groupAbout: 'ما هي', addGroup: 'إضافة', remove: 'حذف',
    premise: 'ما يحدث الآن', premisePh: 'ماذا يجري في هذا العالم الآن؟ (اختياري)', rules: 'قواعد العالم', rulesSub: 'أمور ثابتة دائمًا في هذا العالم (حتى 8)', rulePh: 'مثال: لا توجد أسلحة نارية ولا كهرباء', addRule: 'إضافة قاعدة', narration: 'أسلوب السرد', narrationPh: 'كيف تُكتب المشاهد والحوار، مثال: وصف المشهد أولًا وحوار قصير بأسلوب قديم (اختياري)',
    save: 'حفظ', saving: 'جارٍ الحفظ…', saved: 'تم الحفظ.', submit: 'طلب النشر', unpublish: 'جعله خاصًا', del: 'حذف', delAsk: 'حذف هذا العالم؟ الشخصيات التي تستخدمه ستتحدث بلا عالم.', cancel: 'إلغاء',
    status: { PRIVATE: 'خاص', PENDING: 'قيد المراجعة', PUBLISHED: 'منشور', REJECTED: 'مرفوض' }, rejectedWhy: (n) => `السبب: ${n}`, pendingNote: 'فريقنا يراجعه. بعد الموافقة يمكن للآخرين استخدام هذا العالم.', publicEditNote: 'تعديل عالم منشور يعيده إلى المراجعة.',
    required: 'الاسم (حرفان على الأقل) والنوع والمكان مطلوبة.', blockedReal: 'لا يُسمح بأسماء أشخاص حقيقيين أو انتحال الشخصية.', blockedMinor: 'لا يمكن الحفظ لأن النص يوحي بقاصر.', limit: 'يمكنك إنشاء حتى 20 عالمًا.', fail: 'حدث خطأ. حاول مرة أخرى.',
    by: (n) => `المؤلف ${n}`, usedBy: (n) => `${n} شخصية منشورة`, notFound: 'العالم غير موجود', notFoundBody: 'هذا العالم غير موجود أو غير متاح الآن.', home: 'الرئيسية', report: 'إبلاغ', reportAlready: 'أبلغت عن هذا العالم مسبقًا، وهو قيد المراجعة.', edit: 'تعديل',
    userWorldTag: 'مبدع', pickHint: 'يمكنك أيضًا اختيار عوالمك وعوالم المبدعين المنشورة',
    market: 'سوق العوالم', marketSub: 'تصفّح العوالم التي صنعها المبدعون وأضف أحدها إلى شخصيتك', seeAll: 'عرض الكل', searchPh: 'ابحث باسم العالم أو النوع أو الخلفية', allGenres: 'الكل', sortNew: 'الأحدث', sortPopular: 'الأكثر رواجًا', noResults: 'لا توجد عوالم مطابقة. جرّب كلمات أخرى.', marketEmpty: 'لا توجد عوالم منشورة بعد.',
    playWorld: 'في أي عالم تلتقيان؟', playWorldSub: 'يمكنك وضع الشخصية نفسها في عالم آخر. لا يمكن التغيير بعد بدء المحادثة.', original: 'الإعداد الأصلي', inWorld: (n) => `العالم: ${n}`, changeByReset: 'أعد ضبط المحادثة لتغيير العالم.', more: 'المزيد',
  },
};
