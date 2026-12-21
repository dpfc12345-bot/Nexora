/** 작가 페이지·팔로우 화면 문구 (5개 언어) */
export interface AuthorCopy {
  back: string; author: string; followers: (n: number) => string; follow: string; following: string; edit: string;
  characters: string; videos: string; worlds: string; noCharacters: string; mature: string; notFound: string; notFoundBody: string; home: string;
  signInToFollow: string; signIn: string; fail: string; hidden: string;
  // 내 작가 프로필
  myTitle: string; mySub: string; myCreate: string; myOpen: string; myGuest: string;
  editTitle: string; editSub: string; name: string; namePh: string; bio: string; bioPh: string; save: string; saving: string;
  nameShort: string; blockedReal: string; blockedMinor: string; by: (n: string) => string;
}

export const AUTHOR_COPY: Record<'ko' | 'en' | 'ja' | 'zh' | 'ar', AuthorCopy> = {
  ko: {
    back: '뒤로', author: '작가', followers: (n) => `팔로워 ${n.toLocaleString()}`, follow: '팔로우', following: '팔로잉', edit: '프로필 수정',
    characters: '공개한 캐릭터', videos: '공개한 영상', worlds: '공개한 세계관', noCharacters: '아직 공개한 캐릭터가 없어요.', mature: '19+', notFound: '작가를 찾을 수 없어요', notFoundBody: '없는 페이지이거나 지금은 볼 수 없어요.', home: '홈으로',
    signInToFollow: '팔로우하려면 로그인해 주세요.', signIn: '로그인', fail: '처리하지 못했어요. 잠시 후 다시 시도해 주세요.', hidden: '운영팀이 이 작가 페이지를 숨겼어요. 다른 사람에게는 보이지 않아요.',
    myTitle: '내 작가 페이지', mySub: '작가 이름을 정하면 내 공개 캐릭터가 한곳에 모이고, 팔로워가 생겨요.', myCreate: '작가 페이지 만들기', myOpen: '내 작가 페이지 보기', myGuest: '작가 페이지는 로그인한 회원만 만들 수 있어요.',
    editTitle: '작가 프로필', editSub: '작가 이름과 소개는 모두에게 보여요. 실제 인물의 이름은 쓸 수 없어요.', name: '작가 이름', namePh: '예: 달빛작가', bio: '한 줄 소개', bioPh: '어떤 이야기를 만드는지 적어 주세요 (선택)', save: '저장', saving: '저장 중…',
    nameShort: '작가 이름은 2자 이상이어야 해요.', blockedReal: '실제 인물의 이름이나 사칭으로 보이는 표현은 쓸 수 없어요.', blockedMinor: '미성년자로 보이는 표현이 있어 저장할 수 없어요.', by: (n) => `작가 ${n}`,
  },
  en: {
    back: 'Back', author: 'Author', followers: (n) => `${n.toLocaleString()} follower${n === 1 ? '' : 's'}`, follow: 'Follow', following: 'Following', edit: 'Edit profile',
    characters: 'Public characters', videos: 'Public videos', worlds: 'Public worlds', noCharacters: 'No public characters yet.', mature: '19+', notFound: 'Author not found', notFoundBody: 'This page does not exist or is not available right now.', home: 'Home',
    signInToFollow: 'Sign in to follow authors.', signIn: 'Sign in', fail: 'Something went wrong. Please try again.', hidden: 'Our team has hidden this author page. Other people cannot see it.',
    myTitle: 'My author page', mySub: 'Pick an author name to gather your public characters in one place and gain followers.', myCreate: 'Create author page', myOpen: 'View my author page', myGuest: 'Only signed-in members can create an author page.',
    editTitle: 'Author profile', editSub: 'Your author name and bio are public. Real people’s names are not allowed.', name: 'Author name', namePh: 'e.g. Moonlight', bio: 'Short bio', bioPh: 'What kind of stories do you make? (optional)', save: 'Save', saving: 'Saving…',
    nameShort: 'The author name needs at least 2 characters.', blockedReal: 'Names of real people or impersonation are not allowed.', blockedMinor: 'This can’t be saved because it suggests a minor.', by: (n) => `by ${n}`,
  },
  ja: {
    back: '戻る', author: '作家', followers: (n) => `フォロワー ${n.toLocaleString()}`, follow: 'フォロー', following: 'フォロー中', edit: 'プロフィール編集',
    characters: '公開キャラクター', videos: '公開した動画', worlds: '公開した世界観', noCharacters: 'まだ公開キャラクターがありません。', mature: '19+', notFound: '作家が見つかりません', notFoundBody: '存在しないページか、現在は表示できません。', home: 'ホームへ',
    signInToFollow: 'フォローするにはログインしてください。', signIn: 'ログイン', fail: '処理できませんでした。しばらくしてからお試しください。', hidden: '運営がこの作家ページを非表示にしました。他の人には表示されません。',
    myTitle: 'マイ作家ページ', mySub: '作家名を決めると、公開キャラクターが一か所にまとまり、フォロワーができます。', myCreate: '作家ページを作る', myOpen: 'マイ作家ページを見る', myGuest: '作家ページはログインした会員だけが作れます。',
    editTitle: '作家プロフィール', editSub: '作家名と紹介は全員に公開されます。実在の人物の名前は使えません。', name: '作家名', namePh: '例: 月明かり', bio: 'ひとこと紹介', bioPh: 'どんな物語を作っていますか？（任意）', save: '保存', saving: '保存中…',
    nameShort: '作家名は2文字以上にしてください。', blockedReal: '実在の人物の名前やなりすましに見える表現は使えません。', blockedMinor: '未成年に見える表現があるため保存できません。', by: (n) => `作家 ${n}`,
  },
  zh: {
    back: '返回', author: '作者', followers: (n) => `粉丝 ${n.toLocaleString()}`, follow: '关注', following: '已关注', edit: '编辑资料',
    characters: '公开的角色', videos: '公开的视频', worlds: '公开的世界观', noCharacters: '还没有公开的角色。', mature: '19+', notFound: '找不到这位作者', notFoundBody: '页面不存在，或暂时无法查看。', home: '回到首页',
    signInToFollow: '登录后才能关注作者。', signIn: '登录', fail: '处理失败，请稍后再试。', hidden: '运营团队已隐藏此作者页面，其他人无法看到。',
    myTitle: '我的作者页面', mySub: '设置作者名后，你公开的角色会集中展示，并可以获得粉丝。', myCreate: '创建作者页面', myOpen: '查看我的作者页面', myGuest: '只有登录的会员才能创建作者页面。',
    editTitle: '作者资料', editSub: '作者名和简介对所有人可见。不能使用真实人物的名字。', name: '作者名', namePh: '例如：月光', bio: '一句话简介', bioPh: '你创作什么样的故事？（可选）', save: '保存', saving: '保存中…',
    nameShort: '作者名至少需要 2 个字。', blockedReal: '不能使用真实人物的名字或冒充他人的表述。', blockedMinor: '内容中有疑似未成年人的表述，无法保存。', by: (n) => `作者 ${n}`,
  },
  ar: {
    back: 'رجوع', author: 'المؤلف', followers: (n) => `${n.toLocaleString()} متابع`, follow: 'متابعة', following: 'تتابعه', edit: 'تعديل الملف',
    characters: 'الشخصيات المنشورة', videos: 'الفيديوهات المنشورة', worlds: 'العوالم المنشورة', noCharacters: 'لا توجد شخصيات منشورة بعد.', mature: '19+', notFound: 'المؤلف غير موجود', notFoundBody: 'هذه الصفحة غير موجودة أو غير متاحة الآن.', home: 'الرئيسية',
    signInToFollow: 'سجّل الدخول لمتابعة المؤلفين.', signIn: 'تسجيل الدخول', fail: 'حدث خطأ. حاول مرة أخرى.', hidden: 'أخفى فريقنا صفحة المؤلف هذه. لا يراها الآخرون.',
    myTitle: 'صفحة المؤلف الخاصة بي', mySub: 'اختر اسم مؤلف لتجمع شخصياتك المنشورة في مكان واحد وتحصل على متابعين.', myCreate: 'إنشاء صفحة مؤلف', myOpen: 'عرض صفحتي', myGuest: 'الأعضاء المسجّلون فقط يمكنهم إنشاء صفحة مؤلف.',
    editTitle: 'ملف المؤلف', editSub: 'اسم المؤلف والنبذة ظاهران للجميع. لا يُسمح بأسماء أشخاص حقيقيين.', name: 'اسم المؤلف', namePh: 'مثال: ضوء القمر', bio: 'نبذة قصيرة', bioPh: 'ما نوع القصص التي تصنعها؟ (اختياري)', save: 'حفظ', saving: 'جارٍ الحفظ…',
    nameShort: 'اسم المؤلف يحتاج حرفين على الأقل.', blockedReal: 'لا يُسمح بأسماء أشخاص حقيقيين أو انتحال الشخصية.', blockedMinor: 'لا يمكن الحفظ لأن النص يوحي بقاصر.', by: (n) => `المؤلف ${n}`,
  },
};
