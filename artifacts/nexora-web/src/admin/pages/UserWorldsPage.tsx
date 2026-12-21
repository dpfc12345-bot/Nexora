import type { AdminUserWorld, AdminUserWorldReport, CreatorReportReason, UserWorldStatus } from '@nexora/shared';
import { useState } from 'react';
import { api, fileUrl } from '../api';
import { ErrorBox, Loading, PageHeader, Tabs, formatDate, useAction, useLoad } from '../ui';

/**
 * 사용자가 만든 세계관 심사와 신고 처리. (운영팀이 직접 만드는 기본 세계관은 '세계관' 메뉴)
 * - 회원이 공개 신청하면 '심사 대기'에 쌓인다. 내용을 읽고 승인하거나, 사유를 적어 반려한다 (사유는 만든 사람에게 보인다).
 * - 반드시 반려: 실제 인물·실제 단체를 그대로 쓴 설정, 미성년자를 성적으로 다루는 설정, 다른 작품의 설정을 그대로 옮긴 것.
 * - 심사하는 사이 만든 사람이 고치면 그 심사는 적용되지 않는다 (새로고침 후 최신 내용으로 다시 심사).
 * - 반려·내림 처리한 세계관은 어떤 대화에도 쓰이지 않는다.
 */
const STATUS_LABEL: Record<UserWorldStatus, string> = { PRIVATE: '비공개', PENDING: '심사 대기', PUBLISHED: '공개 중', REJECTED: '반려' };
const REASON_LABEL: Record<CreatorReportReason, string> = {
  minor: '미성년자로 보임', real_person: '실존 인물 · 딥페이크', sexual_violence: '성적 폭력 · 착취', hate: '혐오 · 차별', copyright: '저작권', spam: '스팸 · 광고', other: '기타',
};
const SEVERE: CreatorReportReason[] = ['minor', 'real_person', 'sexual_violence'];
type Tab = 'PENDING' | 'PUBLISHED' | 'REJECTED' | 'REPORTS';

export function UserWorldsPage() {
  const [tab, setTab] = useState<Tab>('PENDING');
  return (
    <>
      <PageHeader title="세계관 심사" sub="회원이 만들어 공개 신청한 세계관이에요. 승인하면 다른 사람도 자기 캐릭터에 이 세계관을 붙일 수 있어요." />
      <Tabs tabs={[{ key: 'PENDING', label: '심사 대기' }, { key: 'PUBLISHED', label: '공개 중' }, { key: 'REJECTED', label: '반려' }, { key: 'REPORTS', label: '신고' }]} active={tab} onChange={setTab} />
      {tab === 'REPORTS' ? <Reports /> : <Worlds status={tab} />}
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: 8 }}>
      <div className="adm-small adm-muted">{label}</div>
      <div className="adm-small" style={{ whiteSpace: 'pre-wrap' }}>{children}</div>
    </div>
  );
}

function Worlds({ status }: { status: UserWorldStatus }) {
  const { data, error, loading, reload } = useLoad(() => api.get<{ worlds: AdminUserWorld[] }>(`/user-worlds?status=${status}`), [status]);
  const { busy, run } = useAction();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const review = async (w: AdminUserWorld, next: 'PUBLISHED' | 'REJECTED') => {
    const note = (notes[w.id] ?? '').trim();
    if (next === 'REJECTED' && note.length < 2) { window.alert('반려 사유를 2자 이상 적어 주세요. (만든 사람에게 보여요)'); return; }
    if (next === 'REJECTED' && w.status === 'PUBLISHED' && !window.confirm(`'${w.data.name}'을(를) 내릴까요? 이 세계관을 쓰는 캐릭터의 대화에서 바로 빠져요.`)) return;
    const done = await run(() => api.post(`/user-worlds/${w.id}/review`, { status: next, version: w.version, ...(note ? { note } : {}) }), next === 'PUBLISHED' ? '승인했어요.' : '반려했어요.');
    if (done) reload();
  };
  return (
    <>
      <div style={{ marginBottom: 8 }}><button className="adm-btn" onClick={reload}>새로고침</button></div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && data.worlds.length === 0 && <p className="adm-muted" style={{ padding: 24, textAlign: 'center' }}>{STATUS_LABEL[status]} 세계관이 없어요.</p>}
      {data && (
        <div style={{ display: 'grid', gap: 16 }}>
          {data.worlds.map((w) => (
            <div key={w.id} className="adm-card" style={{ padding: 14, display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 16 }}>{w.data.name}</strong>
                <span className="adm-badge adm-badge--neutral">{w.data.genre}</span>
                {w.openReports > 0 ? <span className="adm-badge adm-badge--red">열린 신고 {w.openReports}건</span> : null}
                <span className="adm-small adm-muted">{w.ownerEmail} · v{w.version} · {formatDate(w.updatedAt, true)}</span>
              </div>
              {w.data.coverUrl ? <Row label="대표 그림"><img src={fileUrl(w.data.coverUrl)} alt="" style={{ width: 320, maxWidth: '100%', aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 10 }} /></Row> : null}
              {w.data.tagline ? <Row label="한 줄 소개">{w.data.tagline}</Row> : null}
              {w.data.tone ? <Row label="분위기">{w.data.tone}</Row> : null}
              {w.data.era ? <Row label="시대">{w.data.era}</Row> : null}
              <Row label="장소 · 배경">{w.data.place}</Row>
              {w.data.places?.length ? <Row label="주요 장소">{w.data.places.map((p) => `${p.name}: ${p.about}`).join('\n')}</Row> : null}
              {w.data.history ? <Row label="역사">{w.data.history}</Row> : null}
              {w.data.powers ? <Row label="힘의 체계">{w.data.powers}</Row> : null}
              {w.data.society ? <Row label="사회와 생활">{w.data.society}</Row> : null}
              {w.data.groups?.length ? <Row label="세력">{w.data.groups.map((g) => `${g.name}: ${g.about}`).join('\n')}</Row> : null}
              {w.data.terms?.length ? <Row label={`용어집 (${w.data.terms.length})`}>{w.data.terms.map((t) => `${t.word}: ${t.meaning}`).join('\n')}</Row> : null}
              {w.data.premise ? <Row label="지금 벌어지는 이야기">{w.data.premise}</Row> : null}
              {w.data.hooks?.length ? <Row label="이야기 소재">{w.data.hooks.map((h, i) => `${i + 1}. ${h}`).join('\n')}</Row> : null}
              {w.data.rules?.length ? <Row label="규칙">{w.data.rules.map((r, i) => `${i + 1}. ${r}`).join('\n')}</Row> : null}
              {w.data.avoid?.length ? <Row label="나오면 안 되는 것">{w.data.avoid.join(', ')}</Row> : null}
              {w.data.narration ? <Row label="출력 방식">{w.data.narration}</Row> : null}
              {w.reviewNote ? <Row label="메모">{w.reviewNote}</Row> : null}
              <input className="adm-input" placeholder="반려 사유 (만든 사람에게 보여요)" value={notes[w.id] ?? ''} maxLength={300} onChange={(e) => setNotes((n) => ({ ...n, [w.id]: e.target.value }))} />
              <div style={{ display: 'flex', gap: 6 }}>
                {w.status !== 'PUBLISHED' ? <button className="adm-btn adm-btn--primary" disabled={busy} onClick={() => void review(w, 'PUBLISHED')}>승인</button> : null}
                {w.status !== 'REJECTED' ? <button className="adm-btn adm-btn--danger" disabled={busy} onClick={() => void review(w, 'REJECTED')}>{w.status === 'PUBLISHED' ? '내리기' : '반려'}</button> : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Reports() {
  const { data, error, loading, reload } = useLoad(() => api.get<{ reports: AdminUserWorldReport[] }>('/user-world-reports'), []);
  const { busy, run } = useAction();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const resolve = async (r: AdminUserWorldReport, action: 'takedown' | 'dismiss') => {
    const note = (notes[r.id] ?? '').trim();
    if (note.length < 2) { window.alert('처리 메모를 2자 이상 적어 주세요. (내리기는 만든 사람에게 사유로 보여요)'); return; }
    if (action === 'takedown' && !window.confirm(`'${r.name}'을(를) 내릴까요? 이 세계관의 열린 신고가 모두 처리돼요.`)) return;
    const done = await run(() => api.post(`/user-world-reports/${r.id}/resolve`, { action, note }), action === 'takedown' ? '세계관을 내렸어요.' : '문제 없음으로 처리했어요.');
    if (done) reload();
  };
  return (
    <>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>세계관</th><th>사유</th><th>내용</th><th>신고한 사람</th><th>접수</th><th>처리</th></tr></thead>
            <tbody>
              {data.reports.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.name}</strong><div className="adm-small adm-muted">{STATUS_LABEL[r.worldStatus] ?? r.worldStatus}</div></td>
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
