import type { AdminAuditEntry } from '@nexora/shared';
import { useState } from 'react';
import { api } from '../api';
import { ErrorBox, Link, Loading, PageHeader, Pagination, formatDate, num, useLoad } from '../ui';

type AuditList = { entries: AdminAuditEntry[]; total: number; page: number; pageSize: number };

const ACTION_LABEL: Record<string, string> = {
  'character.create': '캐릭터 만들기',
  'character.update': '캐릭터 수정',
  'character.delete': '캐릭터 삭제',
  'character.reorder': '캐릭터 순서 변경',
  'world.create': '세계관 만들기',
  'world.update': '세계관 수정',
  'world.delete': '세계관 삭제',
  'world.reorder': '세계관 순서 변경',
  'setting.update': '설정 변경',
  'user.update': '회원 권한·상태 변경',
  'user.credits': '크레딧 지급·차감',
  'file.upload': '파일 올리기',
  'file.delete': '파일 삭제',
  'creator.published': '크리에이터 캐릭터 승인',
  'creator.rejected': '크리에이터 캐릭터 반려',
  'creator.private': '크리에이터 캐릭터 공개 내림',
  'creator.report.takedown': '신고 처리: 캐릭터 내림',
  'creator.report.dismiss': '신고 처리: 문제 없음',
};
const SETTING_LABEL: Record<string, string> = { home: '홈 배너', notice: '공지', operations: '운영 설정' };
const TARGET_LABEL: Record<string, string> = { character: '캐릭터', world: '세계관', setting: '설정', user: '회원', file: '파일', creator_character: '크리에이터 캐릭터' };

function describe(e: AdminAuditEntry): string {
  const d = (e.detail ?? {}) as Record<string, unknown>;
  const parts: string[] = [];
  if (e.action === 'user.update') {
    if (d.role) parts.push(d.role === 'ADMIN' ? '관리자 지정' : '관리자 해제');
    if (d.status) parts.push(d.status === 'SUSPENDED' ? '정지' : '정지 해제');
  } else if (e.action === 'user.credits' && typeof d.amount === 'number') {
    parts.push(`${d.amount > 0 ? '+' : ''}${num(d.amount)} 크레딧`);
    if (typeof d.reason === 'string') parts.push(`사유: ${d.reason}`);
  } else if (typeof d.published === 'boolean') {
    parts.push(d.published ? '공개' : '숨김');
  } else if (typeof d.count === 'number') {
    parts.push(`${d.count}개`);
  } else if (typeof d.bytes === 'number') {
    parts.push(d.bytes >= 1024 * 1024 ? `${(d.bytes / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(d.bytes / 1024))}KB`);
  }
  return parts.join(' · ');
}

function Target({ e }: { e: AdminAuditEntry }) {
  const d = (e.detail ?? {}) as Record<string, unknown>;
  if (!e.targetId) return <span className="adm-muted">{TARGET_LABEL[e.targetType] ?? e.targetType}</span>;
  if (e.targetType === 'character' && e.action !== 'character.delete') return <Link to={`characters/${e.targetId}`}>{e.targetId}</Link>;
  if (e.targetType === 'world' && e.action !== 'world.delete') return <Link to={`worlds/${e.targetId}`}>{e.targetId}</Link>;
  if (e.targetType === 'creator_character') return <Link to={`creator/${e.targetId}`}>{e.targetId}</Link>;
  if (e.targetType === 'setting') return <span>{SETTING_LABEL[e.targetId] ?? e.targetId}</span>;
  if (e.targetType === 'user') return <span>{typeof d.email === 'string' ? d.email : e.targetId}</span>;
  return <code className="adm-small">{e.targetId}</code>;
}

export function AuditPage() {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useLoad(() => api.get<AuditList>(`/audit?page=${page}`), [page]);
  return (
    <>
      <PageHeader
        title="활동 기록"
        sub="관리자가 바꾼 모든 내용이 기록돼요."
        actions={
          <button className="adm-btn" onClick={reload}>
            새로고침
          </button>
        }
      />
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && (
        <>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>일시</th>
                  <th>관리자</th>
                  <th>작업</th>
                  <th>대상</th>
                  <th>내용</th>
                </tr>
              </thead>
              <tbody>
                {data.entries.map((e) => (
                  <tr key={e.id}>
                    <td className="adm-small adm-nowrap">{formatDate(e.createdAt, true)}</td>
                    <td className="adm-small">{e.adminEmail}</td>
                    <td>
                      <span className={`adm-badge adm-badge--${e.action.endsWith('delete') ? 'red' : e.action.startsWith('user') ? 'violet' : 'neutral'}`}>
                        {ACTION_LABEL[e.action] ?? e.action}
                      </span>
                    </td>
                    <td>
                      <Target e={e} />
                    </td>
                    <td className="adm-small">{describe(e)}</td>
                  </tr>
                ))}
                {data.entries.length === 0 && (
                  <tr>
                    <td colSpan={5} className="adm-empty">
                      아직 기록이 없어요.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />
        </>
      )}
    </>
  );
}
