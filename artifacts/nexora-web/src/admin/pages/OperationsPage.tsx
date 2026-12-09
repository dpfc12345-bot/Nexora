import { pickText, type AppSettings, type OperationsSettings } from '@nexora/shared';
import { useState } from 'react';
import { api } from '../api';
import { ContentNote, ErrorBox, Field, Loading, PageHeader, Toggle, useAction, useLoad, useUi, useUnsavedGuard } from '../ui';
import { cleanText, LocalizedInputs } from './HomeNoticePage';

export function OperationsPage() {
  const { data, error, loading, reload } = useLoad(() => api.get<AppSettings>('/settings').then((s) => s.operations), []);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data || loading) return <Loading />;
  return <OperationsForm initial={data} />;
}

const FEATURES: { key: keyof OperationsSettings['features']; label: string; hint: string }[] = [
  { key: 'swipe', label: '스와이프', hint: '카드를 넘기며 좋아요/넘기기 하는 화면' },
  { key: 'studio', label: '스튜디오', hint: 'AI 이미지·영상 만들기, 내 캐릭터 만들기' },
  { key: 'people', label: '실제 사람', hint: '실제 사용자끼리 만나는 기능' },
];

function OperationsForm({ initial }: { initial: OperationsSettings }) {
  const [ops, setOps] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const { run, busy } = useAction();
  const { confirm } = useUi();
  const dirty = JSON.stringify(ops) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);

  const intField = (key: 'guestTrialLimit' | 'mediaImageCredits' | 'mediaVideoCredits', max: number) => (
    <input
      className="adm-input"
      type="number"
      min={0}
      max={max}
      step={1}
      value={ops[key]}
      onChange={(e) => setOps((o) => ({ ...o, [key]: Math.max(0, Math.min(max, Math.round(Number(e.target.value) || 0))) }))}
    />
  );

  const save = async () => {
    const turningOn = ops.maintenance.enabled && !saved.maintenance.enabled;
    const disabled = FEATURES.filter((f) => !ops.features[f.key] && saved.features[f.key]).map((f) => f.label);
    if (turningOn || disabled.length) {
      const ok = await confirm({
        title: turningOn ? '점검 모드를 켤까요?' : '기능을 끌까요?',
        body: (
          <>
            {turningOn && <p>저장하면 1분 안에 <b>모든 앱 사용자</b>에게 점검 안내 화면이 보이고 앱을 쓸 수 없어요.</p>}
            {disabled.length > 0 && <p>앱에서 <b>{disabled.join(', ')}</b> 기능이 사라져요.</p>}
          </>
        ),
        danger: true,
        confirmLabel: '저장',
      });
      if (!ok) return;
    }
    const body: OperationsSettings = { ...ops, maintenance: { ...ops.maintenance, message: cleanText(ops.maintenance.message) } };
    const r = await run(() => api.put<OperationsSettings>('/settings/operations', body), '운영 설정을 저장했어요. 앱에 1분 안에 반영돼요.');
    if (r) {
      setOps(r);
      setSaved(r);
    }
  };

  return (
    <>
      <PageHeader
        title="운영 설정"
        sub="앱 전체 동작에 바로 영향을 주는 설정이에요. 신중하게 바꿔 주세요."
        actions={
          <>
            {dirty && (
              <button className="adm-btn adm-btn--ghost" onClick={() => setOps(saved)}>
                되돌리기
              </button>
            )}
            <button className="adm-btn adm-btn--primary" disabled={!dirty || busy} onClick={() => void save()}>
              {busy ? '저장 중…' : '저장'}
            </button>
          </>
        }
      />
      <ContentNote />
      {saved.maintenance.enabled && (
        <div className="adm-warn-banner" role="alert">
          ⚠ 지금 점검 모드가 켜져 있어요. 앱 사용자는 점검 안내 화면만 볼 수 있어요.
        </div>
      )}
      <div className="adm-ops">
        <section className="adm-card">
          <h2 className="adm-card__title">체험 · 크레딧</h2>
          <div className="adm-grid">
            <Field label="비회원 무료 체험 대화 수 (24시간)" hint="0이면 가입해야 대화할 수 있어요. (0~1000)">
              {intField('guestTrialLimit', 1000)}
            </Field>
            <Field label="AI 이미지 1회 크레딧" hint="스튜디오 이미지 생성 비용">
              {intField('mediaImageCredits', 100000)}
            </Field>
            <Field label="AI 영상 1회 크레딧" hint="스튜디오 영상 생성 비용">
              {intField('mediaVideoCredits', 100000)}
            </Field>
          </div>
        </section>

        <section className="adm-card">
          <h2 className="adm-card__title">기능 켜고 끄기</h2>
          <div className="adm-feature-list">
            {FEATURES.map((f) => (
              <div key={f.key} className="adm-feature">
                <div>
                  <strong>{f.label}</strong>
                  <span className="adm-muted adm-small">{f.hint}</span>
                </div>
                <Toggle
                  checked={ops.features[f.key]}
                  onChange={(v) => setOps((o) => ({ ...o, features: { ...o.features, [f.key]: v } }))}
                  label={ops.features[f.key] ? '켜짐' : '꺼짐'}
                />
              </div>
            ))}
          </div>
        </section>

        <section className={`adm-card${ops.maintenance.enabled ? ' adm-card--danger' : ''}`}>
          <div className="adm-card__head">
            <h2 className="adm-card__title">점검 모드</h2>
            <Toggle
              checked={ops.maintenance.enabled}
              onChange={(v) => setOps((o) => ({ ...o, maintenance: { ...o.maintenance, enabled: v } }))}
              label={ops.maintenance.enabled ? '켜짐' : '꺼짐'}
            />
          </div>
          <p className="adm-warn-text">
            ⚠ 켜면 앱 전체에 점검 안내 화면이 떠서 <b>모든 사용자가 앱을 쓸 수 없어요</b>. 서버 점검이 끝나면 꼭 다시 꺼 주세요.
          </p>
          <h3 className="adm-subtitle">안내 문구 (비우면 앱 기본 문구)</h3>
          <LocalizedInputs
            value={ops.maintenance.message}
            max={300}
            multiline
            onChange={(v) => setOps((o) => ({ ...o, maintenance: { ...o.maintenance, message: v } }))}
          />
          {pickText(ops.maintenance.message, 'ko') && (
            <div className="adm-maint-preview">
              <span>🛠</span>
              <p>{pickText(ops.maintenance.message, 'ko')}</p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
