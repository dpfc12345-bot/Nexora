import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, errorText, fileUrl, uploadFile, UPLOAD_LIMITS, api, uploadNameOf } from './api';

/* ───────── 해시 라우팅 ───────── */

export function useHashRoute(): string[] {
  const read = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const on = () => setParts(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return parts;
}

let navGuard: (() => boolean) | undefined;
/** 저장하지 않은 변경이 있으면 이동 전에 확인한다 */
export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const before = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', before);
    navGuard = () => window.confirm('저장하지 않은 변경 사항이 있어요. 이동할까요?');
    return () => {
      window.removeEventListener('beforeunload', before);
      navGuard = undefined;
    };
  }, [dirty]);
}

/** force: 저장·삭제 직후처럼 변경 사항이 이미 반영된 이동 */
export function navigate(path: string, opts?: { force?: boolean }) {
  if (!opts?.force && navGuard && !navGuard()) return;
  navGuard = undefined;
  window.location.hash = `#/${path.replace(/^\/+/, '')}`;
}

export function Link({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={`#/${to}`}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}

/* ───────── 데이터 불러오기 ───────── */

export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    let alive = true;
    setLoading(true);
    loadRef
      .current()
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => alive && setError(errorText(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload, setData };
}

/* ───────── 토스트 & 확인 창 ───────── */

type Toast = { id: number; kind: 'ok' | 'error' | 'info'; text: string };
type ConfirmState = { title: string; body?: ReactNode; danger?: boolean; confirmLabel?: string; resolve: (v: boolean) => void };

interface UiContextValue {
  toast: (kind: Toast['kind'], text: string) => void;
  confirm: (opts: Omit<ConfirmState, 'resolve'>) => Promise<boolean>;
}
const UiContext = createContext<UiContextValue | null>(null);

export function UiProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dialog, setDialog] = useState<ConfirmState | null>(null);
  const idRef = useRef(0);
  const toast = useCallback((kind: Toast['kind'], text: string) => {
    const id = ++idRef.current;
    setToasts((t) => [...t, { id, kind, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3500);
  }, []);
  const confirm = useCallback(
    (opts: Omit<ConfirmState, 'resolve'>) => new Promise<boolean>((resolve) => setDialog({ ...opts, resolve })),
    [],
  );
  const close = (v: boolean) => {
    dialog?.resolve(v);
    setDialog(null);
  };
  return (
    <UiContext.Provider value={{ toast, confirm }}>
      {children}
      <div className="adm adm-toasts" dir="ltr" lang="ko" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`adm-toast adm-toast--${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'}>
            <span>{t.kind === 'ok' ? '✓' : t.kind === 'error' ? '!' : 'i'}</span>
            {t.text}
          </div>
        ))}
      </div>
      {dialog && (
        <div className="adm adm-modal-backdrop" dir="ltr" lang="ko" onClick={() => close(false)}>
          <div className="adm-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h3>{dialog.title}</h3>
            {dialog.body && <div className="adm-modal__body">{dialog.body}</div>}
            <div className="adm-modal__actions">
              <button className="adm-btn" onClick={() => close(false)}>
                취소
              </button>
              <button
                className={`adm-btn ${dialog.danger ? 'adm-btn--danger' : 'adm-btn--primary'}`}
                onClick={() => close(true)}
                autoFocus
              >
                {dialog.confirmLabel ?? '확인'}
              </button>
            </div>
          </div>
        </div>
      )}
    </UiContext.Provider>
  );
}

export function useUi(): UiContextValue {
  const v = useContext(UiContext);
  if (!v) throw new Error('UiProvider missing');
  return v;
}

/** 저장 등 작업 실행 + 성공/실패 토스트 */
export function useAction() {
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, success?: string): Promise<T | undefined> => {
      setBusy(true);
      try {
        const r = await fn();
        if (success) toast('ok', success);
        return r;
      } catch (e) {
        toast('error', errorText(e));
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { busy, run };
}

/* ───────── 공용 부품 ───────── */

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="adm-page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="adm-muted">{sub}</p>}
      </div>
      {actions && <div className="adm-page-head__actions">{actions}</div>}
    </header>
  );
}

export function ContentNote() {
  return <div className="adm-note">저장하면 앱에 1분 안에 반영돼요 (앱 업데이트 필요 없음)</div>;
}

export function Loading({ text = '불러오는 중…' }: { text?: string }) {
  return (
    <div className="adm-loading" role="status">
      <span className="adm-spinner" />
      {text}
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="adm-error-box" role="alert">
      <p>{error}</p>
      {onRetry && (
        <button className="adm-btn" onClick={onRetry}>
          다시 시도
        </button>
      )}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className={`adm-toggle${disabled ? ' is-disabled' : ''}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="adm-toggle__track" aria-hidden="true">
        <span className="adm-toggle__thumb" />
      </span>
      {label && <span>{label}</span>}
    </label>
  );
}

export function Field({
  label,
  hint,
  children,
  wide,
  required,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  required?: boolean;
}) {
  return (
    <label className={`adm-field${wide ? ' adm-field--wide' : ''}`}>
      <span className="adm-field__label">
        {label}
        {required && <em className="adm-req">*</em>}
      </span>
      {children}
      {hint && <span className="adm-field__hint">{hint}</span>}
    </label>
  );
}

export function TextInput({
  value,
  onChange,
  multiline,
  rows = 3,
  ...rest
}: {
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  maxLength?: number;
  dir?: string;
  disabled?: boolean;
}) {
  return multiline ? (
    <textarea className="adm-input" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
  ) : (
    <input className="adm-input" value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
  );
}

/** 관심사 등 짧은 목록 입력 (Enter 또는 쉼표로 추가) */
export function ChipsInput({
  value,
  onChange,
  placeholder,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const items = draft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((s) => !value.includes(s));
    if (items.length) onChange([...value, ...items]);
    setDraft('');
  };
  return (
    <div className="adm-chips">
      {value.map((v, i) => (
        <span key={`${v}-${i}`} className="adm-chip">
          {v}
          <button type="button" aria-label={`${v} 삭제`} onClick={() => onChange(value.filter((_, j) => j !== i))}>
            ×
          </button>
        </span>
      ))}
      <input
        value={draft}
        placeholder={placeholder ?? '입력 후 Enter'}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            add();
          } else if (e.key === 'Backspace' && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={add}
      />
    </div>
  );
}

/** 규칙처럼 문장 단위 목록 */
export function ListInput({
  value,
  onChange,
  max = 10,
  placeholder,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  max?: number;
  placeholder?: string;
}) {
  return (
    <div className="adm-list-input">
      {value.map((v, i) => (
        <div key={i} className="adm-list-input__row">
          <span className="adm-muted">{i + 1}.</span>
          <input className="adm-input" value={v} placeholder={placeholder} onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} />
          <button type="button" className="adm-icon-btn" aria-label="삭제" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            ×
          </button>
        </div>
      ))}
      {value.length < max && (
        <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => onChange([...value, ''])}>
          + 항목 추가
        </button>
      )}
    </div>
  );
}

export function Tabs<K extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { key: K; label: ReactNode }[];
  active: K;
  onChange: (k: K) => void;
}) {
  return (
    <div className="adm-tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={active === t.key}
          className={`adm-tab${active === t.key ? ' is-active' : ''}`}
          onClick={() => onChange(t.key)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** 이미지·영상 올리기 (미리보기, 교체, 제거) */
export function MediaField({
  kind,
  value,
  onChange,
  fallback,
  fallbackLabel,
}: {
  kind: 'image' | 'video';
  value: string | undefined;
  onChange: (url: string | undefined) => void;
  /** 업로드가 없을 때 보여 줄 앱 기본 이미지 */
  fallback?: string;
  fallbackLabel?: string;
}) {
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // 이번 편집 중에 올렸다가 바로 버린 파일만 서버에서 지운다 (저장된 파일은 앱이 쓰고 있을 수 있음)
  const sessionUploads = useRef(new Set<string>());
  const src = fileUrl(value);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await uploadFile(file, kind);
      sessionUploads.current.add(r.url);
      const prev = value;
      onChange(r.url);
      discard(prev);
      toast('ok', kind === 'image' ? '이미지를 올렸어요. 저장해야 앱에 반영돼요.' : '영상을 올렸어요. 저장해야 앱에 반영돼요.');
    } catch (e) {
      toast('error', e instanceof ApiError ? e.message : errorText(e));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };
  const discard = (url: string | undefined) => {
    const name = uploadNameOf(url);
    if (url && name && sessionUploads.current.has(url)) {
      sessionUploads.current.delete(url);
      void api.del(`/uploads/${name}`).catch(() => undefined);
    }
  };

  const limit = kind === 'image' ? 'PNG·JPEG·WebP, 8MB까지' : 'MP4, 60MB까지 (10초 내외 권장)';
  return (
    <div className={`adm-media adm-media--${kind}`}>
      <div className="adm-media__preview">
        {src ? (
          kind === 'image' ? (
            <img src={src} alt="" />
          ) : (
            <video src={src} controls muted playsInline loop />
          )
        ) : fallback ? (
          <>
            <img src={fallback} alt="" />
            <span className="adm-media__badge">앱 기본 이미지</span>
          </>
        ) : (
          <span className="adm-media__empty">{fallbackLabel ?? (kind === 'image' ? '이미지 없음' : '영상 없음')}</span>
        )}
        {busy && (
          <div className="adm-media__busy">
            <span className="adm-spinner" /> 올리는 중…
          </div>
        )}
      </div>
      <div className="adm-media__actions">
        <input
          ref={inputRef}
          type="file"
          hidden
          accept={UPLOAD_LIMITS[kind].types.join(',')}
          onChange={(e) => void pick(e.target.files?.[0])}
        />
        <button type="button" className="adm-btn adm-btn--sm" disabled={busy} onClick={() => inputRef.current?.click()}>
          {value ? '교체' : kind === 'image' ? '이미지 올리기' : '영상 올리기'}
        </button>
        {value && (
          <button
            type="button"
            className="adm-btn adm-btn--sm adm-btn--ghost"
            disabled={busy}
            onClick={() => {
              discard(value);
              onChange(undefined);
            }}
          >
            제거
          </button>
        )}
        <span className="adm-field__hint">{limit}</span>
      </div>
    </div>
  );
}

export const formatDate = (iso: string, withTime = false) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
};
export const num = (n: number) => n.toLocaleString('ko-KR');

export function Pagination({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="adm-pagination">
      <button className="adm-btn adm-btn--sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        ‹ 이전
      </button>
      <span>
        {page} / {pages} 페이지 · 총 {num(total)}건
      </span>
      <button className="adm-btn adm-btn--sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        다음 ›
      </button>
    </div>
  );
}

/** 목록 순서 바꾸기 (위/아래 버튼 + 드래그) */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}
