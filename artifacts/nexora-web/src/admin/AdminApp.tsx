import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, authApi, errorText, setUnauthorizedHandler } from './api';
import { AuditPage } from './pages/AuditPage';
import { CharacterEditor } from './pages/CharacterEditor';
import { CharactersPage } from './pages/CharactersPage';
import { CreatorReviewPage } from './pages/CreatorReviewPage';
import { CreatorReportsPage } from './pages/CreatorReportsPage';
import { AuthorsPage } from './pages/AuthorsPage';
import { ShortsPage } from './pages/ShortsPage';
import { UserWorldsPage } from './pages/UserWorldsPage';
import { DashboardPage } from './pages/DashboardPage';
import { HomeNoticePage } from './pages/HomeNoticePage';
import { OperationsPage } from './pages/OperationsPage';
import { QaChatPage } from './pages/QaChatPage';
import { UsersPage } from './pages/UsersPage';
import { WorldEditor, WorldsPage } from './pages/WorldsPage';
import { Link, Loading, UiProvider, useHashRoute } from './ui';
import './admin.css';

type Session =
  | { state: 'loading' }
  | { state: 'signed-out'; error?: string }
  | { state: 'not-admin'; email?: string }
  | { state: 'admin'; email: string; id: string };

const NAV: { key: string; label: string; icon: string }[] = [
  { key: 'dashboard', label: '대시보드', icon: '▦' },
  { key: 'characters', label: '캐릭터', icon: '☺' },
  { key: 'worlds', label: '세계관', icon: '◎' },
  { key: 'creator', label: '크리에이터 심사', icon: '✓' },
  { key: 'creator-reports', label: '캐릭터 신고', icon: '⚑' },
  { key: 'authors', label: '작가', icon: '✎' },
  { key: 'shorts', label: '숏츠 심사', icon: '▶' },
  { key: 'user-worlds', label: '세계관 심사', icon: '◍' },
  { key: 'home', label: '홈 화면 · 공지', icon: '⌂' },
  { key: 'users', label: '회원', icon: '♟' },
  { key: 'operations', label: '운영 설정', icon: '⚙' },
  { key: 'audit', label: '활동 기록', icon: '☰' },
  { key: 'qa', label: 'QA 채팅', icon: '✉' },
];

export function AdminApp() {
  return (
    <UiProvider>
      <AdminRoot />
    </UiProvider>
  );
}

function AdminRoot() {
  const [session, setSession] = useState<Session>({ state: 'loading' });

  const check = useCallback(async () => {
    try {
      const { user } = await authApi.adminMe();
      setSession({ state: 'admin', ...user });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NOT_ADMIN') setSession({ state: 'not-admin' });
      else if (e instanceof ApiError && e.status === 401) setSession({ state: 'signed-out' });
      else setSession({ state: 'signed-out', error: errorText(e) });
    }
  }, []);

  useEffect(() => {
    void check();
    setUnauthorizedHandler(() => setSession({ state: 'signed-out', error: '로그인이 만료되었어요. 다시 로그인해 주세요.' }));
    return () => setUnauthorizedHandler(undefined);
  }, [check]);

  const logout = async () => {
    await authApi.logout().catch(() => undefined);
    setSession({ state: 'signed-out' });
  };

  if (session.state === 'loading') {
    return (
      <div className="adm adm-center" dir="ltr" lang="ko">
        <Loading text="세션 확인 중…" />
      </div>
    );
  }
  if (session.state !== 'admin') {
    return <LoginScreen session={session} onSignedIn={check} onLogout={logout} />;
  }
  return <Shell email={session.email} adminId={session.id} onLogout={logout} />;
}

function LoginScreen({
  session,
  onSignedIn,
  onLogout,
}: {
  session: Exclude<Session, { state: 'admin' } | { state: 'loading' }>;
  onSignedIn: () => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(session.state === 'signed-out' ? session.error : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await authApi.login(email.trim(), password);
      setPassword('');
      await onSignedIn();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm adm-login" dir="ltr" lang="ko">
      <div className="adm-login__card">
        <div className="adm-brand adm-brand--lg">
          <img src={`${import.meta.env.BASE_URL}justu-mark.png`} alt="" />
          <span>
            JUSTU <b>Admin</b>
          </span>
        </div>
        {session.state === 'not-admin' ? (
          <>
            <div className="adm-error-box" role="alert">
              <p>이 계정은 관리자 권한이 없어요. 관리자 계정으로 다시 로그인해 주세요.</p>
            </div>
            <button className="adm-btn adm-btn--primary adm-btn--block" onClick={() => void onLogout()}>
              로그아웃하고 다른 계정으로 로그인
            </button>
          </>
        ) : (
          <form onSubmit={(e) => void submit(e)} className="adm-login__form">
            <h1>관리자 로그인</h1>
            <p className="adm-muted">JUSTU 앱 콘텐츠와 회원을 관리하는 사내 콘솔이에요.</p>
            <label className="adm-field">
              <span className="adm-field__label">이메일</span>
              <input
                className="adm-input"
                type="email"
                name="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="adm-field">
              <span className="adm-field__label">비밀번호</span>
              <input
                className="adm-input"
                type="password"
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {error && (
              <div className="adm-error-box" role="alert">
                <p>{error}</p>
              </div>
            )}
            <button className="adm-btn adm-btn--primary adm-btn--block" type="submit" disabled={busy}>
              {busy ? '로그인 중…' : '로그인'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function Shell({ email, adminId, onLogout }: { email: string; adminId: string; onLogout: () => Promise<void> }) {
  const route = useHashRoute();
  const [section = 'dashboard', sub] = route;

  let page;
  switch (section) {
    case 'characters':
      page = sub ? <CharacterEditor key={sub} id={sub === 'new' ? undefined : sub} /> : <CharactersPage />;
      break;
    case 'worlds':
      page = sub ? <WorldEditor key={sub} id={sub === 'new' ? undefined : sub} /> : <WorldsPage />;
      break;
    case 'creator':
      page = <CreatorReviewPage id={sub} />;
      break;
    case 'creator-reports':
      page = <CreatorReportsPage />;
      break;
    case 'authors':
      page = <AuthorsPage />;
      break;
    case 'shorts':
      page = <ShortsPage />;
      break;
    case 'user-worlds':
      page = <UserWorldsPage />;
      break;
    case 'home':
      page = <HomeNoticePage />;
      break;
    case 'users':
      page = <UsersPage adminId={adminId} />;
      break;
    case 'operations':
      page = <OperationsPage />;
      break;
    case 'audit':
      page = <AuditPage />;
      break;
    case 'qa':
      page = <QaChatPage />;
      break;
    default:
      page = <DashboardPage />;
  }

  return (
    <div className="adm adm-shell" dir="ltr" lang="ko">
      <aside className="adm-sidebar">
        <div className="adm-brand">
          <img src={`${import.meta.env.BASE_URL}justu-mark.png`} alt="" />
          <span>
            JUSTU <b>Admin</b>
          </span>
        </div>
        <nav>
          {NAV.map((n) => (
            <Link
              key={n.key}
              to={n.key}
              className={`adm-nav${(section || 'dashboard') === n.key ? ' is-active' : ''}`}
            >
              <span className="adm-nav__icon" aria-hidden="true">
                {n.icon}
              </span>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="adm-sidebar__foot">
          <span className="adm-muted" title={email}>
            {email}
          </span>
          <button className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => void onLogout()}>
            로그아웃
          </button>
        </div>
      </aside>
      <main className={`adm-main${section === 'qa' ? ' adm-main--flush' : ''}`}>{page}</main>
    </div>
  );
}
