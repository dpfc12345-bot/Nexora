import type { AdminUserDetail, AdminUserSummary } from '@nexora/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import { ErrorBox, Loading, PageHeader, Pagination, formatDate, num, useAction, useLoad, useUi } from '../ui';

type UserList = { users: AdminUserSummary[]; total: number; page: number; pageSize: number };

const ROLE_LABEL = { USER: '일반', ADMIN: '관리자' } as const;
const STATUS_LABEL = { ACTIVE: '정상', SUSPENDED: '정지' } as const;

export function UsersPage({ adminId }: { adminId: string }) {
  const [draft, setDraft] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const { data, error, loading, reload, setData } = useLoad(
    () => api.get<UserList>(`/users?q=${encodeURIComponent(q)}&page=${page}&pageSize=30`),
    [q, page],
  );

  // 입력이 멈추면 검색
  useEffect(() => {
    const t = window.setTimeout(() => {
      setQ(draft.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(t);
  }, [draft]);

  const patchRow = (u: AdminUserSummary) => setData((d) => d && { ...d, users: d.users.map((x) => (x.id === u.id ? { ...x, ...u } : x)) });

  return (
    <>
      <PageHeader title="회원" sub={data ? `총 ${num(data.total)}명` : undefined} />
      <div className="adm-toolbar">
        <input className="adm-input adm-toolbar__search" placeholder="이메일로 검색" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button className="adm-btn" onClick={reload}>
          새로고침
        </button>
      </div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && (
        <>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>이메일</th>
                  <th>가입일</th>
                  <th>권한</th>
                  <th>상태</th>
                  <th>로그인 방식</th>
                  <th className="adm-num">크레딧</th>
                  <th className="adm-num">스와이프</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id} className={`adm-clickable${openId === u.id ? ' is-selected' : ''}`} onClick={() => setOpenId(u.id)}>
                    <td>
                      <button className="adm-link" onClick={() => setOpenId(u.id)}>
                        {u.email}
                      </button>
                      {u.id === adminId && <span className="adm-badge adm-badge--violet">나</span>}
                    </td>
                    <td className="adm-small">{formatDate(u.createdAt, true)}</td>
                    <td>
                      <span className={`adm-badge${u.role === 'ADMIN' ? ' adm-badge--violet' : ''}`}>{ROLE_LABEL[u.role]}</span>
                    </td>
                    <td>
                      <span className={`adm-badge${u.status === 'SUSPENDED' ? ' adm-badge--red' : ' adm-badge--green'}`}>{STATUS_LABEL[u.status]}</span>
                    </td>
                    <td className="adm-small">
                      {u.googleLinked && <span className="adm-badge">Google</span>} {u.hasPassword && <span className="adm-badge">비밀번호</span>}
                    </td>
                    <td className="adm-num">{num(u.credits)}</td>
                    <td className="adm-num">{num(u.swipes)}</td>
                  </tr>
                ))}
                {data.users.length === 0 && (
                  <tr>
                    <td colSpan={7} className="adm-empty">
                      {q ? `"${q}" 에 맞는 회원이 없어요.` : '회원이 없어요.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />
        </>
      )}
      {openId && <UserDrawer key={openId} id={openId} isMe={openId === adminId} onClose={() => setOpenId(null)} onChanged={patchRow} />}
    </>
  );
}

function UserDrawer({
  id,
  isMe,
  onClose,
  onChanged,
}: {
  id: string;
  isMe: boolean;
  onClose: () => void;
  onChanged: (u: AdminUserSummary) => void;
}) {
  const { data: user, error, loading, reload, setData } = useLoad(() => api.get<AdminUserDetail>(`/users/${encodeURIComponent(id)}`), [id]);
  const { run, busy } = useAction();
  const { confirm } = useUi();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const patch = async (body: { role?: 'USER' | 'ADMIN'; status?: 'ACTIVE' | 'SUSPENDED' }, success: string) => {
    const r = await run(() => api.patch<AdminUserSummary>(`/users/${encodeURIComponent(id)}`, body), success);
    if (r) {
      setData((d) => d && { ...d, ...r });
      onChanged(r);
    }
  };

  const toggleAdmin = async () => {
    if (!user) return;
    const makeAdmin = user.role !== 'ADMIN';
    const ok = await confirm({
      title: makeAdmin ? '관리자로 지정할까요?' : '관리자 권한을 해제할까요?',
      body: (
        <p>
          <b>{user.email}</b>{' '}
          {makeAdmin ? '계정이 이 어드민 콘솔의 모든 기능(콘텐츠·회원·운영 설정)을 쓸 수 있게 돼요.' : '계정은 더 이상 어드민 콘솔에 들어올 수 없어요.'}
        </p>
      ),
      danger: !makeAdmin,
      confirmLabel: makeAdmin ? '관리자 지정' : '권한 해제',
    });
    if (ok) await patch({ role: makeAdmin ? 'ADMIN' : 'USER' }, makeAdmin ? '관리자로 지정했어요.' : '관리자 권한을 해제했어요.');
  };

  const toggleSuspend = async () => {
    if (!user) return;
    const suspend = user.status !== 'SUSPENDED';
    const ok = await confirm({
      title: suspend ? '이 계정을 정지할까요?' : '정지를 해제할까요?',
      body: (
        <p>
          <b>{user.email}</b>{' '}
          {suspend ? '계정은 로그인할 수 없고, 열려 있는 세션도 더 이상 쓸 수 없어요.' : '계정이 다시 로그인할 수 있게 돼요.'}
        </p>
      ),
      danger: suspend,
      confirmLabel: suspend ? '정지' : '정지 해제',
    });
    if (ok) await patch({ status: suspend ? 'SUSPENDED' : 'ACTIVE' }, suspend ? '계정을 정지했어요.' : '정지를 해제했어요.');
  };

  const amountNum = Number(amount);
  const amountValid = amount.trim() !== '' && Number.isInteger(amountNum) && amountNum !== 0 && Math.abs(amountNum) <= 1_000_000;

  const grant = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !amountValid || !reason.trim()) return;
    const ok = await confirm({
      title: amountNum > 0 ? '크레딧을 지급할까요?' : '크레딧을 차감할까요?',
      body: (
        <p>
          <b>{user.email}</b> 에게 <b>{amountNum > 0 ? '+' : ''}{num(amountNum)}</b> 크레딧 ({reason.trim()})
        </p>
      ),
      confirmLabel: amountNum > 0 ? '지급' : '차감',
      danger: amountNum < 0,
    });
    if (!ok) return;
    const r = await run(
      () => api.post<{ balance: number }>(`/users/${encodeURIComponent(id)}/credits`, { amount: amountNum, reason: reason.trim() }),
      amountNum > 0 ? `${num(amountNum)} 크레딧을 지급했어요.` : `${num(-amountNum)} 크레딧을 차감했어요.`,
    );
    if (r) {
      setAmount('');
      setReason('');
      onChanged({ ...user, credits: r.balance });
      reload();
    }
  };

  return (
    <div className="adm-drawer-backdrop" onClick={onClose}>
      <aside className="adm-drawer" role="dialog" aria-label="회원 상세" onClick={(e) => e.stopPropagation()}>
        <header className="adm-drawer__head">
          <h2>회원 상세</h2>
          <button className="adm-icon-btn" aria-label="닫기" onClick={onClose}>
            ×
          </button>
        </header>
        {error && <ErrorBox error={error} onRetry={reload} />}
        {!user && loading && <Loading />}
        {user && (
          <div className="adm-drawer__body">
            <div className="adm-user-head">
              <strong>{user.email}</strong>
              <div className="adm-row">
                <span className={`adm-badge${user.role === 'ADMIN' ? ' adm-badge--violet' : ''}`}>{ROLE_LABEL[user.role]}</span>
                <span className={`adm-badge${user.status === 'SUSPENDED' ? ' adm-badge--red' : ' adm-badge--green'}`}>{STATUS_LABEL[user.status]}</span>
                {user.googleLinked && <span className="adm-badge">Google 연결</span>}
                {isMe && <span className="adm-badge adm-badge--violet">내 계정</span>}
              </div>
              <span className="adm-muted adm-small">
                가입 {formatDate(user.createdAt, true)} · ID <code>{user.id}</code>
              </span>
            </div>

            <dl className="adm-kv">
              <div>
                <dt>크레딧</dt>
                <dd>{num(user.credits)}</dd>
              </div>
              <div>
                <dt>활성 세션</dt>
                <dd>{num(user.activeSessions)}</dd>
              </div>
              <div>
                <dt>스와이프</dt>
                <dd>{num(user.swipes)}</dd>
              </div>
              <div>
                <dt>좋아요</dt>
                <dd>{num(user.likes)}</dd>
              </div>
              <div>
                <dt>슈퍼 좋아요</dt>
                <dd>{num(user.superLikes)}</dd>
              </div>
              <div>
                <dt>넘기기</dt>
                <dd>{num(user.passes)}</dd>
              </div>
              <div>
                <dt>AI 생성</dt>
                <dd>{num(user.mediaGenerations)}</dd>
              </div>
              <div>
                <dt>성별 · 모드</dt>
                <dd>
                  {user.gender === 'MALE' ? '남성' : user.gender === 'FEMALE' ? '여성' : '미설정'} ·{' '}
                  {user.audienceMode === 'FOR_HIM' ? 'Him' : user.audienceMode === 'FOR_HER' ? 'Her' : '미선택'}
                </dd>
              </div>
            </dl>

            <section>
              <h3 className="adm-subtitle">계정 관리</h3>
              {isMe && <p className="adm-muted adm-small">내 계정의 관리자 권한 해제와 정지는 할 수 없어요.</p>}
              <div className="adm-row adm-row--wrap">
                <button className="adm-btn" disabled={busy || (isMe && user.role === 'ADMIN')} onClick={() => void toggleAdmin()}>
                  {user.role === 'ADMIN' ? '관리자 해제' : '관리자 지정'}
                </button>
                <button
                  className={`adm-btn ${user.status === 'SUSPENDED' ? '' : 'adm-btn--danger-ghost'}`}
                  disabled={busy || (isMe && user.status === 'ACTIVE')}
                  onClick={() => void toggleSuspend()}
                >
                  {user.status === 'SUSPENDED' ? '정지 해제' : '계정 정지'}
                </button>
              </div>
            </section>

            <section>
              <h3 className="adm-subtitle">크레딧 지급 · 차감</h3>
              <form className="adm-credit-form" onSubmit={(e) => void grant(e)}>
                <input
                  className="adm-input"
                  type="number"
                  step={1}
                  placeholder="금액 (차감은 -)"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  aria-label="금액"
                />
                <input className="adm-input" placeholder="사유 (예: 이벤트 보상)" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="사유" />
                <button className="adm-btn adm-btn--primary" type="submit" disabled={busy || !amountValid || !reason.trim()}>
                  {amount.trim().startsWith('-') ? '차감' : '지급'}
                </button>
              </form>
              <div className="adm-row adm-row--wrap">
                {[10, 50, 100, 500].map((n) => (
                  <button key={n} type="button" className="adm-btn adm-btn--sm adm-btn--ghost" onClick={() => setAmount(String(n))}>
                    +{n}
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h3 className="adm-subtitle">크레딧 내역</h3>
              {user.creditHistory.length === 0 ? (
                <p className="adm-muted adm-small">내역이 없어요.</p>
              ) : (
                <table className="adm-table adm-table--compact">
                  <thead>
                    <tr>
                      <th>일시</th>
                      <th>사유</th>
                      <th className="adm-num">금액</th>
                    </tr>
                  </thead>
                  <tbody>
                    {user.creditHistory.map((h) => (
                      <tr key={h.id}>
                        <td className="adm-small">{formatDate(h.createdAt, true)}</td>
                        <td>{h.reason}</td>
                        <td className={`adm-num ${h.amount < 0 ? 'adm-neg' : 'adm-pos'}`}>
                          {h.amount > 0 ? '+' : ''}
                          {num(h.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        )}
      </aside>
    </div>
  );
}
