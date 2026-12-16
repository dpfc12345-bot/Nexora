import type { AdminCreatorItem, CreatorRating, CreatorStatus, CustomCharacter } from '@nexora/shared';
import { useState } from 'react';
import { api, fileUrl } from '../api';
import { ErrorBox, Field, Link, Loading, PageHeader, Tabs, TextInput, formatDate, navigate, useAction, useLoad } from '../ui';

/**
 * 크리에이터 캐릭터 심사. 사용자가 만든 캐릭터를 공개하기 전에 운영자가 확인한다.
 * 서버가 미성년·실존 인물을 먼저 걸러 내지만, 최종 판단은 여기서 한다 (승인 = 다른 사람에게 공개).
 * 심사는 '열어 본 버전'에만 적용된다 — 그 사이 창작자가 고치면 다시 열어야 한다.
 */
const STATUS_LABEL: Record<CreatorStatus, string> = { PENDING: '심사 대기', PUBLISHED: '공개 중', REJECTED: '반려', PRIVATE: '비공개' };
const STATUS_BADGE: Record<CreatorStatus, string> = { PENDING: 'warn', PUBLISHED: 'green', REJECTED: 'red', PRIVATE: 'neutral' };
const VISIBILITY_LABEL: Record<string, string> = { PUBLIC: '모두 (스튜디오 노출)', LINK: '링크만', PRIVATE: '비공개' };
const MODE_LABEL: Record<string, string> = { beginner: '간편', advanced: '상세', professional: '전문가' };

type Filter = 'PENDING' | 'PUBLISHED' | 'REJECTED' | 'ALL';

export function CreatorReviewPage({ id }: { id?: string }) {
  return id ? <ReviewDetail key={id} id={id} /> : <ReviewList />;
}

function ReviewList() {
  const [filter, setFilter] = useState<Filter>('PENDING');
  const { data, error, loading, reload } = useLoad(
    () => api.get<{ characters: AdminCreatorItem[] }>(`/creator${filter === 'ALL' ? '' : `?status=${filter}`}`),
    [filter],
  );
  return (
    <>
      <PageHeader
        title="크리에이터 심사"
        sub="사용자가 공개를 신청한 캐릭터예요. 승인하면 다른 사람도 대화할 수 있어요. 미성년·실존 인물은 절대 승인하지 않아요."
        actions={<button className="adm-btn" onClick={reload}>새로고침</button>}
      />
      <Tabs
        tabs={[
          { key: 'PENDING', label: '심사 대기' },
          { key: 'PUBLISHED', label: '공개 중' },
          { key: 'REJECTED', label: '반려' },
          { key: 'ALL', label: '전체' },
        ]}
        active={filter}
        onChange={setFilter}
      />
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>캐릭터</th>
                <th>상태</th>
                <th>공개 범위</th>
                <th>만든 사람</th>
                <th>버전</th>
                <th>수정일</th>
              </tr>
            </thead>
            <tbody>
              {data.characters.map((c) => (
                <tr key={c.id} className="adm-clickable" onClick={() => navigate(`creator/${c.id}`)}>
                  <td>
                    <div className="adm-char-cell">
                      {c.data.imageUrl ? <img className="adm-thumb adm-thumb--sm" src={fileUrl(c.data.imageUrl)} alt="" /> : <span className="adm-thumb adm-thumb--sm adm-thumb--empty">{c.name.slice(0, 1)}</span>}
                      <div>
                        <Link to={`creator/${c.id}`}>{c.name}</Link> <span className="adm-muted">{c.data.age}</span>
                        <div className="adm-small adm-muted">{c.data.tagline || c.data.occupation}</div>
                      </div>
                    </div>
                  </td>
                  <td><span className={`adm-badge adm-badge--${STATUS_BADGE[c.status]}`}>{STATUS_LABEL[c.status]}</span></td>
                  <td className="adm-small">{VISIBILITY_LABEL[c.visibility] ?? c.visibility}{c.rating === 'MATURE' ? ' · 성인' : ''}</td>
                  <td className="adm-small">{c.owner.kind === 'user' ? (c.owner.email ?? c.owner.id) : '게스트 (공개 불가)'}</td>
                  <td className="adm-small">v{c.version}</td>
                  <td className="adm-small adm-nowrap">{formatDate(c.updatedAt, true)}</td>
                </tr>
              ))}
              {data.characters.length === 0 && (
                <tr>
                  <td colSpan={6} className="adm-empty">{filter === 'PENDING' ? '심사를 기다리는 캐릭터가 없어요.' : '해당하는 캐릭터가 없어요.'}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

const TEXT_FIELDS: [keyof CustomCharacter, string][] = [
  ['nickname', '애칭'], ['nationality', '국적'], ['occupation', '직업'], ['tagline', '한 줄 소개'], ['personality', '성격'], ['bio', '소개 · 지금 상황'],
  ['openingLine', '첫 대사'], ['outfit', '의상'], ['likes', '좋아하는 것'], ['dislikes', '싫어하는 것'], ['habits', '습관'], ['values', '가치관'],
  ['backstory', '과거'], ['secret', '비밀'], ['relationship', '나와의 관계'], ['speechStyle', '말투'], ['lookPrompt', '외모 설명 (이미지용)'],
];

function ReviewDetail({ id }: { id: string }) {
  const { data, error, loading, reload } = useLoad(() => api.get<{ character: AdminCreatorItem }>(`/creator/${id}`), [id]);
  const { busy, run } = useAction();
  const [note, setNote] = useState('');
  const [rating, setRating] = useState<CreatorRating | ''>('');

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data || loading) return <Loading />;
  const c = data.character;
  const d = c.data;

  const review = async (status: 'PUBLISHED' | 'REJECTED' | 'PRIVATE') => {
    const done = await run(
      () => api.post(`/creator/${id}/review`, { status, version: c.version, ...(note.trim() ? { note: note.trim() } : {}), ...(rating ? { rating } : {}) }),
      status === 'PUBLISHED' ? '승인했어요. 앱에 바로 공개돼요.' : status === 'REJECTED' ? '반려했어요. 창작자에게 사유가 보여요.' : '비공개로 바꿨어요.',
    );
    if (done) reload();
  };

  return (
    <>
      <PageHeader
        title={`${c.name} (${d.age})`}
        sub={<><Link to="creator">← 심사 목록</Link> · <code className="adm-small">{c.id}</code> · v{c.version} · {MODE_LABEL[d.mode ?? 'beginner'] ?? d.mode} 모드로 작성</>}
        actions={<button className="adm-btn" onClick={reload}>새로고침</button>}
      />
      <div className="adm-editor">
        <div className="adm-editor__main">
          <section className="adm-card">
            <h2 className="adm-card__title">설정 전문</h2>
            <dl className="adm-kv" style={{ gridTemplateColumns: '1fr' }}>
              {TEXT_FIELDS.filter(([k]) => typeof d[k] === 'string' && d[k]).map(([k, label]) => (
                <div key={k}>
                  <dt>{label}</dt>
                  <dd style={{ fontSize: 14, fontWeight: 400, whiteSpace: 'pre-wrap' }}>{String(d[k])}</dd>
                </div>
              ))}
              {d.sampleLines?.length ? <div><dt>예시 대사</dt><dd style={{ fontSize: 14, fontWeight: 400 }}>{d.sampleLines.join(' / ')}</dd></div> : null}
              {d.neverDo?.length ? <div><dt>하지 않는 것</dt><dd style={{ fontSize: 14, fontWeight: 400 }}>{d.neverDo.join(' / ')}</dd></div> : null}
              {d.tags?.length ? <div><dt>태그</dt><dd style={{ fontSize: 14, fontWeight: 400 }}>{d.tags.map((t) => `#${t}`).join(' ')}</dd></div> : null}
            </dl>
          </section>
          {d.scenarios?.length ? (
            <section className="adm-card">
              <h2 className="adm-card__title">이야기 ({d.scenarios.length})</h2>
              {d.scenarios.map((s) => (
                <div key={s.id} style={{ marginBottom: 12 }}>
                  <strong>{s.title}</strong> {s.genre && <span className="adm-muted">· {s.genre}</span>}
                  <p className="adm-small" style={{ whiteSpace: 'pre-wrap' }}>{s.setting}</p>
                  {s.userRole && <p className="adm-small adm-muted">사용자 역할: {s.userRole}</p>}
                  {s.opening && <p className="adm-small" style={{ whiteSpace: 'pre-wrap' }}>첫 장면: {s.opening}</p>}
                </div>
              ))}
            </section>
          ) : null}
          {d.keywordBook?.length || d.variables?.length || d.events?.length ? (
            <section className="adm-card">
              <h2 className="adm-card__title">전문가 설정</h2>
              {d.keywordBook?.map((e, i) => (
                <p key={i} className="adm-small"><b>{e.keys.join(', ')}</b> — {e.content}</p>
              ))}
              {d.variables?.map((v) => (
                <p key={v.key} className="adm-small">변수 <b>{v.label}</b> ({v.initial}, {v.min}~{v.max}){v.rules?.map((r) => ` · "${r.keywords.join(', ')}" ${r.delta > 0 ? '+' : ''}${r.delta}`).join('')}</p>
              ))}
              {d.events?.map((e) => (
                <p key={e.id} className="adm-small">이벤트: {e.when.kind === 'variable' ? `${e.when.key} ${e.when.op === 'gte' ? '≥' : '≤'} ${e.when.value}` : `"${e.when.keyword}"`} → {e.then}</p>
              ))}
            </section>
          ) : null}
        </div>

        <aside className="adm-editor__side">
          <section className="adm-card">
            <h2 className="adm-card__title">심사</h2>
            <p><span className={`adm-badge adm-badge--${STATUS_BADGE[c.status]}`}>{STATUS_LABEL[c.status]}</span></p>
            <p className="adm-small">공개 범위: {VISIBILITY_LABEL[c.visibility] ?? c.visibility}<br />
              설정 공개: {c.showPrompt ? '예' : '아니요'} · 영상 허용: {c.allowVideo ? '예' : '아니요'}<br />
              창작자 등급 선택: {c.rating === 'MATURE' ? '성인' : '일반'}<br />
              만든 사람: {c.owner.kind === 'user' ? (c.owner.email ?? c.owner.id) : '게스트'}<br />
              {c.reviewedAt ? <>마지막 심사: {formatDate(c.reviewedAt, true)} ({c.reviewedBy})</> : '심사 기록 없음'}
            </p>
            {c.reviewNote && <p className="adm-small adm-warn-text">반려 사유: {c.reviewNote}</p>}
            <div className="adm-note adm-small">
              확인할 것: 미성년으로 보이는 표현(나이·학생·외모), 실존 인물·연예인, 기괴한 묘사. 하나라도 있으면 반려해 주세요.
            </div>
            <Field label="등급 (승인 시)" hint="비워 두면 창작자가 고른 등급을 그대로 써요.">
              <select className="adm-input" value={rating} onChange={(e) => setRating(e.target.value as CreatorRating | '')}>
                <option value="">창작자 선택 유지</option>
                <option value="GENERAL">일반</option>
                <option value="MATURE">성인</option>
              </select>
            </Field>
            <Field label="반려 사유" hint="반려할 때는 꼭 적어 주세요. 창작자에게 그대로 보여요.">
              <TextInput value={note} onChange={setNote} multiline rows={3} maxLength={300} />
            </Field>
            <div className="adm-row adm-row--wrap" style={{ gap: 8 }}>
              <button className="adm-btn adm-btn--primary" disabled={busy || c.owner.kind !== 'user' || c.status === 'PUBLISHED'} onClick={() => void review('PUBLISHED')}>승인 (공개)</button>
              <button className="adm-btn adm-btn--danger" disabled={busy || !note.trim()} onClick={() => void review('REJECTED')}>반려</button>
              {c.status === 'PUBLISHED' && <button className="adm-btn adm-btn--ghost" disabled={busy} onClick={() => void review('PRIVATE')}>공개 내리기</button>}
            </div>
          </section>
          <section className="adm-card">
            <h2 className="adm-card__title">대표 이미지</h2>
            {d.imageUrl ? <img src={fileUrl(d.imageUrl)} alt="" style={{ width: '100%', borderRadius: 12 }} /> : <p className="adm-muted adm-small">이미지 없음</p>}
          </section>
        </aside>
      </div>
    </>
  );
}
