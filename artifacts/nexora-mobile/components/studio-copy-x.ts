import type { AppLocale } from '@/contexts/LocaleContext';

/** Creator Studio 확장 문구: 미리보기 대화 · 등장인물 · 에피소드 · 이야기 표지 · 순서. 5개 언어. */
export type StudioCopyX = {
  preview: { open: string; title: string; sub: string; ph: string; send: string; reset: string; openChat: string; full: string; ended: string; close: string; story: string; need: string };
  cast: { title: string; sub: string; add: string; name: string; role: string; rolePh: string; personality: string; speech: string; up: string; down: string; remove: string };
  ep: { mode: string; modeHint: string; end: string; none: string; turns: string; variable: string; keyword: string; count: string; noVars: string; episode: (n: number) => string; next: string; locked: string; done: string; endedNote: string; branches: string; branchHint: string; always: string; addBranch: string; to: string; ending: string; flow: string; linear: string };
  choices: { label: string; hint: string };
  cover: { title: string; ph: string };
  order: { up: string; down: string };
};

const ko: StudioCopyX = {
  preview: { open: '미리보기', title: '미리보기 대화', sub: '저장하지 않은 지금 설정으로 대화해 봐요. 기록은 남지 않고, AI 작가 하루 사용량에 포함돼요.', ph: '말을 걸어 보세요', send: '보내기', reset: '처음부터', openChat: '저장하고 실제 대화로 열기', full: '미리보기는 여기까지예요. 처음부터 다시 해 보세요.', ended: '이번 화가 끝났어요', close: '닫기', story: '이야기', need: '이름·나이·성격을 먼저 채워 주세요.' },
  cast: { title: '등장인물', sub: '주인공 말고도 장면에 함께 나오는 인물이에요 (최대 3명, 19세 이상). 위에 있을수록 자주 나와요.', add: '등장인물 추가', name: '이름', role: '관계 · 역할', rolePh: '예: 주인공의 소꿉친구, 나를 경계함', personality: '성격', speech: '말투 (선택)', up: '위로', down: '아래로', remove: '삭제' },
  ep: { mode: '에피소드 방식', modeHint: '켜면 스토리를 1화부터 순서대로 열어요. 앞 화가 끝나야 다음 화를 할 수 있어요.', end: '이번 화가 끝나는 조건', none: '없음', turns: '대화 수', variable: '변수 값', keyword: '키워드', count: '내 메시지 수', noVars: '전문가 모드에서 상태창 변수를 먼저 만들어 주세요.', episode: (n) => `${n}화`, next: '다음 화 시작', locked: '앞 화를 끝내면 열려요', done: '완료', endedNote: '이번 화가 끝났어요. 다음 화로 넘어갈까요?' , branches: '다음 화 갈래', branchHint: '위에서부터 조건이 맞는 첫 갈래로 가요. 갈래가 없으면 목록의 다음 화, 맞는 갈래가 없으면 엔딩이에요.', always: '그 외', addBranch: '갈래 추가', to: '다음 화', ending: '엔딩', flow: '이야기 흐름', linear: '다음 화' },
  choices: { label: '게임형 선택지', hint: '답장 끝에 내가 고를 수 있는 선택지 2~3개가 버튼으로 나와요.' },
  cover: { title: '표지 이미지', ph: '표지 장면을 설명해 주세요\n예: 비 오는 밤, 불 켜진 작은 카페 창가' },
  order: { up: '위로', down: '아래로' },
};

const en: StudioCopyX = {
  preview: { open: 'Preview', title: 'Preview chat', sub: 'Chat with your current, unsaved settings. Nothing is kept, and it counts toward the daily AI writer limit.', ph: 'Say something', send: 'Send', reset: 'Restart', openChat: 'Save and open the real chat', full: 'That is the end of the preview. Restart to try again.', ended: 'This episode has ended', close: 'Close', story: 'Story', need: 'Fill in the name, age and personality first.' },
  cast: { title: 'Supporting cast', sub: 'Other people who appear in scenes (up to 3, age 19+). Higher in the list means they appear more.', add: 'Add a cast member', name: 'Name', role: 'Relationship · role', rolePh: 'e.g. childhood friend of the lead, wary of me', personality: 'Personality', speech: 'Speech style (optional)', up: 'Move up', down: 'Move down', remove: 'Remove' },
  ep: { mode: 'Episodes', modeHint: 'Stories unlock in order from episode 1. Finish one to open the next.', end: 'This episode ends when', none: 'None', turns: 'Message count', variable: 'Variable value', keyword: 'Keyword', count: 'My messages', noVars: 'Create a status variable in Pro mode first.', episode: (n) => `Ep. ${n}`, next: 'Start next episode', locked: 'Finish the previous episode to unlock', done: 'Done', endedNote: 'This episode has ended. Move on to the next one?' , branches: 'Next episode branches', branchHint: 'The first branch whose condition holds wins. No branches means the next story in the list; branches with none matching means an ending.', always: 'Otherwise', addBranch: 'Add branch', to: 'Next', ending: 'Ending', flow: 'Story flow', linear: 'Next' },
  choices: { label: 'Game-style choices', hint: 'Each reply ends with 2–3 options shown as buttons.' },
  cover: { title: 'Cover image', ph: 'Describe the cover scene\ne.g. a rainy night, the lit window of a small café' },
  order: { up: 'Move up', down: 'Move down' },
};

const ja: StudioCopyX = {
  preview: { open: 'プレビュー', title: 'プレビュー会話', sub: '保存前の今の設定で話してみましょう。記録は残らず、AI作家の1日の利用回数に含まれます。', ph: '話しかけてみてください', send: '送信', reset: '最初から', openChat: '保存して本番の会話を開く', full: 'プレビューはここまでです。最初からやり直してください。', ended: 'この話は終わりました', close: '閉じる', story: 'ストーリー', need: '名前・年齢・性格を先に入力してください。' },
  cast: { title: '登場人物', sub: '主人公以外に場面に出てくる人物です（最大3人、19歳以上）。上にいるほどよく登場します。', add: '登場人物を追加', name: '名前', role: '関係・役割', rolePh: '例：主人公の幼なじみ、私を警戒している', personality: '性格', speech: '口調（任意）', up: '上へ', down: '下へ', remove: '削除' },
  ep: { mode: 'エピソード形式', modeHint: 'オンにすると1話から順番に開きます。前の話が終わると次の話ができます。', end: 'この話が終わる条件', none: 'なし', turns: '会話数', variable: '変数の値', keyword: 'キーワード', count: '自分のメッセージ数', noVars: 'プロモードで先にステータス変数を作ってください。', episode: (n) => `第${n}話`, next: '次の話を始める', locked: '前の話を終えると開きます', done: '完了', endedNote: 'この話は終わりました。次の話に進みますか？' , branches: '次の話の分岐', branchHint: '上から条件に合う最初の分岐へ進みます。分岐がなければ次の話、合う分岐がなければエンディングです。', always: 'それ以外', addBranch: '分岐を追加', to: '次の話', ending: 'エンディング', flow: 'ストーリーの流れ', linear: '次の話' },
  choices: { label: 'ゲーム風の選択肢', hint: '返信の最後に選べる選択肢が2〜3個ボタンで表示されます。' },
  cover: { title: '表紙画像', ph: '表紙の場面を説明してください\n例：雨の夜、明かりのついた小さなカフェの窓辺' },
  order: { up: '上へ', down: '下へ' },
};

const zh: StudioCopyX = {
  preview: { open: '预览', title: '预览对话', sub: '用当前未保存的设定试聊。不会留下记录，计入 AI 作家每日使用次数。', ph: '说点什么吧', send: '发送', reset: '重新开始', openChat: '保存并打开正式对话', full: '预览到此为止，请重新开始。', ended: '本集已结束', close: '关闭', story: '故事', need: '请先填写名字、年龄和性格。' },
  cast: { title: '登场人物', sub: '除主角外在场景中出现的人物（最多 3 人，19 岁以上）。越靠前出场越多。', add: '添加登场人物', name: '名字', role: '关系 · 角色', rolePh: '例如：主角的青梅竹马，对我有戒心', personality: '性格', speech: '语气（可选）', up: '上移', down: '下移', remove: '删除' },
  ep: { mode: '分集模式', modeHint: '开启后从第 1 集按顺序解锁，上一集结束后才能开始下一集。', end: '本集结束条件', none: '无', turns: '对话数', variable: '变量值', keyword: '关键词', count: '我的消息数', noVars: '请先在专业模式中创建状态变量。', episode: (n) => `第${n}集`, next: '开始下一集', locked: '完成上一集后解锁', done: '已完成', endedNote: '本集已结束，要进入下一集吗？' , branches: '下一集分支', branchHint: '从上往下走第一个满足条件的分支。没有分支就进入列表中的下一集，有分支但都不满足就是结局。', always: '其他情况', addBranch: '添加分支', to: '下一集', ending: '结局', flow: '故事流程', linear: '下一集' },
  choices: { label: '游戏式选项', hint: '每条回复结尾会出现 2~3 个可选按钮。' },
  cover: { title: '封面图片', ph: '描述封面场景\n例如：雨夜，亮着灯的小咖啡馆窗边' },
  order: { up: '上移', down: '下移' },
};

const ar: StudioCopyX = {
  preview: { open: 'معاينة', title: 'محادثة تجريبية', sub: 'تحدث بالإعدادات الحالية غير المحفوظة. لا يُحفظ شيء، وتُحتسب ضمن الحد اليومي للكاتب الذكي.', ph: 'قل شيئًا', send: 'إرسال', reset: 'من البداية', openChat: 'احفظ وافتح المحادثة الحقيقية', full: 'انتهت المعاينة. ابدأ من جديد للمحاولة مرة أخرى.', ended: 'انتهت هذه الحلقة', close: 'إغلاق', story: 'القصة', need: 'املأ الاسم والعمر والشخصية أولًا.' },
  cast: { title: 'الشخصيات المساندة', sub: 'أشخاص آخرون يظهرون في المشاهد (حتى 3، بعمر 19+). الأعلى في القائمة يظهر أكثر.', add: 'إضافة شخصية', name: 'الاسم', role: 'العلاقة · الدور', rolePh: 'مثال: صديق طفولة البطل، يحذر مني', personality: 'الشخصية', speech: 'أسلوب الكلام (اختياري)', up: 'لأعلى', down: 'لأسفل', remove: 'حذف' },
  ep: { mode: 'نظام الحلقات', modeHint: 'تُفتح القصص بالترتيب من الحلقة 1. أنهِ حلقة لتُفتح التالية.', end: 'تنتهي هذه الحلقة عند', none: 'لا شيء', turns: 'عدد الرسائل', variable: 'قيمة متغير', keyword: 'كلمة مفتاحية', count: 'رسائلي', noVars: 'أنشئ متغير حالة في الوضع الاحترافي أولًا.', episode: (n) => `الحلقة ${n}`, next: 'ابدأ الحلقة التالية', locked: 'أنهِ الحلقة السابقة لفتحها', done: 'مكتملة', endedNote: 'انتهت هذه الحلقة. هل تنتقل إلى التالية؟' , branches: 'فروع الحلقة التالية', branchHint: 'يُختار أول فرع يتحقق شرطه. بلا فروع تُفتح القصة التالية، ومع فروع لا يتحقق أي منها تكون النهاية.', always: 'غير ذلك', addBranch: 'إضافة فرع', to: 'التالية', ending: 'نهاية', flow: 'مسار القصة', linear: 'التالية' },
  choices: { label: 'خيارات بأسلوب الألعاب', hint: 'ينتهي كل رد بخيارين أو ثلاثة كأزرار.' },
  cover: { title: 'صورة الغلاف', ph: 'صف مشهد الغلاف\nمثال: ليلة ممطرة، نافذة مقهى صغير مضاءة' },
  order: { up: 'لأعلى', down: 'لأسفل' },
};

export const STUDIO_COPY_X: Record<AppLocale, StudioCopyX> = { ko, en, ja, zh, ar };
