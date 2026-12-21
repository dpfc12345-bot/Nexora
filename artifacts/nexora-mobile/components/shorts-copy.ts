import type { CreatorReportReason, ShortStatus } from '@nexora/shared';

/** 숏츠 피드·공개 게재 화면 문구 (5개 언어) */
export interface ShortsCopy {
  tabShorts: string; tabMine: string; empty: string; emptyBody: string; error: string; retry: string;
  views: (n: number) => string; by: (n: string) => string; withCharacter: (n: string) => string; soundOn: string; soundOff: string; more: string;
  report: string; reportSub: string; reasonQ: string; detailsPh: string; send: string; thanks: string; already: string; fail: string; close: string; signInFirst: string;
  like: string; unlike: string;
  reasons: Record<CreatorReportReason, string>;
  // 공개 게재
  publish: string; publishTitle: string; publishSub: string; titleLabel: string; titlePh: string; captionLabel: string; captionPh: string; submit: string; submitting: string;
  status: Record<ShortStatus, string>; unpublish: string; unpublishAsk: string; resubmit: string; rejectedWhy: (n: string) => string;
  memberOnly: string; signIn: string; titleShort: string; blockedReal: string; blockedMinor: string; notStored: string; notAllowed: string; alreadySubmitted: string; submitted: string;
  publishSubNow: string; publishedNow: string;
}

export const SHORTS_COPY: Record<'ko' | 'en' | 'ja' | 'zh' | 'ar', ShortsCopy> = {
  ko: {
    tabShorts: '숏츠', tabMine: '내 영상', empty: '아직 공개된 영상이 없어요', emptyBody: '내 영상을 공개하면 여기에 올라와요. 운영팀 확인 뒤에 보여요.', error: '숏츠를 불러오지 못했어요', retry: '다시 시도',
    views: (n) => `조회 ${n.toLocaleString()}`, by: (n) => `작가 ${n}`, withCharacter: (n) => `${n}`, soundOn: '소리 켜기', soundOff: '소리 끄기', more: '더 보기',
    report: '신고하기', reportSub: '운영팀이 확인해요. 신고한 사실은 상대에게 알리지 않아요.', reasonQ: '어떤 문제인가요?', detailsPh: '자세한 내용 (선택)', send: '신고 보내기', thanks: '신고가 접수됐어요. 운영팀이 확인할게요.', already: '이미 신고한 영상이에요. 운영팀이 확인 중이에요.', fail: '처리하지 못했어요. 잠시 후 다시 시도해 주세요.', close: '닫기', signInFirst: '먼저 로그인하거나 체험을 시작해 주세요.',
    like: '좋아요', unlike: '좋아요 취소',
    reasons: { minor: '미성년자로 보여요', real_person: '실존 인물 · 딥페이크', sexual_violence: '성적 폭력 · 착취', hate: '혐오 · 차별', copyright: '저작권 침해', spam: '스팸 · 광고', other: '기타' },
    publish: '공개하기', publishTitle: '숏츠로 공개하기', publishSub: '운영팀이 확인한 뒤 숏츠에 올라가요. 실제 인물이나 미성년자로 보이는 영상은 공개할 수 없어요.', titleLabel: '제목', titlePh: '예: 비 오는 날의 고백', captionLabel: '설명 (선택)', captionPh: '한두 줄로 소개해 주세요', submit: '공개 신청', submitting: '신청 중…',
    status: { PENDING: '심사 중', PUBLISHED: '공개 중', REJECTED: '반려됨' }, unpublish: '내리기', unpublishAsk: '숏츠에서 내릴까요? 조회수도 함께 지워져요.', resubmit: '고쳐서 다시 신청', rejectedWhy: (n) => `반려 사유: ${n}`,
    memberOnly: '영상 공개는 로그인한 회원만 할 수 있어요.', signIn: '로그인', titleShort: '제목은 2자 이상이어야 해요.', blockedReal: '제목이나 설명에 실제 인물의 이름을 쓸 수 없어요.', blockedMinor: '미성년자로 보이는 표현이 있어 공개할 수 없어요.', notStored: '이 영상은 더 이상 공개할 수 없어요. (오래된 영상)', notAllowed: '이 캐릭터를 만든 작가가 영상 공개를 허용하지 않았어요.', alreadySubmitted: '이미 공개 신청한 영상이에요.', submitted: '공개 신청했어요. 운영팀 확인 뒤 숏츠에 올라가요.', publishSubNow: '숏츠에 바로 올라가요. 실제 인물이나 미성년자로 보이는 영상은 공개할 수 없어요.', publishedNow: '숏츠에 올렸어요.',
  },
  en: {
    tabShorts: 'Shorts', tabMine: 'My videos', empty: 'No public videos yet', emptyBody: 'Publish one of your videos and it will show here after our team checks it.', error: 'Shorts could not load', retry: 'Try again',
    views: (n) => `${n.toLocaleString()} view${n === 1 ? '' : 's'}`, by: (n) => `by ${n}`, withCharacter: (n) => `${n}`, soundOn: 'Sound on', soundOff: 'Sound off', more: 'More',
    report: 'Report', reportSub: 'Our team will review it. The uploader is not told who reported.', reasonQ: 'What is the problem?', detailsPh: 'Details (optional)', send: 'Send report', thanks: 'Report received. Our team will review it.', already: 'You already reported this video. Our team is reviewing it.', fail: 'Something went wrong. Please try again.', close: 'Close', signInFirst: 'Sign in or start a preview first.',
    like: 'Like', unlike: 'Unlike',
    reasons: { minor: 'Looks underage', real_person: 'Real person · deepfake', sexual_violence: 'Sexual violence · exploitation', hate: 'Hate · discrimination', copyright: 'Copyright', spam: 'Spam · ads', other: 'Other' },
    publish: 'Publish', publishTitle: 'Publish to Shorts', publishSub: 'It appears in Shorts after our team checks it. Videos that look like real people or minors cannot be published.', titleLabel: 'Title', titlePh: 'e.g. A confession in the rain', captionLabel: 'Description (optional)', captionPh: 'Introduce it in a line or two', submit: 'Submit', submitting: 'Submitting…',
    status: { PENDING: 'In review', PUBLISHED: 'Public', REJECTED: 'Rejected' }, unpublish: 'Take down', unpublishAsk: 'Take this down from Shorts? Its view count is removed too.', resubmit: 'Edit and resubmit', rejectedWhy: (n) => `Reason: ${n}`,
    memberOnly: 'Only signed-in members can publish videos.', signIn: 'Sign in', titleShort: 'The title needs at least 2 characters.', blockedReal: 'Titles and descriptions cannot name real people.', blockedMinor: 'This can’t be published because the text suggests a minor.', notStored: 'This video can no longer be published. (Too old)', notAllowed: 'The creator of this character does not allow public videos.', alreadySubmitted: 'This video was already submitted.', submitted: 'Submitted. It will appear in Shorts after review.', publishSubNow: 'It goes to Shorts right away. Videos that look like real people or minors cannot be published.', publishedNow: 'Published to Shorts.',
  },
  ja: {
    tabShorts: 'ショート', tabMine: 'マイ動画', empty: 'まだ公開された動画がありません', emptyBody: '自分の動画を公開すると、運営の確認後にここへ表示されます。', error: 'ショートを読み込めませんでした', retry: '再試行',
    views: (n) => `視聴 ${n.toLocaleString()}`, by: (n) => `作家 ${n}`, withCharacter: (n) => `${n}`, soundOn: '音をオン', soundOff: '音をオフ', more: 'その他',
    report: '通報する', reportSub: '運営が確認します。通報したことは相手に知らされません。', reasonQ: 'どんな問題ですか？', detailsPh: '詳しい内容（任意）', send: '通報を送る', thanks: '通報を受け付けました。運営が確認します。', already: 'すでに通報済みです。運営が確認中です。', fail: '処理できませんでした。しばらくしてからお試しください。', close: '閉じる', signInFirst: '先にログインするか、体験を始めてください。',
    like: 'いいね', unlike: 'いいねを取り消す',
    reasons: { minor: '未成年に見える', real_person: '実在の人物・ディープフェイク', sexual_violence: '性的暴力・搾取', hate: '差別・ヘイト', copyright: '著作権侵害', spam: 'スパム・広告', other: 'その他' },
    publish: '公開する', publishTitle: 'ショートに公開', publishSub: '運営の確認後にショートへ掲載されます。実在の人物や未成年に見える動画は公開できません。', titleLabel: 'タイトル', titlePh: '例: 雨の日の告白', captionLabel: '説明（任意）', captionPh: '一、二行で紹介してください', submit: '公開を申請', submitting: '申請中…',
    status: { PENDING: '審査中', PUBLISHED: '公開中', REJECTED: '差し戻し' }, unpublish: '取り下げる', unpublishAsk: 'ショートから取り下げますか？視聴数も削除されます。', resubmit: '修正して再申請', rejectedWhy: (n) => `理由: ${n}`,
    memberOnly: '動画の公開はログインした会員だけができます。', signIn: 'ログイン', titleShort: 'タイトルは2文字以上にしてください。', blockedReal: 'タイトルや説明に実在の人物の名前は使えません。', blockedMinor: '未成年に見える表現があるため公開できません。', notStored: 'この動画はもう公開できません。（古い動画）', notAllowed: 'このキャラクターの作者は動画の公開を許可していません。', alreadySubmitted: 'すでに公開申請済みの動画です。', submitted: '申請しました。確認後にショートへ掲載されます。', publishSubNow: 'すぐにショートへ掲載されます。実在の人物や未成年に見える動画は公開できません。', publishedNow: 'ショートに公開しました。',
  },
  zh: {
    tabShorts: '短视频', tabMine: '我的视频', empty: '还没有公开的视频', emptyBody: '公开你的视频后，经运营团队审核就会显示在这里。', error: '短视频加载失败', retry: '重试',
    views: (n) => `观看 ${n.toLocaleString()}`, by: (n) => `作者 ${n}`, withCharacter: (n) => `${n}`, soundOn: '打开声音', soundOff: '关闭声音', more: '更多',
    report: '举报', reportSub: '运营团队会审核，不会告知对方是谁举报的。', reasonQ: '是什么问题？', detailsPh: '详细说明（可选）', send: '提交举报', thanks: '举报已提交，运营团队会审核。', already: '你已举报过此视频，正在审核中。', fail: '处理失败，请稍后再试。', close: '关闭', signInFirst: '请先登录或开始体验。',
    like: '点赞', unlike: '取消点赞',
    reasons: { minor: '看起来未成年', real_person: '真实人物 · 深度伪造', sexual_violence: '性暴力 · 剥削', hate: '仇恨 · 歧视', copyright: '侵犯版权', spam: '垃圾信息 · 广告', other: '其他' },
    publish: '公开', publishTitle: '公开到短视频', publishSub: '经运营团队审核后会显示在短视频中。看起来像真实人物或未成年人的视频不能公开。', titleLabel: '标题', titlePh: '例如：雨天的告白', captionLabel: '说明（可选）', captionPh: '用一两句话介绍一下', submit: '申请公开', submitting: '提交中…',
    status: { PENDING: '审核中', PUBLISHED: '已公开', REJECTED: '已驳回' }, unpublish: '下架', unpublishAsk: '要从短视频下架吗？观看数也会一并删除。', resubmit: '修改后重新申请', rejectedWhy: (n) => `驳回原因：${n}`,
    memberOnly: '只有登录的会员才能公开视频。', signIn: '登录', titleShort: '标题至少需要 2 个字。', blockedReal: '标题和说明中不能出现真实人物的名字。', blockedMinor: '内容中有疑似未成年人的表述，无法公开。', notStored: '这个视频已无法公开。（视频太旧）', notAllowed: '这个角色的作者不允许公开视频。', alreadySubmitted: '这个视频已经申请过公开。', submitted: '已提交申请，审核后会显示在短视频中。', publishSubNow: '会立即显示在短视频中。看起来像真实人物或未成年人的视频不能公开。', publishedNow: '已发布到短视频。',
  },
  ar: {
    tabShorts: 'مقاطع قصيرة', tabMine: 'فيديوهاتي', empty: 'لا توجد فيديوهات منشورة بعد', emptyBody: 'انشر أحد فيديوهاتك وسيظهر هنا بعد مراجعة فريقنا.', error: 'تعذّر تحميل المقاطع', retry: 'إعادة المحاولة',
    views: (n) => `${n.toLocaleString()} مشاهدة`, by: (n) => `المؤلف ${n}`, withCharacter: (n) => `${n}`, soundOn: 'تشغيل الصوت', soundOff: 'كتم الصوت', more: 'المزيد',
    report: 'إبلاغ', reportSub: 'سيراجعه فريقنا ولن يُعرف من أبلغ.', reasonQ: 'ما المشكلة؟', detailsPh: 'تفاصيل (اختياري)', send: 'إرسال البلاغ', thanks: 'تم استلام البلاغ وسيراجعه فريقنا.', already: 'أبلغت عن هذا الفيديو مسبقًا، وهو قيد المراجعة.', fail: 'حدث خطأ. حاول مرة أخرى.', close: 'إغلاق', signInFirst: 'سجّل الدخول أو ابدأ المعاينة أولًا.',
    like: 'إعجاب', unlike: 'إلغاء الإعجاب',
    reasons: { minor: 'يبدو قاصرًا', real_person: 'شخص حقيقي · تزييف عميق', sexual_violence: 'عنف أو استغلال جنسي', hate: 'كراهية · تمييز', copyright: 'حقوق النشر', spam: 'رسائل مزعجة · إعلانات', other: 'أخرى' },
    publish: 'نشر', publishTitle: 'النشر في المقاطع القصيرة', publishSub: 'يظهر في المقاطع بعد مراجعة فريقنا. لا يمكن نشر فيديوهات تبدو لأشخاص حقيقيين أو قاصرين.', titleLabel: 'العنوان', titlePh: 'مثال: اعتراف تحت المطر', captionLabel: 'الوصف (اختياري)', captionPh: 'عرّف به في سطر أو سطرين', submit: 'طلب النشر', submitting: 'جارٍ الإرسال…',
    status: { PENDING: 'قيد المراجعة', PUBLISHED: 'منشور', REJECTED: 'مرفوض' }, unpublish: 'إزالة', unpublishAsk: 'إزالة هذا من المقاطع؟ سيُحذف عدد المشاهدات أيضًا.', resubmit: 'عدّل وأعد الإرسال', rejectedWhy: (n) => `السبب: ${n}`,
    memberOnly: 'الأعضاء المسجّلون فقط يمكنهم نشر الفيديوهات.', signIn: 'تسجيل الدخول', titleShort: 'العنوان يحتاج حرفين على الأقل.', blockedReal: 'لا يمكن ذكر أسماء أشخاص حقيقيين في العنوان أو الوصف.', blockedMinor: 'لا يمكن النشر لأن النص يوحي بقاصر.', notStored: 'لم يعد بالإمكان نشر هذا الفيديو. (قديم)', notAllowed: 'صاحب هذه الشخصية لا يسمح بالفيديوهات العامة.', alreadySubmitted: 'تم إرسال هذا الفيديو مسبقًا.', submitted: 'تم الإرسال. سيظهر في المقاطع بعد المراجعة.', publishSubNow: 'يُنشر في المقاطع فورًا. لا يمكن نشر فيديوهات تبدو لأشخاص حقيقيين أو قاصرين.', publishedNow: 'تم النشر في المقاطع.',
  },
};
