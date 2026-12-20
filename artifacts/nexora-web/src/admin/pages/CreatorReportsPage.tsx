import type { AdminCreatorReport, CreatorReportReason, CreatorReportStatus } from '@nexora/shared';
import { useState } from 'react';
import { api } from '../api';
import { ErrorBox, Link, Loading, PageHeader, Tabs, formatDate, useAction, useLoad } from '../ui';

/**
 * 크리에이터 캐릭터 신고 처리. 앱에서 공개 캐릭터를 신고하면 여기에 쌓인다.
 * - 내리기: 캐릭터를 반려(사유 = 메모)하고 같은 캐릭터의 열린 신고를 모두 처리한다. 창작자에게 사유가 보인다.
 * - 문제 없음: 이 신고만 닫는다.
 * 미성년자·실존 인물 신고가 3건 쌓이면 서버가 먼저 심사 대기로 내려 둔다 (공개 목록에서 빠짐).
 */
const REASON_LABEL: Record<CreatorReportReason, string> = {
  minor: '미성년자로 보임', real_person: '실존 인물 · 딥페이크', sexual_violence: '성적 폭력 · 착취', hate: '혐오 · 차별', copyright: '저작권', spam: '스팸 · 광고', other: '기타',
};
const SEVERE: CreatorReportReason[] = ['minor', 'real_person', 'sexual_violence'];
const STATUS_LABEL: Record<CreatorReportStatus, string> = { OPEN: '처리 전', RESOLVED: '내림', DISMISSED: '문제 없음' };
const CHAR_STATUS: Record<string, string> = { PENDING: '심사 대기', PUBLISHED: '공개 중', REJECTED: '반려', PRIVATE: '비공개' };

type Filter = CreatorReportStatus | 'ALL';

export function CreatorReportsPage() {
  const [filter, setFilter] = useState<Filter>('OPEN');
  const { data, error, loading, reload } = useLoad(
    () => api.get<{ reports: AdminCreatorReport[] }>(`/creator-reports${filter === 'ALL' ? '' : `?status=${filter}`}`),
    [filter],
  );
  const { busy, run } = useAction();
  const [notes, setNotes] = useState<Record<string, string>>({});

  const resolve = async (r: AdminCreatorReport, action: 'takedown' | 'dismiss') => {
    const note = (notes[r.id] ?? '').trim();
    if (note.length < 2) { window.alert('처리 메모를 2자 이상 적어 주세요. (내리기는 창작자에게 사유로 보여요)'); return; }
    if (action === 'takedown' && !window.confirm(`'${r.characterName}'을(를) 내릴까요? 공개 목록에서 바로 빠지고, 이 캐릭터의 열린 신고가 모두 처리돼요.`)) return;
    const done = await run(() => api.post(`/creator-reports/${r.id}/resolve`, { action, note }), action === 'takedown' ? '캐릭터를 내렸어요.' : '문제 없음으로 처리했어요.');
    if (done) reload();
  };

  return (
    <>
      <PageHeader
        title="캐릭터 신고"
        sub="앱에서 공개 캐릭터를 신고하면 여기에 쌓여요. 미성년자·실존 인물(딥페이크) 신고는 가장 먼저 확인하고, 해당하면 반드시 내려 주세요."
        actions={<button className="adm-btn" onClick={reload}>새로고침</button>}
      />
      <Tabs
        tabs={[{ key: 'OPEN', label: '처리 전' }, { key: 'RESOLVED', label: '내림' }, { key: 'DISMISSED', label: '문제 없음' }, { key: 'ALL', label: '전체' }]}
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
                <th>사유</th>
                <th>내용</th>
                <th>신고한 사람</th>
                <th>접수</th>
                <th>처리</th>
              </tr>
            </thead>
            <tbody>
              {data.reports.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link to={`creator/${r.characterId}`}>{r.characterName || r.characterId}</Link>
                    <div className="adm-small adm-muted">{CHAR_STATUS[r.characterStatus] ?? r.characterStatus}{r.openCount > 1 ? ` · 열린 신고 ${r.openCount}건` : ''}</div>
                  </td>
                  <td><span className={`adm-badge adm-badge--${SEVERE.includes(r.reason) ? 'red' : 'neutral'}`}>{REASON_LABEL[r.reason] ?? r.reason}</span></td>
                  <td className="adm-small" style={{ maxWidth: 280, whiteSpace: 'pre-wrap' }}>{r.details || <span className="adm-muted">—</span>}</td>
                  <td className="adm-small">{r.reporter === 'user' ? '회원' : '게스트'}</td>
                  <td className="adm-small adm-nowrap">{formatDate(r.createdAt, true)}</td>
                  <td style={{ minWidth: 260 }}>
                    {r.status === 'OPEN' ? (
                      <div style={{ display: 'grid', gap: 6 }}>
                        <input className="adm-input" placeholder="처리 메모 (내리기 사유는 창작자에게 보여요)" value={notes[r.id] ?? ''} maxLength={300}
                          onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))} />
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="adm-btn adm-btn--danger" disabled={busy} onClick={() => void resolve(r, 'takedown')}>내리기</button>
                          <button className="adm-btn" disabled={busy} onClick={() => void resolve(r, 'dismiss')}>문제 없음</button>
                        </div>
                      </div>
                    ) : (
                      <div className="adm-small">
                        <span className={`adm-badge adm-badge--${r.status === 'RESOLVED' ? 'red' : 'green'}`}>{STATUS_LABEL[r.status]}</span>
                        {r.note ? <div className="adm-muted" style={{ marginTop: 4 }}>{r.note}</div> : null}
                        {r.resolvedBy ? <div className="adm-muted">{r.resolvedBy} · {r.resolvedAt ? formatDate(r.resolvedAt, true) : ''}</div> : null}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {data.reports.length === 0 && (
                <tr><td colSpan={6} className="adm-muted" style={{ textAlign: 'center', padding: 28 }}>신고가 없어요.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
