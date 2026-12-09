import type { AdminCharacter, AdminDashboard } from '@nexora/shared';
import { api } from '../api';
import { characterImage } from '../portraits';
import { ErrorBox, Link, Loading, PageHeader, num, useLoad } from '../ui';

export function DashboardPage() {
  const { data, error, loading, reload } = useLoad(
    () =>
      Promise.all([
        api.get<AdminDashboard>('/dashboard'),
        api.get<{ characters: AdminCharacter[] }>('/characters').catch(() => ({ characters: [] as AdminCharacter[] })),
      ]),
    [],
  );

  return (
    <>
      <PageHeader
        title="대시보드"
        sub="JUSTU 앱 현황 한눈에 보기"
        actions={
          <button className="adm-btn" onClick={reload} disabled={loading}>
            새로고침
          </button>
        }
      />
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && <DashboardBody d={data[0]} characters={data[1].characters} />}
    </>
  );
}

function DashboardBody({ d, characters }: { d: AdminDashboard; characters: AdminCharacter[] }) {
  const cards: { label: string; value: string; sub?: string; accent?: boolean }[] = [
    { label: '회원', value: num(d.users.total), sub: `관리자 ${d.users.admins} · 정지 ${d.users.suspended}`, accent: true },
    { label: '최근 7일 가입', value: num(d.users.last7Days) },
    { label: '활성 세션', value: num(d.activity.activeSessions), sub: `7일 스와이프 ${num(d.activity.swipes7Days)} · 좋아요 ${num(d.activity.likes7Days)}` },
    { label: '비회원 체험 (24시간)', value: num(d.guest.trials24h), sub: `메시지 ${num(d.guest.messages24h)}건` },
    {
      label: '크레딧 잔액 합계',
      value: num(d.credits.balanceTotal),
      sub: `AI 생성 ${num(d.credits.generations)}회 (성공 ${num(d.credits.generationsSucceeded)})`,
    },
    {
      label: '콘텐츠',
      value: `${num(d.content.characters)}명`,
      sub: `공개 ${d.content.published} · 세계관 ${d.content.worlds}개`,
    },
    { label: '영상 있는 캐릭터', value: `${num(d.content.withVideo)}명` },
  ];
  const max = Math.max(1, ...d.signupsByDay.map((s) => s.count));
  const byId = new Map(characters.map((c) => [c.character.id, c.character]));
  const topMax = Math.max(1, ...d.topLiked.map((t) => t.likes));

  return (
    <div className="adm-dash">
      <div className="adm-stats">
        {cards.map((c) => (
          <div key={c.label} className={`adm-stat${c.accent ? ' adm-stat--accent' : ''}`}>
            <span className="adm-stat__label">{c.label}</span>
            <strong className="adm-stat__value">{c.value}</strong>
            {c.sub && <span className="adm-stat__sub">{c.sub}</span>}
          </div>
        ))}
      </div>

      <div className="adm-dash__row">
        <section className="adm-card">
          <h2 className="adm-card__title">최근 14일 가입</h2>
          <div className="adm-bars" role="img" aria-label="최근 14일 일별 가입자 수">
            {d.signupsByDay.map((s) => (
              <div key={s.date} className="adm-bars__col" title={`${s.date}: ${s.count}명`}>
                <span className="adm-bars__value">{s.count || ''}</span>
                <span className="adm-bars__bar" style={{ blockSize: `${Math.max(2, (s.count / max) * 100)}%` }} />
                <span className="adm-bars__label">{s.date.slice(5).replace('-', '/')}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="adm-card">
          <h2 className="adm-card__title">인기 캐릭터 TOP 10 (좋아요)</h2>
          {d.topLiked.length === 0 ? (
            <p className="adm-muted">아직 좋아요 기록이 없어요.</p>
          ) : (
            <ol className="adm-top">
              {d.topLiked.map((t, i) => {
                const c = byId.get(t.characterId);
                const img = c && characterImage(c);
                return (
                  <li key={t.characterId}>
                    <span className="adm-top__rank">{i + 1}</span>
                    {img ? <img className="adm-thumb adm-thumb--sm" src={img} alt="" /> : <span className="adm-thumb adm-thumb--sm" />}
                    <Link to={`characters/${t.characterId}`} className="adm-top__name">
                      {t.name}
                    </Link>
                    <span className="adm-top__bar">
                      <span style={{ inlineSize: `${(t.likes / topMax) * 100}%` }} />
                    </span>
                    <span className="adm-top__count">♥ {num(t.likes)}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
