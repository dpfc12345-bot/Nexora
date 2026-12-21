import type { AdminShort, AdminShortReport, CreatorReportReason, ShortStatus } from '@nexora/shared';
import { useState } from 'react';
import { api, fileUrl } from '../api';
import { ErrorBox, Loading, PageHeader, Tabs, formatDate, useAction, useLoad } from '../ui';

/**
 * 숏츠(공개 영상) 심사와 신고 처리.
 * - 회원이 자기 영상을 공개 신청하면 '심사 대기'에 쌓인다. 영상을 끝까지 보고 승인하거나, 사유를 적어 반려한다 (사유는 올린 사람에게 보인다).
 * - 반드시 반려: 실제 인물(연예인·딥페이크)로 보이는 영상, 미성년자로 보이는 인물, 기괴하게 깨진 영상.
 * - 신고: 내리기(영상 반려 + 그 영상의 열린 신고 모두 처리) 또는 문제 없음. 미성년자·실존 인물 신고가 3건 쌓이면 서버가 먼저 심사 대기로 내려 둔다.
 */
const STATUS_LABEL: Record<ShortStatus, string> = { PENDING: '심사 대기', PUBLISHED: '공개 중', REJECTED: '반려' };
const REASON_LABEL: Record<CreatorReportReason, string> = {
  minor: '미성년자로 보임', real_person: '실존 인물 · 딥페이크', sexual_violence: '성적 폭력 · 착취', hate: '혐오 · 차별', copyright: '저작권', spam: '스팸 · 광고', other: '기타',
};
const SEVERE: CreatorReportReason[] = ['minor', 'real_person', 'sexual_violence'];
type Tab = ShortStatus | 'REPORTS';

export function ShortsPage() {
  const [tab, setTab] = useState<Tab>('PENDING');
  return (
    <>
      <PageHeader
        title="숏츠 심사"
        sub="회원이 공개 신청한 영상이에요. 영상을 끝까지 확인한 뒤 승인해 주세요. 실제 인물이나 미성년자로 보이는 영상은 반드시 반려해 주세요."
      />
      <Tabs
        tabs={[{ key: 'PENDING', label: '심사 대기' }, { key: 'PUBLISHED', label: '공개 중' }, { key: 'REJECTED', label: '반려' }, { key: 'REPORTS', label: '신고' }]}
        active={tab}
        onChange={setTab}
      />
      {tab === 'REPORTS' ? <Reports /> : <Videos status={tab} />}
    </>
  );
}

function Videos({ status }: { status: ShortStatus }) {
  const { data, error, loading, reload } = useLoad(() => api.get<{ shorts: AdminShort[] }>(`/shorts?status=${status}`), [status]);
  const { busy, run } = useAction();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const review = async (s: AdminShort, next: 'PUBLISHED' | 'REJECTED') => {
    const note = (notes[s.id] ?? '').trim();
    if (next === 'REJECTED' && note.length < 2) { window.alert('반려 사유를 2자 이상 적어 주세요. (올린 사람에게 보여요)'); return; }
    if (next === 'REJECTED' && s.status === 'PUBLISHED' && !window.confirm(`'${s.title}'을(를) 숏츠에서 내릴까요?`)) return;
    const done = await run(() => api.post(`/shorts/${s.id}/review`, { status: next, ...(note ? { note } : {}) }), next === 'PUBLISHED' ? '승인했어요. 숏츠에 올라갔어요.' : '반려했어요.');
    if (done) reload();
  };
  return (
    <>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && data.shorts.length === 0 && <p className="adm-muted" style={{ padding: 24, textAlign: 'center' }}>{STATUS_LABEL[status]} 영상이 없어요.</p>}
      {data && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
          {data.shorts.map((s) => (
            <div key={s.id} className="adm-card" style={{ padding: 12, display: 'grid', gap: 8 }}>
              <video src={fileUrl(s.url)} controls preload="metadata" playsInline style={{ width: '100%', maxHeight: 420, background: '#000', borderRadius: 8 }} />
              <div>
                <strong>{s.title}</strong>
                {s.caption ? <div className="adm-small" style={{ whiteSpace: 'pre-wrap' }}>{s.caption}</div> : null}
              </div>
              <div className="adm-small adm-muted">
                {s.ownerEmail} · 캐릭터 {s.characterName} ({s.characterId}) · {s.durationSec}초 · {s.aspectRatio}
                <br />신청 {formatDate(s.createdAt, true)}{s.status === 'PUBLISHED' ? ` · 조회 ${s.views.toLocaleString()} · 좋아요 ${s.likes.toLocaleString()}` : ''}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {s.usesOthersCharacter ? <span className="adm-badge adm-badge--neutral">다른 작가의 캐릭터 사용</span> : null}
                {s.openReports > 0 ? <span className="adm-badge adm-badge--red">열린 신고 {s.openReports}건</span> : null}
                {s.reviewNote ? <span className="adm-small adm-muted">메모: {s.reviewNote}</span> : null}
              </div>
              {s.prompt ? (
                <details className="adm-small">
                  <summary>영상 프롬프트 보기 (심사 참고용 · 외부 공유 금지)</summary>
                  <pre style={{ whiteSpace: 'pre-wrap', maxHeight: 180, overflow: 'auto', margin: '6px 0 0' }}>{s.prompt}</pre>
                </details>
              ) : null}
              <input className="adm-input" placeholder="반려 사유 (올린 사람에게 보여요)" value={notes[s.id] ?? ''} maxLength={300} onChange={(e) => setNotes((n) => ({ ...n, [s.id]: e.target.value }))} />
              <div style={{ display: 'flex', gap: 6 }}>
                {s.status !== 'PUBLISHED' ? <button className="adm-btn adm-btn--primary" disabled={busy} onClick={() => void review(s, 'PUBLISHED')}>승인</button> : null}
                {s.status !== 'REJECTED' ? <button className="adm-btn adm-btn--danger" disabled={busy} onClick={() => void review(s, 'REJECTED')}>{s.status === 'PUBLISHED' ? '내리기' : '반려'}</button> : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Reports() {
  const { data, error, loading, reload } = useLoad(() => api.get<{ reports: AdminShortReport[] }>('/short-reports?status=OPEN'), []);
  const { busy, run } = useAction();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const resolve = async (r: AdminShortReport, action: 'takedown' | 'dismiss') => {
    const note = (notes[r.id] ?? '').trim();
    if (note.length < 2) { window.alert('처리 메모를 2자 이상 적어 주세요. (내리기는 올린 사람에게 사유로 보여요)'); return; }
    if (action === 'takedown' && !window.confirm(`'${r.title}'을(를) 내릴까요? 이 영상의 열린 신고가 모두 처리돼요.`)) return;
    const done = await run(() => api.post(`/short-reports/${r.id}/resolve`, { action, note }), action === 'takedown' ? '영상을 내렸어요.' : '문제 없음으로 처리했어요.');
    if (done) reload();
  };
  return (
    <>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>영상</th><th>사유</th><th>내용</th><th>신고한 사람</th><th>접수</th><th>처리</th></tr></thead>
            <tbody>
              {data.reports.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.title}</strong><div className="adm-small adm-muted">{STATUS_LABEL[r.shortStatus] ?? r.shortStatus}</div></td>
                  <td><span className={`adm-badge adm-badge--${SEVERE.includes(r.reason) ? 'red' : 'neutral'}`}>{REASON_LABEL[r.reason] ?? r.reason}</span></td>
                  <td className="adm-small" style={{ maxWidth: 280, whiteSpace: 'pre-wrap' }}>{r.details || <span className="adm-muted">—</span>}</td>
                  <td className="adm-small">{r.reporter === 'user' ? '회원' : '게스트'}</td>
                  <td className="adm-small adm-nowrap">{formatDate(r.createdAt, true)}</td>
                  <td style={{ minWidth: 260 }}>
                    <div style={{ display: 'grid', gap: 6 }}>
                      <input className="adm-input" placeholder="처리 메모" value={notes[r.id] ?? ''} maxLength={300} onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))} />
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="adm-btn adm-btn--danger" disabled={busy} onClick={() => void resolve(r, 'takedown')}>내리기</button>
                        <button className="adm-btn" disabled={busy} onClick={() => void resolve(r, 'dismiss')}>문제 없음</button>
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
              {data.reports.length === 0 && <tr><td colSpan={6} className="adm-muted" style={{ textAlign: 'center', padding: 24 }}>처리할 신고가 없어요.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
