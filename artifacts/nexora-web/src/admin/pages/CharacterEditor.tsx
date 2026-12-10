import { aiCharacterSchema, type AdminCharacter, type AdminWorld, type AiCharacter } from '@nexora/shared';
import { useMemo, useState } from 'react';
import { api, errorText, fileUrl } from '../api';
import { bundledPortrait, PORTRAIT_KEYS } from '../portraits';
import {
  ChipsInput,
  ContentNote,
  ErrorBox,
  Field,
  Link,
  Loading,
  MediaField,
  PageHeader,
  Tabs,
  TextInput,
  Toggle,
  formatDate,
  navigate,
  useAction,
  useLoad,
  useUi,
  useUnsavedGuard,
} from '../ui';

type Lang = 'en' | 'ko' | 'ja' | 'zh' | 'ar';
type Block = {
  name: string;
  city: string;
  country: string;
  occupation: string;
  bio: string;
  interests: string[];
  personality: string;
  relationshipStyle: string;
  conversationStyle: string;
  language: string;
  openingLine: string;
  /** AI 전용 (앱에는 안 보임) */
  backstory: string;
  sampleLines: string[];
  neverDo: string[];
};
type ListKey = 'interests' | 'sampleLines' | 'neverDo';
const LIST_KEYS: ListKey[] = ['interests', 'sampleLines', 'neverDo'];
const isListKey = (k: string): k is ListKey => (LIST_KEYS as string[]).includes(k);
type Form = {
  id: string;
  gender: 'MALE' | 'FEMALE';
  age: string;
  visualStyle: '' | 'REALISTIC' | 'ILLUSTRATED';
  worldId: string;
  portrait: string;
  imageUrl?: string;
  videoUrl?: string;
  dialect: string;
  published: boolean;
  text: Record<Lang, Block>;
};

type TextKey = Exclude<keyof Block, ListKey>;
const TEXT_FIELDS: { key: TextKey; label: string; multiline?: boolean; rows?: number; required?: boolean; hint?: string }[] = [
  { key: 'name', label: '이름', required: true },
  { key: 'occupation', label: '직업', required: true },
  { key: 'city', label: '도시', required: true },
  { key: 'country', label: '나라', required: true },
  { key: 'bio', label: '소개 (bio)', multiline: true, rows: 3, required: true, hint: '앱 카드에 2줄까지 보여요. 2~3문장: 누구인지 + 지금 어떤 상황(장면)인지 + 숨은 반전.' },
  { key: 'personality', label: '성격', multiline: true, rows: 2, required: true, hint: '형용사 3~5개 + "겉은 ○○, 속은 ○○" 같은 반전 하나. 행동으로 쓰면 더 좋아요 (예: 당황하면 말을 더듬는다).' },
  { key: 'relationshipStyle', label: '관계 스타일', multiline: true, rows: 2, required: true, hint: '사용자를 처음에 어떻게 대하고, 친해지면 어떻게 바뀌는지.' },
  { key: 'conversationStyle', label: '대화 스타일', multiline: true, rows: 2, required: true, hint: '존댓말/반말, 말 길이, 자주 쓰는 표현, 이모지 사용 여부.' },
  { key: 'language', label: '사용 언어 표시', required: true, hint: '예: English / 영어' },
  { key: 'openingLine', label: '첫 대사', multiline: true, rows: 3, hint: '대화를 시작할 때 캐릭터가 먼저 하는 말. AI가 이 말투(존댓말/반말)를 계속 따라가요. 비우면 기본 인사.' },
];

const LANG_LABEL: Record<Lang, string> = { en: 'English (기본)', ko: '한국어', ja: '日本語', zh: '中文', ar: 'العربية' };

const emptyBlock = (): Block => ({
  name: '',
  city: '',
  country: '',
  occupation: '',
  bio: '',
  interests: [],
  personality: '',
  relationshipStyle: '',
  conversationStyle: '',
  language: '',
  openingLine: '',
  backstory: '',
  sampleLines: [],
  neverDo: [],
});

/** 캐릭터(또는 ko/ja/zh 블록)에서 편집할 문구만 꺼낸다 */
const blockOf = (src: Partial<Block> | undefined): Block => {
  const b = emptyBlock();
  if (!src) return b;
  for (const k of Object.keys(b) as (keyof Block)[]) {
    if (isListKey(k)) b[k] = [...(src[k] ?? [])];
    else b[k] = src[k] ?? '';
  }
  return b;
};

function toForm(item: AdminCharacter | undefined): Form {
  const c = item?.character;
  return {
    id: c?.id ?? '',
    gender: c?.gender ?? 'FEMALE',
    age: c ? String(c.age) : '24',
    visualStyle: c?.visualStyle ?? '',
    worldId: c?.worldId ?? '',
    portrait: c?.portrait ?? 'nora',
    imageUrl: c?.imageUrl,
    videoUrl: c?.videoUrl,
    dialect: c?.dialect ?? 'American English',
    published: item?.published ?? false,
    text: {
      en: c ? blockOf(c) : { ...emptyBlock(), language: 'English' },
      ko: blockOf(c?.ko),
      ja: blockOf(c?.ja),
      zh: blockOf(c?.zh),
      ar: blockOf(c?.ar),
    },
  };
}

const cleanList = (v: string[]) => v.map((s) => s.trim()).filter(Boolean);
const isEmptyBlock = (b: Block) =>
  (Object.keys(b) as (keyof Block)[]).every((k) => {
    const v = b[k];
    return isListKey(k) ? !cleanList(v as string[]).length : !String(v).trim();
  });

const trimBlock = (b: Block) => {
  const out = {
    name: b.name.trim(),
    city: b.city.trim(),
    country: b.country.trim(),
    occupation: b.occupation.trim(),
    bio: b.bio.trim(),
    interests: cleanList(b.interests),
    personality: b.personality.trim(),
    relationshipStyle: b.relationshipStyle.trim(),
    conversationStyle: b.conversationStyle.trim(),
    language: b.language.trim(),
  };
  const sampleLines = cleanList(b.sampleLines);
  const neverDo = cleanList(b.neverDo);
  return {
    ...out,
    ...(b.openingLine.trim() ? { openingLine: b.openingLine.trim() } : {}),
    ...(b.backstory.trim() ? { backstory: b.backstory.trim() } : {}),
    ...(sampleLines.length ? { sampleLines } : {}),
    ...(neverDo.length ? { neverDo } : {}),
  };
};


/** 폼 → 저장할 캐릭터. 문제가 있으면 한국어 오류 목록 */
function buildCharacter(form: Form, original: AiCharacter | undefined): { character?: AiCharacter; errors: string[] } {
  const errors: string[] = [];
  const en = trimBlock(form.text.en);
  for (const f of TEXT_FIELDS) {
    if (f.required && !en[f.key as keyof typeof en]) errors.push(`English: ${f.label}을(를) 입력해 주세요.`);
  }
  const id = form.id.trim();
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id) || id.startsWith('my-')) {
    errors.push('ID는 영어 소문자·숫자·-·_ 로 1~64자, my- 로 시작할 수 없어요.');
  }
  const age = Number(form.age);
  if (!Number.isInteger(age) || age < 18) errors.push('나이는 18 이상의 정수여야 해요.');
  if (!form.dialect.trim()) errors.push('방언/억양(dialect)을 입력해 주세요.');

  const localized: Partial<Record<'ko' | 'ja' | 'zh' | 'ar', ReturnType<typeof trimBlock>>> = {};
  for (const lang of ['ko', 'ja', 'zh', 'ar'] as const) {
    const b = form.text[lang];
    if (isEmptyBlock(b)) continue;
    const t = trimBlock(b);
    const missing = TEXT_FIELDS.filter((f) => f.required && !t[f.key as keyof typeof t]).map((f) => f.label);
    if (missing.length) errors.push(`${LANG_LABEL[lang]}: ${missing.join(', ')} 이(가) 비어 있어요. (탭을 모두 비우면 영어로 표시돼요)`);
    localized[lang] = t;
  }

  // 원래 데이터의 알 수 없는 필드는 그대로 둔다
  const base: Record<string, unknown> = { ...(original ?? {}) };
  for (const k of ['ko', 'ja', 'zh', 'ar', 'openingLine', 'backstory', 'sampleLines', 'neverDo', 'imageUrl', 'videoUrl', 'visualStyle', 'worldId'] as const) delete base[k];
  const character = {
    ...base,
    ...en,
    id,
    gender: form.gender,
    age,
    dialect: form.dialect.trim(),
    portrait: form.portrait,
    isAi: true as const,
    ...(form.visualStyle ? { visualStyle: form.visualStyle } : {}),
    ...(form.worldId ? { worldId: form.worldId } : {}),
    ...(form.imageUrl ? { imageUrl: form.imageUrl } : {}),
    ...(form.videoUrl ? { videoUrl: form.videoUrl } : {}),
    ...localized,
  };
  if (errors.length) return { errors };
  const parsed = aiCharacterSchema.safeParse(character);
  if (!parsed.success) return { errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  return { character: parsed.data, errors: [] };
}

/** 아랍어: 화면 문구는 쉬운 표준어, 대사는 구어 (번역 요청 note 는 500자 제한) */
const AR_NOTE = ' Arabic: display fields in light MSA; openingLine and sampleLines in casual spoken white-dialect Arabic (WhatsApp style), first person matching the character gender.';

const SPEECH_NOTE: Record<string, string> = {
  auto: "The openingLine and sampleLines are the character's own chat messages to the user. Pick the speech level (e.g. Korean 반말 vs 존댓말, Japanese casual vs polite) that matches the character's personality and the tone of the English line.",
  casual: "The openingLine and sampleLines are the character's own chat messages to the user. Use casual, intimate speech (Korean 반말, Japanese タメ口, Chinese casual).",
  polite: "The openingLine and sampleLines are the character's own chat messages to the user. Use polite but warm speech (Korean 존댓말 해요체, Japanese 丁寧語/です・ます, Chinese polite).",
};

export function CharacterEditor({ id }: { id?: string }) {
  const isNew = !id;
  const { data, error, loading, reload } = useLoad(
    () =>
      Promise.all([
        id ? api.get<AdminCharacter>(`/characters/${encodeURIComponent(id)}`) : Promise.resolve(undefined),
        api.get<{ worlds: AdminWorld[] }>('/worlds'),
      ]),
    [id],
  );
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data || loading) return <Loading />;
  return <EditorForm key={data[0]?.updatedAt ?? 'new'} item={data[0]} worlds={data[1].worlds} isNew={isNew} />;
}

function EditorForm({ item, worlds, isNew }: { item?: AdminCharacter; worlds: AdminWorld[]; isNew: boolean }) {
  const initial = useMemo(() => toForm(item), [item]);
  const [form, setForm] = useState<Form>(initial);
  const [saved, setSaved] = useState<Form>(initial);
  const [lang, setLang] = useState<Lang>('ko');
  const [errors, setErrors] = useState<string[]>([]);
  const [translating, setTranslating] = useState(false);
  const [speech, setSpeech] = useState('auto');
  const [current, setCurrent] = useState<AdminCharacter | undefined>(item);
  const { run, busy } = useAction();
  const { toast, confirm } = useUi();
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setText = (l: Lang, k: keyof Block, v: string | string[]) =>
    setForm((f) => ({ ...f, text: { ...f.text, [l]: { ...f.text[l], [k]: v } } }));

  const save = async () => {
    const { character, errors: errs } = buildCharacter(form, current?.character);
    setErrors(errs);
    if (!character) {
      toast('error', '입력값을 확인해 주세요.');
      return;
    }
    if (isNew) {
      const exists = await api.get(`/characters/${encodeURIComponent(character.id)}`).then(
        () => true,
        () => false,
      );
      if (exists) {
        setErrors([`ID "${character.id}" 은(는) 이미 있어요. 다른 ID를 써 주세요.`]);
        toast('error', '이미 있는 ID예요.');
        return;
      }
    }
    const result = await run(
      () => api.put<AdminCharacter>(`/characters/${encodeURIComponent(character.id)}`, { character, published: form.published }),
      isNew ? '새 캐릭터를 만들었어요.' : '저장했어요. 앱에 1분 안에 반영돼요.',
    );
    if (!result) return;
    const next = toForm(result);
    setCurrent(result);
    setForm(next);
    setSaved(next);
    if (isNew) {
      navigate(`characters/${result.character.id}`, { force: true });
    }
  };

  const remove = async () => {
    if (!current) return;
    const ok = await confirm({
      title: '캐릭터를 삭제할까요?',
      body: (
        <p>
          <b>{current.character.ko?.name ?? current.character.name}</b> ({current.character.id}) 을(를) 삭제하면 앱에서 바로 사라지고 되돌릴 수 없어요.
          잠시 내리려면 삭제 대신 <b>숨김</b>을 쓰세요.
        </p>
      ),
      danger: true,
      confirmLabel: '삭제',
    });
    if (!ok) return;
    const done = await run(() => api.del(`/characters/${encodeURIComponent(current.character.id)}`).then(() => true), '삭제했어요.');
    if (done) {
      setSaved(form);
      navigate('characters', { force: true });
    }
  };

  const translate = async (target: 'ko' | 'ja' | 'zh' | 'ar') => {
    const en = form.text.en;
    const fields: Record<string, string | string[]> = {};
    for (const f of TEXT_FIELDS) if (en[f.key].trim()) fields[f.key] = en[f.key].trim();
    for (const k of LIST_KEYS) {
      const list = cleanList(en[k]);
      if (list.length) fields[k] = list;
    }
    if (!Object.keys(fields).length) {
      toast('error', '먼저 English 탭을 채워 주세요.');
      return;
    }
    if (!isEmptyBlock(form.text[target])) {
      const ok = await confirm({
        title: `${LANG_LABEL[target]} 내용을 덮어쓸까요?`,
        body: <p>지금 입력된 {LANG_LABEL[target]} 내용이 자동 번역 결과로 바뀌어요. 저장하기 전까지는 앱에 반영되지 않아요.</p>,
        confirmLabel: '번역해서 덮어쓰기',
      });
      if (!ok) return;
    }
    setTranslating(true);
    try {
      const res = await api.post<{ fields: Record<string, string | string[]> }>('/translate', {
        target,
        fields,
        note: SPEECH_NOTE[speech] + (target === 'ar' ? AR_NOTE : ''),
      });
      setForm((f) => {
        const b = { ...f.text[target] };
        for (const [k, v] of Object.entries(res.fields)) {
          if (isListKey(k) && Array.isArray(v)) b[k] = v;
          else if (typeof v === 'string' && k in b) (b as Record<string, unknown>)[k] = v;
        }
        return { ...f, text: { ...f.text, [target]: b } };
      });
      toast('ok', `${LANG_LABEL[target]} 번역을 채웠어요. 검토한 뒤 저장해 주세요.`);
    } catch (e) {
      toast('error', errorText(e));
    } finally {
      setTranslating(false);
    }
  };

  // 앱 미리보기 (한국어 → 없으면 영어)
  const ko = isEmptyBlock(form.text.ko) ? form.text.en : form.text.ko;
  const previewImage = fileUrl(form.imageUrl) ?? bundledPortrait(form.portrait);
  const block = form.text[lang];
  const title = isNew ? '새 캐릭터' : (current?.character.ko?.name ?? current?.character.name ?? '');

  return (
    <>
      <PageHeader
        title={title}
        sub={
          <>
            <Link to="characters">← 캐릭터 목록</Link>
            {current && <> · ID <code>{current.character.id}</code> · 마지막 수정 {formatDate(current.updatedAt, true)}</>}
            {dirty && <span className="adm-badge adm-badge--warn">저장 안 됨</span>}
          </>
        }
        actions={
          <>
            <Toggle checked={form.published} onChange={(v) => set('published', v)} label={form.published ? '앱에 공개' : '숨김'} />
            {!isNew && (
              <button className="adm-btn adm-btn--danger-ghost" onClick={() => void remove()} disabled={busy}>
                삭제
              </button>
            )}
            <button className="adm-btn adm-btn--primary" onClick={() => void save()} disabled={busy || (!dirty && !isNew)}>
              {busy ? '저장 중…' : '저장'}
            </button>
          </>
        }
      />
      <ContentNote />
      {errors.length > 0 && (
        <div className="adm-error-box" role="alert">
          <p>저장하기 전에 확인해 주세요:</p>
          <ul>
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="adm-editor">
        <div className="adm-editor__main">
          <section className="adm-card">
            <h2 className="adm-card__title">기본 정보</h2>
            <div className="adm-grid">
              <Field label="ID" required hint={isNew ? '영어 소문자·숫자·-·_ (만든 뒤에는 바꿀 수 없어요)' : '만든 뒤에는 바꿀 수 없어요'}>
                <TextInput value={form.id} onChange={(v) => set('id', v.toLowerCase())} disabled={!isNew} placeholder="예: hana" maxLength={64} />
              </Field>
              <Field label="성별" required>
                <select className="adm-input" value={form.gender} onChange={(e) => set('gender', e.target.value as Form['gender'])}>
                  <option value="FEMALE">여성 (Him 사용자에게 추천)</option>
                  <option value="MALE">남성 (Her 사용자에게 추천)</option>
                </select>
              </Field>
              <Field label="나이" required>
                <input className="adm-input" type="number" min={18} value={form.age} onChange={(e) => set('age', e.target.value)} />
              </Field>
              <Field label="그림체">
                <select className="adm-input" value={form.visualStyle} onChange={(e) => set('visualStyle', e.target.value as Form['visualStyle'])}>
                  <option value="">지정 안 함</option>
                  <option value="REALISTIC">실사풍 (REALISTIC)</option>
                  <option value="ILLUSTRATED">일러스트·웹툰풍 (ILLUSTRATED)</option>
                </select>
              </Field>
              <Field label="세계관">
                <select className="adm-input" value={form.worldId} onChange={(e) => set('worldId', e.target.value)}>
                  <option value="">없음</option>
                  {worlds.map((w) => (
                    <option key={w.world.id} value={w.world.id}>
                      {w.world.ko?.name ?? w.world.name} ({w.world.id}){w.published ? '' : ' · 숨김'}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="방언/억양 (dialect)" required hint="예: American English">
                <TextInput value={form.dialect} onChange={(v) => set('dialect', v)} />
              </Field>
            </div>
          </section>

          <section className="adm-card">
            <div className="adm-card__head">
              <h2 className="adm-card__title">소개 문구</h2>
              <Tabs
                tabs={(['en', 'ko', 'ja', 'zh', 'ar'] as const).map((l) => ({
                  key: l,
                  label: (
                    <>
                      {LANG_LABEL[l]}
                      {l !== 'en' && <span className={`adm-dot${isEmptyBlock(form.text[l]) ? '' : ' is-on'}`} />}
                    </>
                  ),
                }))}
                active={lang}
                onChange={setLang}
              />
            </div>
            {lang !== 'en' && (
              <div className="adm-translate-bar">
                <span className="adm-muted">
                  {isEmptyBlock(block)
                    ? `비어 있으면 앱에서 영어로 보여요.`
                    : `앱 언어가 ${LANG_LABEL[lang]}일 때 이 내용이 보여요.`}
                </span>
                <label className="adm-inline">
                  첫 대사 말투
                  <select className="adm-input adm-input--sm" value={speech} onChange={(e) => setSpeech(e.target.value)}>
                    <option value="auto">자동 (성격에 맞게)</option>
                    <option value="casual">반말·편한 말투</option>
                    <option value="polite">존댓말</option>
                  </select>
                </label>
                <button className="adm-btn adm-btn--sm adm-btn--accent" disabled={translating} onClick={() => void translate(lang)}>
                  {translating ? '번역 중… (몇 초 걸려요)' : '영어에서 자동 번역 (AI 설정 포함)'}
                </button>
                {!isEmptyBlock(block) && (
                  <button className="adm-btn adm-btn--sm adm-btn--ghost" onClick={() => setForm((f) => ({ ...f, text: { ...f.text, [lang]: emptyBlock() } }))}>
                    이 언어 비우기
                  </button>
                )}
              </div>
            )}
            <div className="adm-grid" lang={lang} dir={lang === 'ar' ? 'rtl' : undefined}>
              {TEXT_FIELDS.map((f) => (
                <Field key={f.key} label={f.label} required={f.required && (lang === 'en' || !isEmptyBlock(block))} hint={f.hint} wide={f.multiline}>
                  <TextInput
                    value={block[f.key]}
                    onChange={(v) => setText(lang, f.key, v)}
                    multiline={f.multiline}
                    rows={f.rows}
                    placeholder={lang === 'en' ? undefined : form.text.en[f.key]}
                  />
                </Field>
              ))}
              <Field label="관심사" wide hint="Enter 또는 쉼표로 추가. 3~5개를 구체적으로 (음악보다 '새벽 라디오, LP 수집').">
                <ChipsInput value={block.interests} onChange={(v) => setText(lang, 'interests', v)} placeholder={lang === 'en' ? 'Movies, Coffee…' : form.text.en.interests.join(', ')} />
              </Field>
            </div>

            <div className="adm-ai-only">
              <h3 className="adm-ai-only__title">
                AI 전용 설정 <span className="adm-badge">앱에는 안 보여요</span>
              </h3>
              <p className="adm-field__hint">
                대화할 때 AI에게만 전달돼요. 캐릭터가 성격이나 설정에서 벗어나지 않게 붙잡아 줘요. 비워 두면 위 내용만으로 대화해요.
                {lang !== 'en' && ' 이 언어 칸이 비어 있으면 English 내용을 써요.'}
              </p>
              <div className="adm-grid" lang={lang} dir={lang === 'ar' ? 'rtl' : undefined}>
                <Field label="상세 설정 (배경·현재 상황)" wide hint={`카드 소개보다 자세한 배경: 과거, 지금 처한 상황, 숨기는 것, 사용자와의 관계 등. 300~800자 정도면 충분해요. (${block.backstory.length}/2000)`}>
                  <TextInput
                    value={block.backstory}
                    onChange={(v) => setText(lang, 'backstory', v.slice(0, 2000))}
                    multiline
                    rows={5}
                    placeholder={lang === 'en' ? undefined : form.text.en.backstory}
                  />
                </Field>
                <Field label="말투 예시" wide hint={`한 줄에 하나, 최대 6줄. 캐릭터가 실제로 할 법한 대사 2~4개. AI는 그대로 반복하지 않고 말투만 따라 해요. (${cleanList(block.sampleLines).length}/6)`}>
                  <LinesInput
                    value={block.sampleLines}
                    onChange={(v) => setText(lang, 'sampleLines', v)}
                    max={6}
                    placeholder={lang === 'en' ? 'Wait, you actually remembered? ...Okay, that is kind of sweet.' : form.text.en.sampleLines.join('\n') || '예: 잠깐, 그걸 기억하고 있었어요? …좀 감동인데요.'}
                  />
                </Field>
                <Field label="절대 하지 않는 것" wide hint={`한 줄에 하나, 최대 8줄. 예: 반말로 바꾸지 않는다 / 자기가 배우라는 걸 부정하지 않는다 / 사용자에게 설교하지 않는다. (${cleanList(block.neverDo).length}/8)`}>
                  <LinesInput
                    value={block.neverDo}
                    onChange={(v) => setText(lang, 'neverDo', v)}
                    max={8}
                    placeholder={lang === 'en' ? 'Never drops the polite tone' : form.text.en.neverDo.join('\n') || '예: 존댓말을 반말로 바꾸지 않는다'}
                  />
                </Field>
              </div>
            </div>
          </section>
        </div>

        <aside className="adm-editor__side">
          <section className="adm-card">
            <h2 className="adm-card__title">앱 미리보기</h2>
            <div className="adm-app-card">
              <div className="adm-app-card__img">
                {previewImage ? <img src={previewImage} alt="" /> : <span>{form.portrait}</span>}
                {form.videoUrl && <span className="adm-app-card__video">▶ 영상</span>}
              </div>
              <div className="adm-app-card__body">
                <strong>
                  {ko.name || '이름'} <span>{form.age}</span>
                </strong>
                <span className="adm-app-card__meta">
                  {ko.occupation || '직업'} · {ko.city || '도시'}
                </span>
                <p>{ko.bio || '소개 문구가 여기에 2줄까지 보여요.'}</p>
              </div>
            </div>
            <p className="adm-field__hint">앱 그리드 카드 모양 (한국어, 없으면 영어)</p>
          </section>

          <section className="adm-card">
            <h2 className="adm-card__title">대표 이미지</h2>
            <MediaField
              kind="image"
              value={form.imageUrl}
              onChange={(v) => set('imageUrl', v)}
              fallback={bundledPortrait(form.portrait)}
              fallbackLabel={`앱 기본 이미지: ${form.portrait}`}
            />
            <Field label="앱 기본 이미지 키 (portrait)" hint="올린 이미지가 없을 때 이 그림을 써요.">
              <select className="adm-input" value={form.portrait} onChange={(e) => set('portrait', e.target.value)}>
                {!PORTRAIT_KEYS.includes(form.portrait) && <option value={form.portrait}>{form.portrait}</option>}
                {PORTRAIT_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </Field>
          </section>

          <section className="adm-card">
            <h2 className="adm-card__title">프로필 영상</h2>
            <MediaField kind="video" value={form.videoUrl} onChange={(v) => set('videoUrl', v)} />
            <p className="adm-field__hint">10초 내외 영상. 끝나면 바로 대화로 이어져요.</p>
          </section>
        </aside>
      </div>
    </>
  );
}

/** 한 줄에 하나씩 입력하는 목록 (문장에 쉼표가 들어가도 된다) */
function LinesInput({ value, onChange, max, placeholder }: { value: string[]; onChange: (v: string[]) => void; max: number; placeholder?: string }) {
  return (
    <textarea
      className="adm-input"
      rows={Math.min(Math.max(value.length + 1, 3), max + 1)}
      value={value.join('\n')}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value.split('\n').slice(0, max).map((l) => l.slice(0, 200)))}
    />
  );
}
