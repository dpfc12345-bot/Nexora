import type { AdminCharacter, AdminWorld } from '@nexora/shared';
import { useMemo, useState } from 'react';
import { api } from '../api';
import { characterImage } from '../portraits';
import {
  ContentNote,
  ErrorBox,
  Link,
  Loading,
  PageHeader,
  Toggle,
  formatDate,
  moveItem,
  navigate,
  useAction,
  useLoad,
} from '../ui';

export const GENDER_LABEL = { MALE: '남성', FEMALE: '여성' } as const;
export const worldName = (worlds: AdminWorld[], id: string | undefined) => {
  if (!id) return '—';
  const w = worlds.find((x) => x.world.id === id)?.world;
  return w ? (w.ko?.name ?? w.name) : id;
};

export function CharactersPage() {
  const { data, error, loading, reload, setData } = useLoad(
    () =>
      Promise.all([
        api.get<{ characters: AdminCharacter[] }>('/characters'),
        api.get<{ worlds: AdminWorld[] }>('/worlds'),
      ]).then(([c, w]) => ({ characters: c.characters, worlds: w.worlds })),
    [],
  );
  const { run, busy } = useAction();
  const [q, setQ] = useState('');
  const [gender, setGender] = useState('');
  const [world, setWorld] = useState('');
  const [vis, setVis] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLowerCase();
    return data.characters.filter(({ character: c, published }) => {
      if (gender && c.gender !== gender) return false;
      if (world === '__none' ? c.worldId : world && c.worldId !== world) return false;
      if (vis === 'published' && !published) return false;
      if (vis === 'hidden' && published) return false;
      if (vis === 'video' && !c.videoUrl) return false;
      if (!needle) return true;
      return [c.id, c.name, c.ko?.name, c.ja?.name, c.zh?.name, c.ar?.name, c.occupation, c.ko?.occupation, c.city]
        .filter(Boolean)
        .some((s) => s!.toLowerCase().includes(needle));
    });
  }, [data, q, gender, world, vis]);

  const filtering = Boolean(q || gender || world || vis);

  const setCharacters = (characters: AdminCharacter[]) => setData((d) => d && { ...d, characters });

  const persistOrder = async (next: AdminCharacter[]) => {
    const prev = data?.characters ?? [];
    setCharacters(next);
    const ok = await run(() => api.post('/characters/reorder', { ids: next.map((c) => c.character.id) }).then(() => true), '순서를 저장했어요.');
    if (ok === undefined) setCharacters(prev);
  };

  const move = (id: string, delta: number) => {
    const list = data?.characters ?? [];
    const i = list.findIndex((c) => c.character.id === id);
    void persistOrder(moveItem(list, i, i + delta));
  };

  const togglePublished = async (item: AdminCharacter) => {
    const saved = await run(
      () => api.put<AdminCharacter>(`/characters/${encodeURIComponent(item.character.id)}`, { character: item.character, published: !item.published }),
      item.published ? `"${item.character.ko?.name ?? item.character.name}" 을(를) 숨겼어요.` : `"${item.character.ko?.name ?? item.character.name}" 을(를) 공개했어요.`,
    );
    if (saved) setCharacters((data?.characters ?? []).map((c) => (c.character.id === item.character.id ? saved : c)));
  };

  return (
    <>
      <PageHeader
        title="캐릭터"
        sub={data ? `전체 ${data.characters.length}명 · 공개 ${data.characters.filter((c) => c.published).length}명` : undefined}
        actions={
          <button className="adm-btn adm-btn--primary" onClick={() => navigate('characters/new')}>
            + 새 캐릭터
          </button>
        }
      />
      <ContentNote />
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && (
        <>
          <div className="adm-toolbar">
            <input
              className="adm-input adm-toolbar__search"
              placeholder="이름, ID, 직업, 도시 검색"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <select className="adm-input" value={gender} onChange={(e) => setGender(e.target.value)} aria-label="성별">
              <option value="">성별 전체</option>
              <option value="FEMALE">여성</option>
              <option value="MALE">남성</option>
            </select>
            <select className="adm-input" value={world} onChange={(e) => setWorld(e.target.value)} aria-label="세계관">
              <option value="">세계관 전체</option>
              <option value="__none">세계관 없음</option>
              {data.worlds.map((w) => (
                <option key={w.world.id} value={w.world.id}>
                  {w.world.ko?.name ?? w.world.name}
                </option>
              ))}
            </select>
            <select className="adm-input" value={vis} onChange={(e) => setVis(e.target.value)} aria-label="공개 여부">
              <option value="">공개 여부 전체</option>
              <option value="published">공개만</option>
              <option value="hidden">숨김만</option>
              <option value="video">영상 있음</option>
            </select>
            {filtering && (
              <button
                className="adm-btn adm-btn--ghost"
                onClick={() => {
                  setQ('');
                  setGender('');
                  setWorld('');
                  setVis('');
                }}
              >
                필터 초기화
              </button>
            )}
            <span className="adm-muted adm-toolbar__hint">
              {filtering ? '순서 바꾸기는 필터를 모두 끈 상태에서만 할 수 있어요.' : '끌어서 놓거나 ↑↓ 로 앱 표시 순서를 바꿔요.'}
            </span>
          </div>

          <div className="adm-table-wrap">
            <table className="adm-table adm-table--chars">
              <thead>
                <tr>
                  <th aria-label="순서" />
                  <th>캐릭터</th>
                  <th>성별·나이</th>
                  <th>세계관</th>
                  <th>미디어</th>
                  <th>번역</th>
                  <th>공개</th>
                  <th>수정일</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const c = item.character;
                  const img = characterImage(c);
                  const index = data.characters.indexOf(item);
                  return (
                    <tr
                      key={c.id}
                      className={`${item.published ? '' : 'is-hidden'}${dragId === c.id ? ' is-dragging' : ''}`}
                      draggable={!filtering && !busy}
                      onDragStart={(e) => {
                        setDragId(c.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => setDragId(null)}
                      onDragOver={(e) => {
                        if (dragId && !filtering) e.preventDefault();
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (!dragId || dragId === c.id) return;
                        const from = data.characters.findIndex((x) => x.character.id === dragId);
                        setDragId(null);
                        void persistOrder(moveItem(data.characters, from, index));
                      }}
                    >
                      <td className="adm-order">
                        <span className="adm-drag" aria-hidden="true" title="끌어서 순서 변경">
                          ⋮⋮
                        </span>
                        <span className="adm-order__num">{index + 1}</span>
                        <span className="adm-order__btns">
                          <button className="adm-icon-btn" aria-label="위로" disabled={filtering || busy || index === 0} onClick={() => move(c.id, -1)}>
                            ↑
                          </button>
                          <button
                            className="adm-icon-btn"
                            aria-label="아래로"
                            disabled={filtering || busy || index === data.characters.length - 1}
                            onClick={() => move(c.id, 1)}
                          >
                            ↓
                          </button>
                        </span>
                      </td>
                      <td>
                        <Link to={`characters/${c.id}`} className="adm-char-cell">
                          {img ? <img className="adm-thumb" src={img} alt="" /> : <span className="adm-thumb adm-thumb--empty">{c.portrait}</span>}
                          <span>
                            <strong>{c.ko?.name ?? c.name}</strong>
                            <span className="adm-muted adm-small">
                              {c.name} · <code>{c.id}</code>
                            </span>
                            <span className="adm-muted adm-small">{c.ko?.occupation ?? c.occupation}</span>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <span className={`adm-badge adm-badge--${c.gender === 'FEMALE' ? 'pink' : 'blue'}`}>{GENDER_LABEL[c.gender]}</span> {c.age}세
                      </td>
                      <td>{worldName(data.worlds, c.worldId)}</td>
                      <td>
                        {c.videoUrl && <span className="adm-badge adm-badge--violet">영상</span>}{' '}
                        {c.imageUrl && <span className="adm-badge">업로드 이미지</span>}
                        {c.visualStyle === 'ILLUSTRATED' && <span className="adm-badge">일러스트</span>}
                      </td>
                      <td className="adm-langs">
                        {(['ko', 'ja', 'zh', 'ar'] as const).map((l) => (
                          <span key={l} className={`adm-lang${c[l] ? ' is-on' : ''}`} title={c[l] ? '번역 있음' : '번역 없음 (영어로 표시)'}>
                            {l.toUpperCase()}
                          </span>
                        ))}
                      </td>
                      <td>
                        <Toggle checked={item.published} disabled={busy} onChange={() => void togglePublished(item)} label={item.published ? '공개' : '숨김'} />
                      </td>
                      <td className="adm-muted adm-small">{formatDate(item.updatedAt)}</td>
                      <td>
                        <Link to={`characters/${c.id}`} className="adm-btn adm-btn--sm">
                          편집
                        </Link>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={9} className="adm-empty">
                      조건에 맞는 캐릭터가 없어요.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
