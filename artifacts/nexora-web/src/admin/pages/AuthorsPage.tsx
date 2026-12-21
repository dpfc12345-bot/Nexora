import type { AdminAuthor } from '@nexora/shared';
import { useState } from 'react';
import { api } from '../api';
import { ErrorBox, Loading, PageHeader, formatDate, useAction, useLoad } from '../ui';

/**
 * 작가 페이지 관리. 회원이 작가 이름을 정하면 작가 페이지가 생기고, 공개 캐릭터가 거기에 모인다.
 * - 숨기기: 작가 페이지가 다른 사람에게 보이지 않고, 캐릭터 카드의 작가 표시도 빠진다. 본인에게는 사유가 보인다.
 *   (캐릭터 자체를 내리려면 '크리에이터 심사'나 '캐릭터 신고'에서 처리한다)
 * - 실존 인물 사칭·부적절한 이름은 반드시 숨겨 주세요.
 */
export function AuthorsPage() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const { data, error, loading, reload } = useLoad(() => api.get<{ authors: AdminAuthor[] }>(`/authors${query ? `?q=${encodeURIComponent(query)}` : ''}`), [query]);
  const { busy, run } = useAction();
  const [notes, setNotes] = useState<Record<string, string>>({});

  const setHidden = async (a: AdminAuthor, hidden: boolean) => {
    const note = (notes[a.id] ?? '').trim();
    if (hidden && note.length < 2) { window.alert('숨기는 사유를 2자 이상 적어 주세요. (작가 본인에게 보여요)'); return; }
    if (hidden && !window.confirm(`'${a.name}' 작가 페이지를 숨길까요? 다른 사람에게 보이지 않게 돼요.`)) return;
    const done = await run(() => api.post(`/authors/${a.id}/hide`, { hidden, ...(hidden ? { note } : {}) }), hidden ? '작가 페이지를 숨겼어요.' : '작가 페이지를 다시 보이게 했어요.');
    if (done) reload();
  };

  return (
    <>
      <PageHeader
        title="작가"
        sub="회원이 만든 작가 페이지예요. 실존 인물 사칭이나 부적절한 이름·소개는 숨겨 주세요. 숨기면 작가 본인에게만 보이고, 사유가 함께 표시돼요."
        actions={<button className="adm-btn" onClick={reload}>새로고침</button>}
      />
      <form style={{ display: 'flex', gap: 8, marginBottom: 12 }} onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
        <input className="adm-input" style={{ maxWidth: 320 }} placeholder="작가 이름 또는 이메일" value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} />
        <button className="adm-btn" type="submit">검색</button>
      </form>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr><th>작가</th><th>소개</th><th>회원</th><th>팔로워</th><th>공개 캐릭터</th><th>만든 날</th><th>상태</th></tr>
            </thead>
            <tbody>
              {data.authors.map((a) => (
                <tr key={a.id}>
                  <td><strong>{a.name}</strong><div className="adm-small adm-muted">{a.id}</div></td>
                  <td className="adm-small" style={{ maxWidth: 260, whiteSpace: 'pre-wrap' }}>{a.bio || <span className="adm-muted">—</span>}</td>
                  <td className="adm-small">{a.email}</td>
                  <td>{a.followers.toLocaleString()}</td>
                  <td>{a.characters}</td>
                  <td className="adm-small adm-nowrap">{formatDate(a.createdAt)}</td>
                  <td style={{ minWidth: 250 }}>
                    {a.hidden ? (
                      <div style={{ display: 'grid', gap: 6 }}>
                        <div className="adm-small"><span className="adm-badge adm-badge--red">숨김</span>{a.hiddenNote ? <span className="adm-muted"> {a.hiddenNote}</span> : null}</div>
                        <div><button className="adm-btn" disabled={busy} onClick={() => void setHidden(a, false)}>다시 보이기</button></div>
                      </div>
                    ) : (
                      <div style={{ display: 'grid', gap: 6 }}>
                        <input className="adm-input" placeholder="숨기는 사유 (작가에게 보여요)" value={notes[a.id] ?? ''} maxLength={300} onChange={(e) => setNotes((n) => ({ ...n, [a.id]: e.target.value }))} />
                        <div><button className="adm-btn adm-btn--danger" disabled={busy} onClick={() => void setHidden(a, true)}>숨기기</button></div>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {data.authors.length === 0 && <tr><td colSpan={7} className="adm-muted" style={{ textAlign: 'center', padding: 24 }}>아직 작가 페이지가 없어요.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
