import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { CreatorSubmitBlock } from '@nexora/shared';
import { useAuth } from '@/contexts/AuthContext';
import { useContent } from '@/contexts/ContentContext';
import { useLocale, type AppLocale } from '@/contexts/LocaleContext';
import { useMyCharacters, type MyCharacter } from '@/contexts/MyCharactersContext';
import { useColors } from '@/hooks/useColors';
import { W } from '@/components/NexoraUI';
import { Button, Choice, Section, useDir } from '@/components/studio-ui';

type Status = 'PRIVATE' | 'PENDING' | 'PUBLISHED' | 'REJECTED';
type PubCopy = {
  title: string; status: Record<Status, string>; help: Record<Status, string>;
  visibility: string; everyone: string; link: string; showPrompt: string; showPromptHelp: string; allowVideo: string; rating: string; general: string; mature: string;
  on: string; off: string; submit: string; resubmit: string; checking: string; unpublish: string; needSave: string; login: string; loginBtn: string;
  rules: string; sent: string; reason: string; blocked: Record<CreatorSubmitBlock, string>;
};

const COPY: Record<AppLocale, PubCopy> = {
  ko: {
    title: '공개 · 권리',
    status: { PRIVATE: '비공개', PENDING: '심사 중', PUBLISHED: '공개 중', REJECTED: '반려됨' },
    help: {
      PRIVATE: '지금은 나만 볼 수 있어요. 공개를 신청하면 운영팀이 확인한 뒤 공개돼요.',
      PENDING: '운영팀이 확인하고 있어요. 승인되면 다른 사람도 대화할 수 있어요.',
      PUBLISHED: '다른 사람도 대화할 수 있어요. 내용을 고치면 다시 심사를 받아요.',
      REJECTED: '공개되지 않았어요. 사유를 확인하고 고친 뒤 다시 신청해 주세요.',
    },
    visibility: '공개 범위', everyone: '모두 (스튜디오에 노출)', link: '링크가 있는 사람만',
    showPrompt: '설정 전문 공개', showPromptHelp: '끄면 다른 사람은 소개·태그만 보고, 대화는 서버가 내 설정으로 이어가요.',
    allowVideo: '다른 사람의 영상 만들기 허용', rating: '등급', general: '일반', mature: '성인 (수위 높음)', on: '허용', off: '안 함',
    submit: '공개 신청', resubmit: '다시 신청', checking: '확인 중…', unpublish: '공개 취소', needSave: '저장한 뒤에 신청할 수 있어요.',
    login: '공개는 로그인한 회원만 신청할 수 있어요.', loginBtn: '로그인',
    rules: '19세 이상 가상 인물만 공개할 수 있어요. 실존 인물이나 미성년으로 보이는 캐릭터는 승인되지 않아요.',
    sent: '신청했어요. 심사 결과는 여기와 스튜디오에 표시돼요.', reason: '반려 사유',
    blocked: {
      minor: '미성년으로 보일 수 있는 내용이 있어 공개할 수 없어요.',
      real_person: '실존 인물과 관련된 내용이 있어 공개할 수 없어요.',
      failed: '지금은 확인하지 못했어요. 잠시 후 다시 시도해 주세요.',
      login_required: '공개는 로그인한 회원만 신청할 수 있어요.',
      changed: '그 사이 내용이 바뀌었어요. 저장한 뒤 다시 신청해 주세요.',
      closed: '지금은 공개 신청을 받지 않아요. 나중에 다시 신청해 주세요.',
    },
  },
  en: {
    title: 'Sharing · rights',
    status: { PRIVATE: 'Private', PENDING: 'In review', PUBLISHED: 'Public', REJECTED: 'Rejected' },
    help: {
      PRIVATE: 'Only you can see this. Ask to publish and our team will check it first.',
      PENDING: 'Our team is reviewing it. Once approved, others can chat with it.',
      PUBLISHED: 'Others can chat with it. Editing sends it back to review.',
      REJECTED: 'Not published. Check the reason, fix it and ask again.',
    },
    visibility: 'Who can see it', everyone: 'Everyone (listed in Studio)', link: 'Only people with the link',
    showPrompt: 'Show full settings', showPromptHelp: 'When off, others see only the intro and tags; the server keeps your settings for the chat.',
    allowVideo: 'Let others make videos', rating: 'Rating', general: 'General', mature: 'Mature (intense)', on: 'Allow', off: 'Don’t allow',
    submit: 'Ask to publish', resubmit: 'Ask again', checking: 'Checking…', unpublish: 'Unpublish', needSave: 'Save first, then ask to publish.',
    login: 'Only signed-in members can publish.', loginBtn: 'Sign in',
    rules: 'Only fictional characters aged 19+ can be published. Real people or characters who look underage are not approved.',
    sent: 'Sent. The result shows here and in Studio.', reason: 'Reason',
    blocked: {
      minor: 'Some details could read as underage, so it can’t be published.',
      real_person: 'It relates to a real person, so it can’t be published.',
      failed: 'We couldn’t check it right now. Please try again shortly.',
      login_required: 'Only signed-in members can publish.',
      changed: 'It changed in the meantime. Save, then ask again.',
      closed: 'Publishing requests are paused right now. Please try later.',
    },
  },
  ja: {
    title: '公開・権利',
    status: { PRIVATE: '非公開', PENDING: '審査中', PUBLISHED: '公開中', REJECTED: '差し戻し' },
    help: {
      PRIVATE: '今は自分だけが見られます。公開を申請すると運営が確認してから公開されます。',
      PENDING: '運営が確認しています。承認されると他の人も会話できます。',
      PUBLISHED: '他の人も会話できます。内容を直すと再審査になります。',
      REJECTED: '公開されませんでした。理由を確認して直し、もう一度申請してください。',
    },
    visibility: '公開範囲', everyone: '全員（スタジオに掲載）', link: 'リンクを知っている人だけ',
    showPrompt: '設定全文を公開', showPromptHelp: 'オフにすると他の人には紹介とタグだけが見え、会話はサーバーが設定を使って続けます。',
    allowVideo: '他の人の動画作成を許可', rating: '区分', general: '一般', mature: '成人向け（刺激強め）', on: '許可', off: 'しない',
    submit: '公開を申請', resubmit: 'もう一度申請', checking: '確認中…', unpublish: '公開をやめる', needSave: '保存してから申請できます。',
    login: '公開はログインした会員のみ申請できます。', loginBtn: 'ログイン',
    rules: '19歳以上の架空の人物のみ公開できます。実在の人物や未成年に見えるキャラクターは承認されません。',
    sent: '申請しました。結果はこことスタジオに表示されます。', reason: '理由',
    blocked: {
      minor: '未成年に見える内容があるため公開できません。',
      real_person: '実在の人物に関わる内容があるため公開できません。',
      failed: '今は確認できませんでした。しばらくしてからもう一度お試しください。',
      login_required: '公開はログインした会員のみ申請できます。',
      changed: 'その間に内容が変わりました。保存してから再申請してください。',
      closed: '現在、公開申請を受け付けていません。後でもう一度お試しください。',
    },
  },
  zh: {
    title: '公开 · 权利',
    status: { PRIVATE: '私密', PENDING: '审核中', PUBLISHED: '公开中', REJECTED: '已驳回' },
    help: {
      PRIVATE: '目前只有你能看到。申请公开后，运营团队确认后才会公开。',
      PENDING: '运营团队正在审核。通过后其他人也能和它聊天。',
      PUBLISHED: '其他人也能和它聊天。修改内容后需要重新审核。',
      REJECTED: '未能公开。请查看原因，修改后重新申请。',
    },
    visibility: '公开范围', everyone: '所有人（在工作室展示）', link: '仅限有链接的人',
    showPrompt: '公开全部设定', showPromptHelp: '关闭后其他人只能看到简介和标签，对话由服务器按你的设定继续。',
    allowVideo: '允许他人制作视频', rating: '分级', general: '普通', mature: '成人（尺度较大）', on: '允许', off: '不允许',
    submit: '申请公开', resubmit: '重新申请', checking: '检查中…', unpublish: '取消公开', needSave: '请先保存再申请。',
    login: '只有登录的会员才能申请公开。', loginBtn: '登录',
    rules: '只能公开 19 岁以上的虚构人物。真实人物或看起来未成年的角色不会通过。',
    sent: '已提交。结果会显示在这里和工作室中。', reason: '原因',
    blocked: {
      minor: '有内容可能被看作未成年，无法公开。',
      real_person: '内容涉及真实人物，无法公开。',
      failed: '暂时无法检查，请稍后再试。',
      login_required: '只有登录的会员才能申请公开。',
      changed: '内容在此期间有变化。请保存后重新申请。',
      closed: '目前暂停接受公开申请，请稍后再试。',
    },
  },
  ar: {
    title: 'النشر · الحقوق',
    status: { PRIVATE: 'خاصة', PENDING: 'قيد المراجعة', PUBLISHED: 'منشورة', REJECTED: 'مرفوضة' },
    help: {
      PRIVATE: 'أنت فقط من يراها الآن. اطلب النشر وسيراجعها فريقنا أولًا.',
      PENDING: 'فريقنا يراجعها. بعد الموافقة يمكن للآخرين التحدث معها.',
      PUBLISHED: 'يمكن للآخرين التحدث معها. أي تعديل يعيدها إلى المراجعة.',
      REJECTED: 'لم تُنشر. راجع السبب وعدّلها ثم اطلب مرة أخرى.',
    },
    visibility: 'من يمكنه رؤيتها', everyone: 'الجميع (تظهر في الاستوديو)', link: 'من لديه الرابط فقط',
    showPrompt: 'إظهار الإعدادات كاملة', showPromptHelp: 'عند الإيقاف يرى الآخرون النبذة والوسوم فقط، ويكمل الخادم المحادثة بإعداداتك.',
    allowVideo: 'السماح للآخرين بصنع فيديو', rating: 'التصنيف', general: 'عام', mature: 'للبالغين (حادّ)', on: 'سماح', off: 'لا',
    submit: 'اطلب النشر', resubmit: 'اطلب مرة أخرى', checking: 'جارٍ التحقق…', unpublish: 'إلغاء النشر', needSave: 'احفظ أولًا ثم اطلب النشر.',
    login: 'النشر متاح للأعضاء المسجّلين فقط.', loginBtn: 'تسجيل الدخول',
    rules: 'يمكن نشر الشخصيات الخيالية بعمر 19+ فقط. لا تتم الموافقة على أشخاص حقيقيين أو شخصيات تبدو قاصرة.',
    sent: 'تم الإرسال. ستظهر النتيجة هنا وفي الاستوديو.', reason: 'السبب',
    blocked: {
      minor: 'بعض التفاصيل قد توحي بأنها قاصرة، لذا لا يمكن نشرها.',
      real_person: 'تتعلق بشخص حقيقي، لذا لا يمكن نشرها.',
      failed: 'تعذّر التحقق الآن. حاول مرة أخرى بعد قليل.',
      login_required: 'النشر متاح للأعضاء المسجّلين فقط.',
      changed: 'تغيّرت أثناء ذلك. احفظ ثم اطلب مرة أخرى.',
      closed: 'طلبات النشر متوقفة الآن. حاول لاحقًا.',
    },
  },
};

/** 편집기 아래: 공개 상태, 공개 설정, 신청·취소 (세 모드 공통) */
export function PublishPanel({ character, dirty }: { character: MyCharacter | undefined; dirty: boolean }) {
  const { locale } = useLocale();
  const c = COPY[locale];
  const colors = useColors();
  const { ta } = useDir();
  const router = useRouter();
  const { user } = useAuth();
  const mine = useMyCharacters();
  const { creator: creatorOps } = useContent();
  const current = character?.publishing;
  const [visibility, setVisibility] = useState<'PUBLIC' | 'LINK'>(current?.visibility === 'LINK' ? 'LINK' : 'PUBLIC');
  const [showPrompt, setShowPrompt] = useState(current?.showPrompt ?? false);
  const [allowVideo, setAllowVideo] = useState(current?.allowVideo ?? true);
  const [rating, setRating] = useState<'GENERAL' | 'MATURE'>(current?.rating === 'MATURE' ? 'MATURE' : 'GENERAL');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const status = ((character?.status as Status | undefined) ?? 'PRIVATE');
  const live = status === 'PUBLISHED' || status === 'PENDING';
  const statusColor = status === 'PUBLISHED' ? colors.primary : status === 'REJECTED' ? colors.destructive : status === 'PENDING' ? colors.accent : colors.mutedForeground;

  const submit = async () => {
    if (!character) return;
    setBusy(true); setMessage(null);
    const out = await mine.submit(character.id, { visibility, showPrompt, allowVideo, rating });
    setBusy(false);
    setMessage(out.ok ? { text: c.sent, bad: false } : { text: c.blocked[out.reason], bad: true });
  };
  const unpublish = async () => {
    if (!character) return;
    setBusy(true); setMessage(null);
    await mine.unpublish(character.id).catch(() => setMessage({ text: c.blocked.failed, bad: true }));
    setBusy(false);
  };

  return (
    <Section title={c.title} testID="studio-sec-publishing" icon="globe" tint="#5cc8ff" defaultOpen={status !== 'PRIVATE'}>
      <Text testID="studio-publish-status" style={{ color: statusColor, fontSize: 15, fontWeight: W.bold, textAlign: ta }}>{c.status[status]}</Text>
      <Text style={{ color: colors.secondaryForeground, fontSize: 13, lineHeight: 19, marginTop: 4, textAlign: ta }}>{c.help[status]}</Text>
      {status === 'REJECTED' && character?.reviewNote ? (
        <Text style={{ color: colors.destructive, fontSize: 13, lineHeight: 19, marginTop: 6, textAlign: ta }}>{c.reason}: {character.reviewNote}</Text>
      ) : null}
      {!user ? (
        <View style={{ marginTop: 12 }}>
          <Text style={{ color: colors.mutedForeground, fontSize: 13, textAlign: ta }}>{c.login}</Text>
          <Button kind="ghost" icon="log-in-outline" label={c.loginBtn} testID="studio-publish-login" onPress={() => router.push('/auth?mode=login&next=studio')} style={{ marginTop: 8 }} />
        </View>
      ) : (
        <>
          <Choice label={c.visibility} value={visibility} onChange={setVisibility} testID="studio-pub-visibility" options={[{ value: 'PUBLIC', label: c.everyone }, { value: 'LINK', label: c.link }]} />
          <Choice label={c.showPrompt} value={showPrompt} onChange={setShowPrompt} testID="studio-pub-prompt" options={[{ value: false, label: c.off }, { value: true, label: c.on }]} />
          <Text style={{ color: colors.mutedForeground, fontSize: 11.5, lineHeight: 16, marginTop: 4, textAlign: ta }}>{c.showPromptHelp}</Text>
          <Choice label={c.allowVideo} value={allowVideo} onChange={setAllowVideo} testID="studio-pub-video" options={[{ value: true, label: c.on }, { value: false, label: c.off }]} />
          <Choice label={c.rating} value={rating} onChange={setRating} testID="studio-pub-rating" options={[{ value: 'GENERAL', label: c.general }, { value: 'MATURE', label: c.mature }]} />
          <Text style={{ color: colors.mutedForeground, fontSize: 11.5, lineHeight: 16, marginTop: 10, textAlign: ta }}>{c.rules}</Text>
          {dirty || !character ? <Text style={{ color: colors.accent, fontSize: 12.5, marginTop: 8, textAlign: ta }}>{c.needSave}</Text> : null}
          {!creatorOps.publishing ? <Text style={{ color: colors.accent, fontSize: 12.5, marginTop: 8, textAlign: ta }}>{c.blocked.closed}</Text> : null}
          <Button testID="studio-publish-submit" icon="paper-plane-outline" busy={busy} disabled={dirty || !character || busy || !creatorOps.publishing}
            label={busy ? c.checking : status === 'REJECTED' || live ? c.resubmit : c.submit} onPress={() => void submit()} style={{ marginTop: 10 }} />
          {live ? <Button testID="studio-publish-cancel" kind="danger" label={c.unpublish} disabled={busy} onPress={() => void unpublish()} style={{ marginTop: 8 }} /> : null}
        </>
      )}
      {message ? <Text accessibilityRole="alert" style={{ color: message.bad ? colors.destructive : colors.accent, fontSize: 13, marginTop: 10, textAlign: ta }}>{message.text}</Text> : null}
    </Section>
  );
}
