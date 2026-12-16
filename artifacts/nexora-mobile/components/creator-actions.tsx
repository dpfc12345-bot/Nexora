import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CREATOR_REPORT_REASONS, type CreatorRemixResponse, type CreatorReportReason, type CreatorReportResponse } from '@nexora/shared';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useMyCharacters } from '@/contexts/MyCharactersContext';
import { useColors } from '@/hooks/useColors';
import { apiRequest } from '@/lib/query-client';
import { W } from '@/components/NexoraUI';

/**
 * 공개 크리에이터 캐릭터 대화 화면의 "더 보기": 리믹스(허용한 경우) · 신고.
 * 신고는 한 사람 한 번, 운영팀이 확인한다. 미성년자·실존 인물 신고가 쌓이면 심사 전까지 자동으로 내려간다.
 */
export function CreatorActions({ id, name, allowRemix, remixOfName }: { id: string; name: string; allowRemix: boolean; remixOfName?: string }) {
  const colors = useColors();
  const router = useRouter();
  const { locale, isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const mine = useMyCharacters();
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = { flexDirection: isRTL ? 'row-reverse' as const : 'row' as const };
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'menu' | 'report' | 'done'>('menu');
  const [reason, setReason] = useState<CreatorReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const c = pick(locale, {
    ko: { more: '더 보기', remix: '리믹스해서 내 캐릭터로 만들기', remixSub: '이 캐릭터를 복사해 내 스튜디오에서 고쳐 써요. 원작자가 표시돼요.', report: '신고하기', reportSub: '운영팀이 확인해요. 신고한 사실은 상대에게 알리지 않아요.', reasonQ: '어떤 문제인가요?', detailsPh: '자세한 내용 (선택)', send: '신고 보내기', thanks: '신고가 접수됐어요. 운영팀이 확인할게요.', already: '이미 신고한 캐릭터예요. 운영팀이 확인 중이에요.', remixDone: '내 캐릭터로 복사했어요. 편집 화면으로 이동해요.', remixNo: '이 캐릭터는 리믹스할 수 없어요.', remixLimit: '더 만들 수 있는 캐릭터 수를 넘었어요.', fail: '처리하지 못했어요. 잠시 후 다시 시도해 주세요.', close: '닫기', origin: (n: string) => `원작: ${n}`,
      reasons: { minor: '미성년자로 보여요', real_person: '실존 인물 · 딥페이크', sexual_violence: '성적 폭력 · 착취', hate: '혐오 · 차별', copyright: '저작권 침해', spam: '스팸 · 광고', other: '기타' } },
    en: { more: 'More', remix: 'Remix into my character', remixSub: 'Copy this character into your studio and make it your own. The original creator is credited.', report: 'Report', reportSub: 'Our team will review it. The creator is not told who reported.', reasonQ: 'What is the problem?', detailsPh: 'Details (optional)', send: 'Send report', thanks: 'Report received. Our team will review it.', already: 'You already reported this character. Our team is reviewing it.', remixDone: 'Copied to your characters. Opening the editor.', remixNo: 'This character cannot be remixed.', remixLimit: 'You have reached the character limit.', fail: 'Something went wrong. Please try again.', close: 'Close', origin: (n: string) => `Original: ${n}`,
      reasons: { minor: 'Looks underage', real_person: 'Real person · deepfake', sexual_violence: 'Sexual violence · exploitation', hate: 'Hate · discrimination', copyright: 'Copyright', spam: 'Spam · ads', other: 'Other' } },
    ja: { more: 'その他', remix: 'リミックスしてマイキャラにする', remixSub: 'このキャラをコピーして自分のスタジオで編集できます。原作者が表示されます。', report: '通報する', reportSub: '運営が確認します。通報したことは相手に知らされません。', reasonQ: 'どんな問題ですか？', detailsPh: '詳しい内容（任意）', send: '通報を送る', thanks: '通報を受け付けました。運営が確認します。', already: 'すでに通報済みです。運営が確認中です。', remixDone: 'マイキャラにコピーしました。編集画面へ移動します。', remixNo: 'このキャラはリミックスできません。', remixLimit: '作成できるキャラ数の上限です。', fail: '処理できませんでした。しばらくしてからお試しください。', close: '閉じる', origin: (n: string) => `原作: ${n}`,
      reasons: { minor: '未成年に見える', real_person: '実在の人物・ディープフェイク', sexual_violence: '性的暴力・搾取', hate: '差別・ヘイト', copyright: '著作権侵害', spam: 'スパム・広告', other: 'その他' } },
    zh: { more: '更多', remix: '二次创作为我的角色', remixSub: '复制此角色到我的工作室进行修改，会标注原作者。', report: '举报', reportSub: '运营团队会审核，不会告知对方是谁举报的。', reasonQ: '是什么问题？', detailsPh: '详细说明（可选）', send: '提交举报', thanks: '举报已提交，运营团队会审核。', already: '你已举报过此角色，正在审核中。', remixDone: '已复制到我的角色，正在打开编辑页。', remixNo: '此角色不允许二次创作。', remixLimit: '已达到可创建角色数量上限。', fail: '处理失败，请稍后再试。', close: '关闭', origin: (n: string) => `原作：${n}`,
      reasons: { minor: '看起来未成年', real_person: '真实人物 · 深度伪造', sexual_violence: '性暴力 · 剥削', hate: '仇恨 · 歧视', copyright: '侵犯版权', spam: '垃圾信息 · 广告', other: '其他' } },
    ar: { more: 'المزيد', remix: 'أعد مزجها كشخصيتي', remixSub: 'انسخ هذه الشخصية إلى الاستوديو وعدّلها. يُذكر المبدع الأصلي.', report: 'إبلاغ', reportSub: 'سيراجعها فريقنا ولن يُعرف من أبلغ.', reasonQ: 'ما المشكلة؟', detailsPh: 'تفاصيل (اختياري)', send: 'إرسال البلاغ', thanks: 'تم استلام البلاغ وسيراجعه فريقنا.', already: 'أبلغت عن هذه الشخصية مسبقًا، وهي قيد المراجعة.', remixDone: 'نُسخت إلى شخصياتك. جارٍ فتح المحرر.', remixNo: 'لا يمكن إعادة مزج هذه الشخصية.', remixLimit: 'وصلت إلى الحد الأقصى للشخصيات.', fail: 'حدث خطأ. حاول مرة أخرى.', close: 'إغلاق', origin: (n: string) => `الأصل: ${n}`,
      reasons: { minor: 'تبدو قاصرًا', real_person: 'شخص حقيقي · تزييف عميق', sexual_violence: 'عنف أو استغلال جنسي', hate: 'كراهية · تمييز', copyright: 'حقوق النشر', spam: 'رسائل مزعجة · إعلانات', other: 'أخرى' } },
  });

  const close = () => { setOpen(false); setView('menu'); setReason(null); setDetails(''); setMessage(null); };

  const sendReport = async () => {
    if (!reason || busy) return;
    setBusy(true); setMessage(null);
    try {
      const res = await apiRequest<CreatorReportResponse>(`/v1/creator/public/${encodeURIComponent(id)}/report`, { method: 'POST', body: JSON.stringify({ reason, ...(details.trim() ? { details: details.trim() } : {}) }) });
      setMessage(res.already ? c.already : c.thanks);
      setView('done');
    } catch { setMessage(c.fail); } finally { setBusy(false); }
  };

  const remix = async () => {
    if (busy) return;
    setBusy(true); setMessage(null);
    try {
      const res = await apiRequest<CreatorRemixResponse>(`/v1/creator/public/${encodeURIComponent(id)}/remix`, { method: 'POST', body: JSON.stringify({}) });
      if ('blocked' in res) { setMessage(res.blocked === 'limit' ? c.remixLimit : c.remixNo); return; }
      mine.applyServer(res.character);
      close();
      router.push(`/studio-edit?id=${encodeURIComponent(res.character.id)}&mode=advanced`);
    } catch { setMessage(c.fail); } finally { setBusy(false); }
  };

  return (
    <>
      <Pressable testID="chat-more" accessibilityRole="button" accessibilityLabel={c.more} onPress={() => setOpen(true)} style={styles.iconBtn}>
        <Ionicons name="ellipsis-horizontal" size={21} color={colors.foreground} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <Pressable accessibilityRole="button" accessibilityLabel={c.close} onPress={close} style={styles.backdrop}>
          <Pressable onPress={() => undefined} testID="chat-more-sheet" style={[styles.sheet, { backgroundColor: colors.background, borderColor: colors.glassLine, paddingBottom: insets.bottom + 16 }]}>
            <Text style={{ color: colors.foreground, fontSize: 17, fontWeight: W.bold, textAlign: ta }}>{name}</Text>
            {remixOfName ? <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 2, textAlign: ta }}>{c.origin(remixOfName)}</Text> : null}

            {view === 'menu' ? (
              <View style={{ gap: 10, marginTop: 14 }}>
                {allowRemix ? (
                  <Pressable testID="chat-remix" accessibilityRole="button" onPress={() => void remix()} style={[row, styles.item, { borderColor: colors.primaryLine, backgroundColor: colors.primarySoft }]}>
                    <Ionicons name="git-branch-outline" size={20} color={colors.accent} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.foreground, fontWeight: W.bold, fontSize: 14.5, textAlign: ta }}>{c.remix}</Text>
                      <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 17, marginTop: 2, textAlign: ta }}>{c.remixSub}</Text>
                    </View>
                    {busy ? <ActivityIndicator color={colors.primary} /> : null}
                  </Pressable>
                ) : null}
                <Pressable testID="chat-report" accessibilityRole="button" onPress={() => setView('report')} style={[row, styles.item, { borderColor: colors.glassLine, backgroundColor: colors.card }]}>
                  <Ionicons name="flag-outline" size={20} color={colors.destructive} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.foreground, fontWeight: W.bold, fontSize: 14.5, textAlign: ta }}>{c.report}</Text>
                    <Text style={{ color: colors.mutedForeground, fontSize: 12, lineHeight: 17, marginTop: 2, textAlign: ta }}>{c.reportSub}</Text>
                  </View>
                </Pressable>
              </View>
            ) : null}

            {view === 'report' ? (
              <View style={{ marginTop: 14 }}>
                <Text style={{ color: colors.foreground, fontWeight: W.semibold, fontSize: 14, marginBottom: 8, textAlign: ta }}>{c.reasonQ}</Text>
                <View style={{ gap: 6 }}>
                  {CREATOR_REPORT_REASONS.map((r) => (
                    <Pressable key={r} testID={`chat-report-reason-${r}`} accessibilityRole="radio" accessibilityState={{ checked: reason === r }} onPress={() => setReason(r)}
                      style={[row, styles.reason, { borderColor: reason === r ? colors.primary : colors.glassLine, backgroundColor: reason === r ? colors.primarySoft : colors.card }]}>
                      <Ionicons name={reason === r ? 'radio-button-on' : 'radio-button-off'} size={18} color={reason === r ? colors.primary : colors.mutedForeground} />
                      <Text style={{ flex: 1, color: colors.foreground, fontSize: 14, textAlign: ta }}>{c.reasons[r]}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput testID="chat-report-details" value={details} onChangeText={setDetails} placeholder={c.detailsPh} placeholderTextColor={colors.mutedForeground} maxLength={500} multiline
                  style={[styles.details, { color: colors.foreground, borderColor: colors.glassLine, backgroundColor: colors.card, textAlign: ta }]} />
                <Pressable testID="chat-report-send" accessibilityRole="button" disabled={!reason || busy} onPress={() => void sendReport()}
                  style={[styles.send, { backgroundColor: colors.destructive, opacity: !reason || busy ? 0.45 : 1 }]}>
                  {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: W.bold, fontSize: 15 }}>{c.send}</Text>}
                </Pressable>
              </View>
            ) : null}

            {message ? <Text testID="chat-more-message" accessibilityRole="alert" style={{ color: view === 'done' ? colors.accent : colors.destructive, fontSize: 13.5, marginTop: 14, textAlign: ta }}>{message}</Text> : null}
            <Pressable accessibilityRole="button" onPress={close} style={{ alignSelf: 'center', marginTop: 14, padding: 6 }}>
              <Text style={{ color: colors.mutedForeground, fontSize: 13.5 }}>{c.close}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, padding: 18, width: '100%', maxWidth: 560, alignSelf: 'center' },
  item: { alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 14 },
  reason: { alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 44 },
  details: { borderWidth: 1, borderRadius: 12, minHeight: 64, padding: 10, fontSize: 13.5, marginTop: 10, textAlignVertical: 'top' },
  send: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
});
