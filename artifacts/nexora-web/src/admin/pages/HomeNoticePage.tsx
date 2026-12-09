import {
  CONTENT_LOCALES,
  pickText,
  type AdminCharacter,
  type AppSettings,
  type ContentLocale,
  type HomeSettings,
  type LocalizedText,
  type NoticeSettings,
} from '@nexora/shared';
import { useMemo, useState } from 'react';
import { api } from '../api';
import { bundledPortrait, characterImage } from '../portraits';
import { ContentNote, ErrorBox, Loading, PageHeader, Tabs, Toggle, useAction, useLoad, useUnsavedGuard } from '../ui';

export const LOCALE_LABEL: Record<ContentLocale, string> = { ko: '한국어', en: 'English', ja: '日本語', zh: '中文', ar: 'العربية' };
const LOCALE_ORDER: ContentLocale[] = ['ko', 'en', 'ja', 'zh', 'ar'];

/** 앱 기본 문구 (비워 두면 앱이 쓰는 값) */
const HOME_DEFAULTS: Record<ContentLocale, { eyebrow: string; title: string; subtitle: string }> = {
  ko: { eyebrow: '오늘 밤의 JUSTU', title: '새로운 대화.\n익숙한 설렘.', subtitle: '어떤 사람인지 읽어 보고 먼저 인사해 보세요. 모든 캐릭터는 AI가 만든 가상 인물이에요.' },
  en: { eyebrow: 'Tonight on JUSTU', title: 'A new conversation.\nA familiar feeling.', subtitle: 'Read who they are, then say hello. Every character is fictional and AI-generated.' },
  ja: { eyebrow: '今夜のJUSTU', title: '新しい会話。\nなじみのときめき。', subtitle: 'どんな人か読んでから、声をかけてみよう。キャラクターはすべてAIが作った架空の人物です。' },
  zh: { eyebrow: '今夜的 JUSTU', title: '全新的对话，\n熟悉的心动。', subtitle: '先看看 TA 是怎样的人，再打个招呼吧。所有角色均为 AI 生成的虚构人物。' },
  ar: { eyebrow: 'الليلة في JUSTU', title: 'محادثة جديدة.\nإحساس بالألفة.', subtitle: 'اقرأ ملفاتهم، ثم ابدأ محادثة. كل الشخصيات خيالية ومُنشأة بالذكاء الاصطناعي.' },
};
const HERO_DEFAULTS = { all: ['yuna', 'lucien'], forHim: ['yuna'], forHer: ['lucien'] } as const;
const AUDIENCE_LABEL = { all: '선택 전 (전체)', forHim: 'Him (남성 사용자 · 여성 캐릭터)', forHer: 'Her (여성 사용자 · 남성 캐릭터)' } as const;
type Audience = keyof typeof AUDIENCE_LABEL;

/** 빈 문자열은 빼고 보낸다 (빈 칸 = 앱 기본 문구) */
export const cleanText = (t: LocalizedText): LocalizedText => {
  const out: LocalizedText = {};
  for (const l of CONTENT_LOCALES) {
    const v = t[l]?.trim();
    if (v) out[l] = v;
  }
  return out;
};

export function LocalizedInputs({
  value,
  onChange,
  max,
  multiline,
  placeholders,
}: {
  value: LocalizedText;
  onChange: (v: LocalizedText) => void;
  max: number;
  multiline?: boolean;
  placeholders?: Partial<Record<ContentLocale, string>>;
}) {
  return (
    <div className="adm-l10n">
      {LOCALE_ORDER.map((l) => (
        <label key={l} className="adm-l10n__row">
          <span className="adm-l10n__lang">{LOCALE_LABEL[l]}</span>
          {multiline ? (
            <textarea
              className="adm-input"
              rows={2}
              maxLength={max}
              dir={l === 'ar' ? 'rtl' : undefined}
              lang={l}
              value={value[l] ?? ''}
              placeholder={placeholders?.[l]}
              onChange={(e) => onChange({ ...value, [l]: e.target.value })}
            />
          ) : (
            <input
              className="adm-input"
              maxLength={max}
              dir={l === 'ar' ? 'rtl' : undefined}
              lang={l}
              value={value[l] ?? ''}
              placeholder={placeholders?.[l]}
              onChange={(e) => onChange({ ...value, [l]: e.target.value })}
            />
          )}
          <span className="adm-l10n__count">
            {(value[l] ?? '').length}/{max}
          </span>
        </label>
      ))}
    </div>
  );
}

export function HomeNoticePage() {
  const { data, error, loading, reload } = useLoad(
    () =>
      Promise.all([api.get<AppSettings>('/settings'), api.get<{ characters: AdminCharacter[] }>('/characters')]).then(([s, c]) => ({
        settings: s,
        characters: c.characters,
      })),
    [],
  );
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data || loading) return <Loading />;
  return <HomeNoticeForm settings={data.settings} characters={data.characters} />;
}

function HomeNoticeForm({ settings, characters }: { settings: AppSettings; characters: AdminCharacter[] }) {
  const [home, setHome] = useState<HomeSettings>(settings.home);
  const [notice, setNotice] = useState<NoticeSettings>(settings.notice);
  const [savedHome, setSavedHome] = useState(settings.home);
  const [savedNotice, setSavedNotice] = useState(settings.notice);
  const [previewLang, setPreviewLang] = useState<ContentLocale>('ko');
  const [previewAudience, setPreviewAudience] = useState<Audience>('all');
  const homeSave = useAction();
  const noticeSave = useAction();
  const homeDirty = JSON.stringify(home) !== JSON.stringify(savedHome);
  const noticeDirty = JSON.stringify(notice) !== JSON.stringify(savedNotice);
  useUnsavedGuard(homeDirty || noticeDirty);
  const byId = useMemo(() => new Map(characters.map((c) => [c.character.id, c])), [characters]);

  const linkInvalid = Boolean(notice.linkUrl) && !/^https:\/\/[^\s]+\.[^\s]+/.test(notice.linkUrl ?? '');

  const saveHome = async () => {
    const body: HomeSettings = {
      ...home,
      eyebrow: cleanText(home.eyebrow),
      title: cleanText(home.title),
      subtitle: cleanText(home.subtitle),
    };
    const r = await homeSave.run(() => api.put<HomeSettings>('/settings/home', body), '홈 배너를 저장했어요. 앱에 1분 안에 반영돼요.');
    if (r) {
      setHome(r);
      setSavedHome(r);
    }
  };
  const saveNotice = async () => {
    const body: NoticeSettings = { ...notice, text: cleanText(notice.text), linkUrl: notice.linkUrl?.trim() ?? '' };
    const r = await noticeSave.run(() => api.put<NoticeSettings>('/settings/notice', body), '공지를 저장했어요. 앱에 1분 안에 반영돼요.');
    if (r) {
      setNotice(r);
      setSavedNotice(r);
    }
  };

  const setHero = (aud: Audience, ids: string[]) => setHome((h) => ({ ...h, heroCharacters: { ...h.heroCharacters, [aud]: ids } }));

  // 미리보기
  const def = HOME_DEFAULTS[previewLang];
  const eyebrow = pickText(home.eyebrow, previewLang) ?? def.eyebrow;
  const title = pickText(home.title, previewLang) ?? def.title;
  const subtitle = pickText(home.subtitle, previewLang) ?? def.subtitle;
  const heroIds = home.heroCharacters[previewAudience];
  const heroPicked = heroIds.map((id) => byId.get(id)).filter((c): c is AdminCharacter => !!c);
  const heroImgs = heroPicked.length
    ? heroPicked.map((c) => ({ id: c.character.id, src: characterImage(c.character) }))
    : HERO_DEFAULTS[previewAudience].map((k) => ({ id: k, src: bundledPortrait(k) }));
  const noticeText = notice.enabled ? pickText(notice.text, previewLang) : undefined;

  return (
    <>
      <PageHeader title="홈 화면 · 공지" sub="앱 둘러보기 화면 맨 위의 배너와 공지 띠" />
      <ContentNote />
      <div className="adm-editor">
        <div className="adm-editor__main">
          <section className="adm-card">
            <div className="adm-card__head">
              <h2 className="adm-card__title">홈 배너</h2>
              <div className="adm-row">
                {homeDirty && <span className="adm-badge adm-badge--warn">저장 안 됨</span>}
                <button className="adm-btn adm-btn--primary" disabled={!homeDirty || homeSave.busy} onClick={() => void saveHome()}>
                  {homeSave.busy ? '저장 중…' : '배너 저장'}
                </button>
              </div>
            </div>
            <p className="adm-muted adm-small">
              어떤 언어를 비워 두면 영어(없으면 한국어)에 입력한 문구가 대신 보여요. 모든 언어를 비우면 앱 기본 문구(흐린 글씨)가 그대로 나와요.
            </p>
            <h3 className="adm-subtitle">작은 제목 (eyebrow)</h3>
            <LocalizedInputs value={home.eyebrow} max={60} onChange={(v) => setHome((h) => ({ ...h, eyebrow: v }))} placeholders={mapDefaults('eyebrow')} />
            <h3 className="adm-subtitle">큰 제목 (줄바꿈 가능)</h3>
            <LocalizedInputs value={home.title} max={80} multiline onChange={(v) => setHome((h) => ({ ...h, title: v }))} placeholders={mapDefaults('title')} />
            <h3 className="adm-subtitle">설명</h3>
            <LocalizedInputs value={home.subtitle} max={200} multiline onChange={(v) => setHome((h) => ({ ...h, subtitle: v }))} placeholders={mapDefaults('subtitle')} />

            <h3 className="adm-subtitle">배너 캐릭터 그림 (각 최대 2명)</h3>
            <div className="adm-hero-pickers">
              {(Object.keys(AUDIENCE_LABEL) as Audience[]).map((aud) => (
                <HeroPicker
                  key={aud}
                  label={AUDIENCE_LABEL[aud]}
                  ids={home.heroCharacters[aud]}
                  defaults={[...HERO_DEFAULTS[aud]]}
                  characters={characters}
                  onChange={(ids) => setHero(aud, ids)}
                />
              ))}
            </div>
          </section>

          <section className="adm-card">
            <div className="adm-card__head">
              <h2 className="adm-card__title">공지 띠</h2>
              <div className="adm-row">
                {noticeDirty && <span className="adm-badge adm-badge--warn">저장 안 됨</span>}
                <button className="adm-btn adm-btn--primary" disabled={!noticeDirty || noticeSave.busy || linkInvalid} onClick={() => void saveNotice()}>
                  {noticeSave.busy ? '저장 중…' : '공지 저장'}
                </button>
              </div>
            </div>
            <div className="adm-row adm-row--wrap">
              <Toggle checked={notice.enabled} onChange={(v) => setNotice((n) => ({ ...n, enabled: v }))} label={notice.enabled ? '공지 켜짐' : '공지 꺼짐'} />
              <label className="adm-inline">
                분위기
                <select className="adm-input adm-input--sm" value={notice.tone} onChange={(e) => setNotice((n) => ({ ...n, tone: e.target.value as NoticeSettings['tone'] }))}>
                  <option value="info">안내 (중립)</option>
                  <option value="event">이벤트 (분홍)</option>
                  <option value="warning">주의 (노랑)</option>
                </select>
              </label>
            </div>
            <h3 className="adm-subtitle">공지 문구</h3>
            <LocalizedInputs value={notice.text} max={300} multiline onChange={(v) => setNotice((n) => ({ ...n, text: v }))} />
            <h3 className="adm-subtitle">링크 (선택, https만)</h3>
            <input
              className={`adm-input${linkInvalid ? ' is-invalid' : ''}`}
              placeholder="https://…"
              value={notice.linkUrl ?? ''}
              onChange={(e) => setNotice((n) => ({ ...n, linkUrl: e.target.value }))}
            />
            {linkInvalid && <p className="adm-field__error">https:// 로 시작하는 주소만 쓸 수 있어요.</p>}
          </section>
        </div>

        <aside className="adm-editor__side">
          <section className="adm-card adm-sticky">
            <h2 className="adm-card__title">실시간 미리보기</h2>
            <Tabs tabs={LOCALE_ORDER.map((l) => ({ key: l, label: LOCALE_LABEL[l] }))} active={previewLang} onChange={setPreviewLang} />
            <select className="adm-input adm-input--sm" value={previewAudience} onChange={(e) => setPreviewAudience(e.target.value as Audience)}>
              {(Object.keys(AUDIENCE_LABEL) as Audience[]).map((a) => (
                <option key={a} value={a}>
                  {AUDIENCE_LABEL[a]}
                </option>
              ))}
            </select>
            <div className="adm-phone" dir={previewLang === 'ar' ? 'rtl' : 'ltr'} lang={previewLang}>
              {noticeText && (
                <div className={`adm-phone__notice adm-phone__notice--${notice.tone}`}>
                  <span>{notice.tone === 'event' ? '✦' : notice.tone === 'warning' ? '⚠' : '📣'}</span>
                  <span className="adm-phone__notice-text">{noticeText}</span>
                  {notice.linkUrl && <span>›</span>}
                  <span className="adm-muted">×</span>
                </div>
              )}
              <div className="adm-phone__hero">
                <div className="adm-phone__hero-text">
                  <span className="adm-phone__eyebrow">{eyebrow}</span>
                  <strong>{title}</strong>
                  <p>{subtitle}</p>
                </div>
                <div className="adm-phone__hero-art">
                  {heroImgs.map((h) => (h.src ? <img key={h.id} src={h.src} alt="" /> : <span key={h.id}>{h.id}</span>))}
                </div>
              </div>
              <div className="adm-phone__grid">
                {characters
                  .filter((c) => c.published && (previewAudience === 'all' || (previewAudience === 'forHim' ? c.character.gender === 'FEMALE' : c.character.gender === 'MALE')))
                  .slice(0, 4)
                  .map((c) => (
                    <div key={c.character.id} className="adm-phone__card">
                      {characterImage(c.character) && <img src={characterImage(c.character)} alt="" />}
                    </div>
                  ))}
              </div>
            </div>
            {!notice.enabled && <p className="adm-field__hint">공지가 꺼져 있어 앱에 보이지 않아요.</p>}
          </section>
        </aside>
      </div>
    </>
  );
}

const mapDefaults = (k: 'eyebrow' | 'title' | 'subtitle') =>
  Object.fromEntries(LOCALE_ORDER.map((l) => [l, HOME_DEFAULTS[l][k]])) as Record<ContentLocale, string>;

function HeroPicker({
  label,
  ids,
  defaults,
  characters,
  onChange,
}: {
  label: string;
  ids: string[];
  defaults: string[];
  characters: AdminCharacter[];
  onChange: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const byId = new Map(characters.map((c) => [c.character.id, c.character]));
  const needle = q.trim().toLowerCase();
  const options = characters.filter(
    (c) =>
      !ids.includes(c.character.id) &&
      (!needle || [c.character.id, c.character.name, c.character.ko?.name].some((s) => s?.toLowerCase().includes(needle))),
  );
  return (
    <div className="adm-hero-picker">
      <span className="adm-field__label">{label}</span>
      <div className="adm-hero-picker__slots">
        {ids.map((id) => {
          const c = byId.get(id);
          const img = c && characterImage(c);
          return (
            <div key={id} className="adm-hero-slot">
              {img ? <img src={img} alt="" /> : <span className="adm-thumb adm-thumb--empty">?</span>}
              <span>{c ? (c.ko?.name ?? c.name) : `${id} (없음)`}</span>
              <button className="adm-icon-btn" aria-label="빼기" onClick={() => onChange(ids.filter((x) => x !== id))}>
                ×
              </button>
            </div>
          );
        })}
        {ids.length === 0 && <span className="adm-muted adm-small">비어 있으면 기본 그림: {defaults.join(', ')}</span>}
      </div>
      {ids.length < 2 && (
        <button type="button" className="adm-btn adm-btn--sm adm-btn--ghost" onClick={() => setOpen((o) => !o)}>
          {open ? '닫기' : '+ 캐릭터 추가'}
        </button>
      )}
      {open && ids.length < 2 && (
        <div className="adm-picker">
          <input className="adm-input adm-input--sm" placeholder="이름 검색" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="adm-picker__grid">
            {options.map((c) => {
              const img = characterImage(c.character);
              return (
                <button
                  key={c.character.id}
                  type="button"
                  className={`adm-picker__item${c.published ? '' : ' is-hidden'}`}
                  title={`${c.character.id}${c.published ? '' : ' (숨김)'}`}
                  onClick={() => {
                    onChange([...ids, c.character.id]);
                    if (ids.length + 1 >= 2) setOpen(false);
                  }}
                >
                  {img ? <img src={img} alt="" /> : <span className="adm-thumb adm-thumb--empty">{c.character.portrait}</span>}
                  <span>{c.character.ko?.name ?? c.character.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
