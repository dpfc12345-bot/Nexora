import { characterWorldSchema, type AdminWorld, type CharacterWorld } from '@nexora/shared';
import { useMemo, useState } from 'react';
import { api, errorText } from '../api';
import { worldCover } from '../portraits';
import {
  ContentNote,
  ErrorBox,
  Field,
  Link,
  ListInput,
  Loading,
  MediaField,
  PageHeader,
  Tabs,
  TextInput,
  Toggle,
  formatDate,
  moveItem,
  navigate,
  useAction,
  useLoad,
  useUi,
  useUnsavedGuard,
} from '../ui';

/* ───────── 목록 ───────── */

export function WorldsPage() {
  const { data, error, loading, reload, setData } = useLoad(() => api.get<{ worlds: AdminWorld[] }>('/worlds').then((r) => r.worlds), []);
  const { run, busy } = useAction();
  const { confirm } = useUi();

  const persistOrder = async (next: AdminWorld[]) => {
    const prev = data ?? [];
    setData(next);
    const ok = await run(() => api.post('/worlds/reorder', { ids: next.map((w) => w.world.id) }).then(() => true), '순서를 저장했어요.');
    if (ok === undefined) setData(prev);
  };

  const togglePublished = async (w: AdminWorld) => {
    const saved = await run(
      () => api.put<AdminWorld>(`/worlds/${encodeURIComponent(w.world.id)}`, { world: w.world, published: !w.published }),
      w.published ? '세계관을 숨겼어요.' : '세계관을 공개했어요.',
    );
    if (saved) setData((d) => d?.map((x) => (x.world.id === w.world.id ? saved : x)));
  };

  const remove = async (w: AdminWorld) => {
    const ok = await confirm({
      title: '세계관을 삭제할까요?',
      body: (
        <p>
          <b>{w.world.ko?.name ?? w.world.name}</b> ({w.world.id}) 을(를) 삭제하면 되돌릴 수 없어요.
          {w.characterCount > 0 && <> 이 세계관에 캐릭터 {w.characterCount}명이 있어서 지금은 삭제할 수 없어요.</>}
        </p>
      ),
      danger: true,
      confirmLabel: '삭제',
    });
    if (!ok) return;
    const done = await run(() => api.del(`/worlds/${encodeURIComponent(w.world.id)}`).then(() => true), '삭제했어요.');
    if (done) setData((d) => d?.filter((x) => x.world.id !== w.world.id));
  };

  return (
    <>
      <PageHeader
        title="세계관"
        sub="캐릭터가 속한 이야기 배경. 앱의 세계관 소개와 캐릭터 대화에 쓰여요."
        actions={
          <button className="adm-btn adm-btn--primary" onClick={() => navigate('worlds/new')}>
            + 새 세계관
          </button>
        }
      />
      <ContentNote />
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && (
        <div className="adm-world-list">
          {data.map((w, i) => {
            const cover = worldCover(w.world);
            return (
              <article key={w.world.id} className={`adm-world${w.published ? '' : ' is-hidden'}`}>
                <div className="adm-world__cover">{cover ? <img src={cover} alt="" /> : <span>표지 없음</span>}</div>
                <div className="adm-world__body">
                  <div className="adm-world__title">
                    <Link to={`worlds/${w.world.id}`}>
                      <strong>{w.world.ko?.name ?? w.world.name}</strong>
                    </Link>
                    <span className="adm-muted adm-small">
                      {w.world.name} · <code>{w.world.id}</code>
                    </span>
                  </div>
                  <span className="adm-muted">{w.world.ko?.genre ?? w.world.genre}</span>
                  <p>{w.world.ko?.tagline ?? w.world.tagline}</p>
                  <div className="adm-world__meta">
                    <span className="adm-badge">캐릭터 {w.characterCount}명</span>
                    {(['ko', 'ja', 'zh'] as const).map((l) => (
                      <span key={l} className={`adm-lang${w.world[l] ? ' is-on' : ''}`}>
                        {l.toUpperCase()}
                      </span>
                    ))}
                    <span className="adm-lang is-on">AR</span>
                    <span className="adm-muted adm-small">수정 {formatDate(w.updatedAt)}</span>
                  </div>
                </div>
                <div className="adm-world__actions">
                  <Toggle checked={w.published} disabled={busy} onChange={() => void togglePublished(w)} label={w.published ? '공개' : '숨김'} />
                  <div className="adm-row">
                    <button className="adm-icon-btn" aria-label="위로" disabled={busy || i === 0} onClick={() => void persistOrder(moveItem(data, i, i - 1))}>
                      ↑
                    </button>
                    <button
                      className="adm-icon-btn"
                      aria-label="아래로"
                      disabled={busy || i === data.length - 1}
                      onClick={() => void persistOrder(moveItem(data, i, i + 1))}
                    >
                      ↓
                    </button>
                    <Link to={`worlds/${w.world.id}`} className="adm-btn adm-btn--sm">
                      편집
                    </Link>
                    <button className="adm-btn adm-btn--sm adm-btn--danger-ghost" disabled={busy} onClick={() => void remove(w)}>
                      삭제
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

/* ───────── 편집 ───────── */

type Lang = 'en' | 'ar' | 'ko' | 'ja' | 'zh';
type Copy = { name: string; genre: string; tagline: string; setting: string; premise: string; rules: string[] };
type Form = { id: string; imageUrl?: string; published: boolean; text: Record<Lang, Copy> };

const LANG_LABEL: Record<Lang, string> = { en: 'English (기본)', ar: 'العربية (필수)', ko: '한국어', ja: '日本語', zh: '中文' };
const COPY_FIELDS: { key: Exclude<keyof Copy, 'rules'>; label: string; multiline?: boolean; rows?: number }[] = [
  { key: 'name', label: '이름' },
  { key: 'genre', label: '장르' },
  { key: 'tagline', label: '한 줄 소개', multiline: true, rows: 2 },
  { key: 'setting', label: '배경 (setting)', multiline: true, rows: 3 },
  { key: 'premise', label: '도입 이야기 (premise)', multiline: true, rows: 4 },
];

const emptyCopy = (): Copy => ({ name: '', genre: '', tagline: '', setting: '', premise: '', rules: [] });
const copyOf = (c: Partial<Copy> | undefined): Copy =>
  c
    ? { name: c.name ?? '', genre: c.genre ?? '', tagline: c.tagline ?? '', setting: c.setting ?? '', premise: c.premise ?? '', rules: [...(c.rules ?? [])] }
    : emptyCopy();
const isEmptyCopy = (c: Copy) => !c.rules.some((r) => r.trim()) && COPY_FIELDS.every((f) => !c[f.key].trim());
const trimCopy = (c: Copy): Copy => ({
  name: c.name.trim(),
  genre: c.genre.trim(),
  tagline: c.tagline.trim(),
  setting: c.setting.trim(),
  premise: c.premise.trim(),
  rules: c.rules.map((r) => r.trim()).filter(Boolean),
});

function toForm(w: AdminWorld | undefined): Form {
  return {
    id: w?.world.id ?? '',
    imageUrl: w?.world.imageUrl,
    published: w?.published ?? false,
    text: { en: copyOf(w?.world), ar: copyOf(w?.world.ar), ko: copyOf(w?.world.ko), ja: copyOf(w?.world.ja), zh: copyOf(w?.world.zh) },
  };
}

function buildWorld(form: Form): { world?: CharacterWorld; errors: string[] } {
  const errors: string[] = [];
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(form.id.trim())) errors.push('ID는 영어 소문자·숫자·- 로 1~40자여야 해요.');
  const check = (lang: Lang, c: Copy) => {
    const missing = COPY_FIELDS.filter((f) => !c[f.key]).map((f) => f.label);
    if (missing.length) errors.push(`${LANG_LABEL[lang]}: ${missing.join(', ')} 이(가) 비어 있어요.`);
  };
  const en = trimCopy(form.text.en);
  const ar = trimCopy(form.text.ar);
  check('en', en);
  check('ar', ar);
  const extra: Partial<Record<'ko' | 'ja' | 'zh', Copy>> = {};
  for (const l of ['ko', 'ja', 'zh'] as const) {
    if (isEmptyCopy(form.text[l])) continue;
    extra[l] = trimCopy(form.text[l]);
    check(l, extra[l]);
  }
  if (errors.length) return { errors };
  const parsed = characterWorldSchema.safeParse({
    ...en,
    id: form.id.trim(),
    ar,
    ...extra,
    ...(form.imageUrl ? { imageUrl: form.imageUrl } : {}),
  });
  if (!parsed.success) return { errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  return { world: parsed.data, errors: [] };
}

export function WorldEditor({ id }: { id?: string }) {
  const { data, error, loading, reload } = useLoad(
    () => (id ? api.get<{ worlds: AdminWorld[] }>('/worlds').then((r) => r.worlds.find((w) => w.world.id === id) ?? null) : Promise.resolve(undefined)),
    [id],
  );
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading) return <Loading />;
  if (data === null) return <ErrorBox error="세계관을 찾을 수 없어요." />;
  return <WorldForm item={data} />;
}

function WorldForm({ item }: { item?: AdminWorld }) {
  const isNew = !item;
  const initial = useMemo(() => toForm(item), [item]);
  const [form, setForm] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [current, setCurrent] = useState(item);
  const [lang, setLang] = useState<Lang>('ko');
  const [errors, setErrors] = useState<string[]>([]);
  const [translating, setTranslating] = useState(false);
  const { run, busy } = useAction();
  const { toast, confirm } = useUi();
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);

  const setCopy = (l: Lang, k: keyof Copy, v: string | string[]) =>
    setForm((f) => ({ ...f, text: { ...f.text, [l]: { ...f.text[l], [k]: v } } }));

  const save = async () => {
    const { world, errors: errs } = buildWorld(form);
    setErrors(errs);
    if (!world) {
      toast('error', '입력값을 확인해 주세요.');
      return;
    }
    if (isNew) {
      const all = await api.get<{ worlds: AdminWorld[] }>('/worlds').catch(() => ({ worlds: [] as AdminWorld[] }));
      if (all.worlds.some((w) => w.world.id === world.id)) {
        setErrors([`ID "${world.id}" 은(는) 이미 있어요.`]);
        toast('error', '이미 있는 ID예요.');
        return;
      }
    }
    const result = await run(
      () => api.put<AdminWorld>(`/worlds/${encodeURIComponent(world.id)}`, { world, published: form.published }),
      isNew ? '새 세계관을 만들었어요.' : '저장했어요. 앱에 1분 안에 반영돼요.',
    );
    if (!result) return;
    const next = toForm(result);
    setCurrent(result);
    setForm(next);
    setSaved(next);
    if (isNew) navigate(`worlds/${result.world.id}`, { force: true });
  };

  const remove = async () => {
    if (!current) return;
    const ok = await confirm({
      title: '세계관을 삭제할까요?',
      body: <p>삭제하면 되돌릴 수 없어요. 이 세계관에 속한 캐릭터가 있으면 삭제되지 않아요.</p>,
      danger: true,
      confirmLabel: '삭제',
    });
    if (!ok) return;
    const done = await run(() => api.del(`/worlds/${encodeURIComponent(current.world.id)}`).then(() => true), '삭제했어요.');
    if (done) {
      setSaved(form);
      navigate('worlds', { force: true });
    }
  };

  const translate = async (target: 'ko' | 'ja' | 'zh' | 'ar') => {
    const en = trimCopy(form.text.en);
    const fields: Record<string, string | string[]> = {};
    for (const f of COPY_FIELDS) if (en[f.key]) fields[f.key] = en[f.key];
    if (en.rules.length) fields.rules = en.rules;
    if (!Object.keys(fields).length) {
      toast('error', '먼저 English 탭을 채워 주세요.');
      return;
    }
    if (!isEmptyCopy(form.text[target])) {
      const ok = await confirm({
        title: `${LANG_LABEL[target]} 내용을 덮어쓸까요?`,
        body: <p>지금 입력된 내용이 자동 번역 결과로 바뀌어요. 저장하기 전까지는 앱에 반영되지 않아요.</p>,
        confirmLabel: '번역해서 덮어쓰기',
      });
      if (!ok) return;
    }
    setTranslating(true);
    try {
      const res = await api.post<{ fields: Record<string, string | string[]> }>('/translate', {
        target,
        fields,
        note: 'This is a story world description shown on a world intro card. Keep a narrative, evocative tone; rules are short sentences.',
      });
      setForm((f) => {
        const c = { ...f.text[target] };
        for (const [k, v] of Object.entries(res.fields)) {
          if (k === 'rules' && Array.isArray(v)) c.rules = v;
          else if (typeof v === 'string' && k in c) (c as Record<string, unknown>)[k] = v;
        }
        return { ...f, text: { ...f.text, [target]: c } };
      });
      toast('ok', `${LANG_LABEL[target]} 번역을 채웠어요. 검토한 뒤 저장해 주세요.`);
    } catch (e) {
      toast('error', errorText(e));
    } finally {
      setTranslating(false);
    }
  };

  const copy = form.text[lang];
  const cover = form.imageUrl ? undefined : worldCover({ id: form.id });
  const preview = isEmptyCopy(form.text.ko) ? form.text.en : form.text.ko;

  return (
    <>
      <PageHeader
        title={isNew ? '새 세계관' : (current?.world.ko?.name ?? current?.world.name ?? '')}
        sub={
          <>
            <Link to="worlds">← 세계관 목록</Link>
            {current && <> · ID <code>{current.world.id}</code> · 캐릭터 {current.characterCount}명 · 마지막 수정 {formatDate(current.updatedAt, true)}</>}
            {dirty && <span className="adm-badge adm-badge--warn">저장 안 됨</span>}
          </>
        }
        actions={
          <>
            <Toggle checked={form.published} onChange={(v) => setForm((f) => ({ ...f, published: v }))} label={form.published ? '앱에 공개' : '숨김'} />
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
              <Field label="ID" required hint={isNew ? '영어 소문자·숫자·- (만든 뒤에는 바꿀 수 없어요)' : '만든 뒤에는 바꿀 수 없어요'}>
                <TextInput value={form.id} disabled={!isNew} maxLength={40} placeholder="예: moonlit-academy" onChange={(v) => setForm((f) => ({ ...f, id: v.toLowerCase() }))} />
              </Field>
            </div>
          </section>
          <section className="adm-card">
            <div className="adm-card__head">
              <h2 className="adm-card__title">소개 문구</h2>
              <Tabs
                tabs={(['en', 'ar', 'ko', 'ja', 'zh'] as const).map((l) => ({
                  key: l,
                  label: (
                    <>
                      {LANG_LABEL[l]}
                      {l !== 'en' && <span className={`adm-dot${isEmptyCopy(form.text[l]) ? '' : ' is-on'}`} />}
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
                  {lang === 'ar' ? '아랍어는 꼭 채워야 해요.' : isEmptyCopy(copy) ? '비어 있으면 앱에서 영어로 보여요.' : `앱 언어가 ${LANG_LABEL[lang]}일 때 이 내용이 보여요.`}
                </span>
                <button className="adm-btn adm-btn--sm adm-btn--accent" disabled={translating} onClick={() => void translate(lang)}>
                  {translating ? '번역 중… (몇 초 걸려요)' : '영어에서 자동 번역'}
                </button>
                {lang !== 'ar' && !isEmptyCopy(copy) && (
                  <button className="adm-btn adm-btn--sm adm-btn--ghost" onClick={() => setForm((f) => ({ ...f, text: { ...f.text, [lang]: emptyCopy() } }))}>
                    이 언어 비우기
                  </button>
                )}
              </div>
            )}
            <div className="adm-grid" lang={lang} dir={lang === 'ar' ? 'rtl' : undefined}>
              {COPY_FIELDS.map((f) => (
                <Field key={f.key} label={f.label} required={lang === 'en' || lang === 'ar' || !isEmptyCopy(copy)} wide={f.multiline}>
                  <TextInput value={copy[f.key]} multiline={f.multiline} rows={f.rows} placeholder={lang === 'en' ? undefined : form.text.en[f.key]} onChange={(v) => setCopy(lang, f.key, v)} />
                </Field>
              ))}
              <Field label="세계관 규칙 (최대 10개)" wide hint="캐릭터 대화에서 지키는 이 세계의 규칙">
                <ListInput value={copy.rules} onChange={(v) => setCopy(lang, 'rules', v)} max={10} />
              </Field>
            </div>
          </section>
        </div>
        <aside className="adm-editor__side">
          <section className="adm-card">
            <h2 className="adm-card__title">표지 이미지</h2>
            <MediaField kind="image" value={form.imageUrl} onChange={(v) => setForm((f) => ({ ...f, imageUrl: v }))} fallback={cover} fallbackLabel="표지 없음 (앱 기본 표지가 없는 세계관)" />
          </section>
          <section className="adm-card">
            <h2 className="adm-card__title">앱 미리보기</h2>
            <div className="adm-world-preview">
              {(worldCover({ id: form.id, imageUrl: form.imageUrl }) ?? cover) && <img src={worldCover({ id: form.id, imageUrl: form.imageUrl })} alt="" />}
              <div>
                <span className="adm-world-preview__genre">{preview.genre || '장르'}</span>
                <strong>{preview.name || '세계관 이름'}</strong>
                <p>{preview.tagline || '한 줄 소개'}</p>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
