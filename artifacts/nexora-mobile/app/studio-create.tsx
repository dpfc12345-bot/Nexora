import React, { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { customCharacterSchema, worldCopy } from '@nexora/shared';
import { useContent } from '@/contexts/ContentContext';
import { FeatureOffScreen } from '@/components/FeatureOff';
import { useMyCharacters } from '@/contexts/MyCharactersContext';
import { pick, useLocale } from '@/contexts/LocaleContext';
import { useColors } from '@/hooks/useColors';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Chip, W } from '@/components/NexoraUI';
import { AiLookMaker } from '@/components/AiLookMaker';

/** 스튜디오 → 내가 만들기: 캐릭터 만들기 / 수정 (?id=my-…) */
export default function StudioCreateScreen() {
  const { features } = useContent();
  if (!features.studio) return <FeatureOffScreen testID="studio-create-off" />;
  return <StudioCreateInner />;
}

function StudioCreateInner() {
  const params = useLocalSearchParams<{ id?: string }>();
  const mine = useMyCharacters();
  const editing = mine.get(params.id);
  const router = useRouter();
  const colors = useColors();
  const { locale, isRTL } = useLocale();
  const { worlds } = useContent();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const ta = isRTL ? 'right' as const : 'left' as const;
  const row = isRTL ? styles.rowRTL : styles.row;

  const [gender, setGender] = useState<'FEMALE' | 'MALE'>(editing?.gender ?? 'FEMALE');
  const [lookPrompt, setLookPrompt] = useState(editing?.lookPrompt ?? '');
  const [imageUrl, setImageUrl] = useState<string | undefined>(editing?.imageUrl);
  const [name, setName] = useState(editing?.name ?? '');
  const [age, setAge] = useState(editing ? String(editing.age) : '25');
  const [occupation, setOccupation] = useState(editing?.occupation ?? '');
  const [personality, setPersonality] = useState(editing?.personality ?? '');
  const [bio, setBio] = useState(editing?.bio ?? '');
  const [openingLine, setOpeningLine] = useState(editing?.openingLine ?? '');
  const [worldId, setWorldId] = useState<string | undefined>(editing?.worldId);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const c = pick(locale, {
    ko: { title: editing ? '캐릭터 수정' : '캐릭터 만들기', sub: '내가 만든 캐릭터는 지금은 이 기기에서 나만 볼 수 있어요.', look: '외모', female: '여자', male: '남자', name: '이름', namePh: '예: 서하린', age: '나이', job: '직업', jobPh: '예: 새벽 라디오 DJ', personality: '성격', personalityPh: '예: 무심한 척하지만 다정하고, 말끝마다 장난을 섞는 성격', bio: '소개 · 배경', bioPh: '어떤 사람인지, 지금 어떤 상황인지 적어 주세요', opening: '첫 인사', openingPh: '대화를 시작할 때 캐릭터가 먼저 건넬 말', world: '세계관', none: '없음 (현실)', save: editing ? '저장하기' : '만들고 대화하기', del: '삭제', delQ: '이 캐릭터를 삭제할까요?', cancel: '취소', need: '이름, 나이(19세 이상), 성격은 꼭 필요해요.', gender: '성별', back: '뒤로' },
    ja: { title: editing ? 'キャラクターを編集' : 'キャラクターを作る', sub: '作ったキャラクターは今のところこの端末に保存され、あなただけが見られます。', look: '見た目', female: '女性', male: '男性', name: '名前', namePh: '例: 白石ハル', age: '年齢', job: '職業', jobPh: '例: 深夜ラジオのDJ', personality: '性格', personalityPh: '例: そっけないふりをして実は優しく、いつも冗談を混ぜてくる', bio: '紹介 · 背景', bioPh: 'どんな人か、今どんな状況かを書いてください', opening: '最初のあいさつ', openingPh: '会話の始めにキャラクターからかける言葉', world: '世界観', none: 'なし（現実）', save: editing ? '保存する' : '作って話す', del: '削除', delQ: 'このキャラクターを削除しますか？', cancel: 'キャンセル', need: '名前、年齢（19歳以上）、性格は必須です。', gender: '性別', back: '戻る' },
    zh: { title: editing ? '编辑角色' : '创建角色', sub: '你创建的角色目前保存在此设备上，仅自己可见。', look: '外观', female: '女', male: '男', name: '名字', namePh: '例：林晓', age: '年龄', job: '职业', jobPh: '例：深夜电台 DJ', personality: '性格', personalityPh: '例：表面冷淡其实很温柔，说话总爱开玩笑', bio: '简介 · 背景', bioPh: '写写 TA 是怎样的人、现在处于什么状况', opening: '开场白', openingPh: '对话开始时角色先说的话', world: '世界观', none: '无（现实）', save: editing ? '保存' : '创建并开始聊天', del: '删除', delQ: '要删除这个角色吗？', cancel: '取消', need: '名字、年龄（19岁以上）和性格为必填项。', gender: '性别', back: '返回' },
    ar: { title: editing ? 'تعديل الشخصية' : 'أنشئ شخصية', sub: 'الشخصيات التي تنشئها محفوظة على هذا الجهاز ولا يراها غيرك حاليًا.', look: 'المظهر', female: 'أنثى', male: 'ذكر', name: 'الاسم', namePh: 'مثال: ليان', age: 'العمر', job: 'المهنة', jobPh: 'مثال: مذيعة راديو ليلية', personality: 'الشخصية', personalityPh: 'مثال: هادئة ولطيفة وتحب المزاح', bio: 'نبذة وخلفية', bioPh: 'من هي وما وضعها الآن', opening: 'التحية الأولى', openingPh: 'أول ما تقوله الشخصية', world: 'العالم', none: 'بلا (الواقع)', save: editing ? 'حفظ' : 'أنشئ وابدأ المحادثة', del: 'حذف', delQ: 'حذف هذه الشخصية؟', cancel: 'إلغاء', need: 'الاسم والعمر (19+) والشخصية مطلوبة.', gender: 'الجنس', back: 'رجوع' },
    en: { title: editing ? 'Edit character' : 'Create a character', sub: 'Characters you make are saved on this device and only you can see them for now.', look: 'Look', female: 'Female', male: 'Male', name: 'Name', namePh: 'e.g. Harin Seo', age: 'Age', job: 'Occupation', jobPh: 'e.g. Late-night radio DJ', personality: 'Personality', personalityPh: 'e.g. Acts aloof but is warm, teases a lot', bio: 'About · backstory', bioPh: 'Who they are and what is happening now', opening: 'Opening line', openingPh: 'What they say first', world: 'World', none: 'None (real world)', save: editing ? 'Save' : 'Create & chat', del: 'Delete', delQ: 'Delete this character?', cancel: 'Cancel', need: 'Name, age (19+) and personality are required.', gender: 'Gender', back: 'Back' },
  });

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/studio'));

  const onSave = async () => {
    const parsed = customCharacterSchema.safeParse({
      name, gender, age: Number(age), occupation, personality, bio,
      ...(openingLine.trim() ? { openingLine } : {}), ...(worldId ? { worldId } : {}),
      ...(editing?.portrait ? { portrait: editing.portrait } : {}),
      ...(lookPrompt.trim() ? { lookPrompt } : {}), ...(imageUrl ? { imageUrl } : {}),
    });
    if (!parsed.success) { setError(c.need); return; }
    setSaving(true);
    try {
      const saved = await mine.save(parsed.data, editing?.id);
      if (editing) goBack();
      else router.replace(`/chat/${saved.id}`);
    } catch { setError(c.need); } finally { setSaving(false); }
  };

  const onDelete = () => {
    if (!editing) return;
    const run = () => { void mine.remove(editing.id).then(() => router.replace('/studio')); };
    if (Platform.OS === 'web') { if (globalThis.confirm?.(c.delQ)) run(); return; }
    Alert.alert(c.delQ, undefined, [{ text: c.cancel, style: 'cancel' }, { text: c.del, style: 'destructive', onPress: run }]);
  };

  const label = (t: string) => <Text style={[styles.label, { color: colors.mutedForeground, textAlign: ta }]}>{t}</Text>;
  const input = (value: string, set: (v: string) => void, ph: string, max: number, opts: { multiline?: boolean; testID: string; numeric?: boolean }) => (
    <TextInput testID={opts.testID} value={value} onChangeText={set} placeholder={ph} placeholderTextColor={colors.mutedForeground} maxLength={max}
      multiline={opts.multiline} keyboardType={opts.numeric ? 'number-pad' : 'default'} selectionColor={colors.primary}
      style={[styles.input, opts.multiline && styles.multi, { color: colors.foreground, backgroundColor: colors.glass, borderColor: colors.glassLine, textAlign: ta }]} />
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: topInset }}>
      <StatusBar style="light" />
      <View style={[styles.header, row]}>
        <Pressable testID="studio-create-back" accessibilityRole="button" accessibilityLabel={c.back} onPress={goBack} hitSlop={8} style={styles.iconBtn}>
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={26} color={colors.foreground} />
        </Pressable>
        <Text style={{ flex: 1, color: colors.foreground, fontSize: 17, fontWeight: W.bold, textAlign: 'center' }}>{c.title}</Text>
        {editing ? (
          <Pressable testID="studio-create-delete" accessibilityRole="button" accessibilityLabel={c.del} onPress={onDelete} hitSlop={8} style={styles.iconBtn}>
            <Ionicons name="trash-outline" size={21} color={colors.destructive} />
          </Pressable>
        ) : <View style={styles.iconBtn} />}
      </View>
      <KeyboardAwareScrollViewCompat bottomOffset={24} contentContainerStyle={[styles.wrap, { paddingBottom: insets.bottom + 40 }]}>
        <Text style={{ color: colors.mutedForeground, fontSize: 12.5, lineHeight: 18, textAlign: ta }}>{c.sub}</Text>

        {label(c.gender)}
        <View style={[row, { gap: 8 }]}>
          <Chip testID="studio-gender-female" label={c.female} selected={gender === 'FEMALE'} onPress={() => setGender('FEMALE')} />
          <Chip testID="studio-gender-male" label={c.male} selected={gender === 'MALE'} onPress={() => setGender('MALE')} />
        </View>

        {label(c.look)}
        <AiLookMaker gender={gender} prompt={lookPrompt} onPromptChange={setLookPrompt} imageUrl={imageUrl} onImage={setImageUrl} />

        {label(c.name)}
        {input(name, setName, c.namePh, 30, { testID: 'studio-name' })}
        <View style={[row, { gap: 10 }]}>
          <View style={{ width: 90 }}>
            {label(c.age)}
            {input(age, (v) => setAge(v.replace(/[^0-9]/g, '')), '25', 2, { testID: 'studio-age', numeric: true })}
          </View>
          <View style={{ flex: 1 }}>
            {label(c.job)}
            {input(occupation, setOccupation, c.jobPh, 40, { testID: 'studio-job' })}
          </View>
        </View>
        {label(c.personality)}
        {input(personality, setPersonality, c.personalityPh, 160, { testID: 'studio-personality', multiline: true })}
        {label(c.bio)}
        {input(bio, setBio, c.bioPh, 300, { testID: 'studio-bio', multiline: true })}
        {label(c.opening)}
        {input(openingLine, setOpeningLine, c.openingPh, 200, { testID: 'studio-opening', multiline: true })}

        {label(c.world)}
        <View style={[row, { flexWrap: 'wrap', gap: 8 }]}>
          <Chip testID="studio-world-none" label={c.none} selected={!worldId} onPress={() => setWorldId(undefined)} />
          {worlds.map((w) => <Chip key={w.id} testID={`studio-world-${w.id}`} label={worldCopy(w, locale).name} selected={worldId === w.id} onPress={() => setWorldId(w.id)} />)}
        </View>

        {error && <Text accessibilityRole="alert" style={{ color: colors.destructive, fontSize: 13, marginTop: 16, textAlign: ta }}>{error}</Text>}
        <Pressable testID="studio-save" accessibilityRole="button" disabled={saving} onPress={() => void onSave()}
          style={({ pressed }) => [styles.save, { backgroundColor: colors.primary, opacity: saving ? 0.5 : pressed ? 0.85 : 1 }]}>
          <Text style={{ color: colors.primaryForeground, fontSize: 16, fontWeight: W.bold }}>{c.save}</Text>
        </Pressable>
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  rowRTL: { flexDirection: 'row-reverse' },
  header: { paddingHorizontal: 8, height: 48, alignItems: 'center', width: '100%', maxWidth: 560, alignSelf: 'center' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  wrap: { paddingHorizontal: 16, paddingTop: 4, width: '100%', maxWidth: 560, alignSelf: 'center' },
  label: { fontSize: 12.5, fontWeight: W.semibold, marginTop: 16, marginBottom: 7 },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, minHeight: 46, fontSize: 15 },
  multi: { minHeight: 84, paddingTop: 12, paddingBottom: 12, textAlignVertical: 'top' },
  save: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
});
