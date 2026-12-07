import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { AiCharacter, AuthUser, SwipeAction } from '@nexora/shared';
import type { DiscoveryController } from '../api/discovery';
import { useLocale } from '../i18n/LocaleProvider';
import { sceneForKey } from '../avatar/scenes';
import './discovery-ui.css';

export interface DiscoveryScreenProps {
  user: AuthUser;
  discovery: DiscoveryController;
  onOpenChat: (character: AiCharacter) => void;
  onSignOut: () => Promise<void>;
}

const portraitFor = (portrait: AiCharacter['portrait']): string => sceneForKey(portrait);

export function DiscoveryScreen({ user, discovery, onOpenChat, onSignOut }: DiscoveryScreenProps) {
  const { locale, setLocale } = useLocale();
  const isArabic = locale === 'ar';
  const [activeIndex, setActiveIndex] = useState(0);
  const [detail, setDetail] = useState<AiCharacter | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [swiping, setSwiping] = useState(false);
  const [actionError, setActionError] = useState('');
  const [signOutPending, setSignOutPending] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [dragX, setDragX] = useState(0);
  const pointerStart = useRef<{ x: number; id: number } | null>(null);
  const card = discovery.characters[activeIndex];
  const copy = isArabic
    ? {
        title: 'تعارف على رفقاء جدد',
        subtitle: 'كل شخصية هنا خيالية ومُنشأة بالذكاء الاصطناعي.',
        hello: 'مرحبًا',
        signOut: 'تسجيل الخروج',
        profile: 'عرض الملف الشخصي',
        pass: 'تخطي',
        like: 'إعجاب',
        superLike: 'إعجاب مميز',
        allDone: 'وصلت إلى نهاية القائمة',
        allDoneHint: 'يمكنك العودة لاحقًا لاستكشاف المزيد.',
        retry: 'إعادة المحاولة',
        loading: 'جارٍ العثور على رفقاء',
        errorTitle: 'تعذّر تحميل الاستكشاف',
        ai: 'شخصية ذكاء اصطناعي',
        age: 'سنة',
        interests: 'اهتمامات',
        personality: 'الشخصية',
        relationship: 'أسلوب العلاقة',
        conversation: 'أسلوب المحادثة',
        language: 'اللغة واللهجة',
        close: 'إغلاق',
        start: 'ابدأ محادثة',
        detailsError: 'تعذّر تحميل الملف الشخصي.',
        actionError: 'لم يتم حفظ اختيارك. حاول مرة أخرى.',
        emptyBio: 'تعرّف على هذه الشخصية من خلال محادثة جديدة.',
        fictional: 'شخصية خيالية',
      }
    : {
        title: 'Meet someone new',
        subtitle: 'Every companion is fictional and AI-generated.',
        hello: 'Hello',
        signOut: 'Sign out',
        profile: 'View profile',
        pass: 'Pass',
        like: 'Like',
        superLike: 'Super like',
        allDone: 'You’re all caught up',
        allDoneHint: 'Come back later to discover more companions.',
        retry: 'Try again',
        loading: 'Finding companions',
        errorTitle: 'Discovery could not load',
        ai: 'AI-generated character',
        age: 'years old',
        interests: 'Interests',
        personality: 'Personality',
        relationship: 'Relationship style',
        conversation: 'Conversation style',
        language: 'Language & dialect',
        close: 'Close',
        start: 'Start a conversation',
        detailsError: 'This profile could not be loaded.',
        actionError: 'Your choice wasn’t saved. Please try again.',
        emptyBio: 'Get to know this character in a new conversation.',
        fictional: 'FICTIONAL COMPANION',
      };

  useEffect(() => {
    setActiveIndex(0);
  }, [discovery.characters]);

  async function decide(action: SwipeAction) {
    if (!card || swiping) return;
    setSwiping(true);
    setActionError('');
    try {
      await discovery.swipe(card.id, action);
      setActiveIndex(0);
      setDragX(0);
    } catch {
      setActionError(copy.actionError);
    } finally {
      setSwiping(false);
    }
  }

  async function openProfile(character: AiCharacter) {
    setDetail(character);
    setDetailLoading(true);
    setDetailError('');
    try {
      setDetail(await discovery.getCharacter(character.id));
    } catch {
      setDetailError(copy.detailsError);
    } finally {
      setDetailLoading(false);
    }
  }

  async function signOut() {
    setSignOutPending(true);
    setSignOutError('');
    try {
      await onSignOut();
    } catch {
      setSignOutError(isArabic ? 'تعذّر تسجيل الخروج. حاول مرة أخرى.' : 'Could not sign out. Please try again.');
    } finally {
      setSignOutPending(false);
    }
  }

  function beginDrag(event: ReactPointerEvent<HTMLElement>) {
    if ((event.target as HTMLElement).closest('button')) return;
    pointerStart.current = { x: event.clientX, id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: ReactPointerEvent<HTMLElement>) {
    if (pointerStart.current?.id === event.pointerId) {
      setDragX(event.clientX - pointerStart.current.x);
    }
  }

  function endDrag(event: ReactPointerEvent<HTMLElement>) {
    const start = pointerStart.current;
    if (!start || start.id !== event.pointerId) return;
    const distance = event.clientX - start.x;
    pointerStart.current = null;
    if (Math.abs(distance) > 90) {
      void decide(distance > 0 ? 'LIKE' : 'PASS');
    } else {
      setDragX(0);
    }
  }

  function closeDetail() {
    setDetail(null);
    setDetailError('');
  }

  return (
    <main className="nx-discovery">
      <header className="nx-topbar">
        <div className="nx-brand"><img className="nx-brand__mark" src={`${import.meta.env.BASE_URL}justu-mark.png`} alt="" aria-hidden="true" /><span>JUSTU</span></div>
        <div className="nx-topbar__account">
          <span className="nx-topbar__welcome">{copy.hello}, <b>{user.email}</b></span>
          <button className="nx-language nx-language--compact" type="button" onClick={() => setLocale(isArabic ? 'en' : 'ar')}>
            {isArabic ? 'EN' : 'ع'}
          </button>
          <button className="nx-text-button" type="button" onClick={() => void discovery.refresh()}>{copy.retry}</button>
          <button className="nx-text-button" type="button" onClick={() => void signOut()} disabled={signOutPending}>{signOutPending ? '…' : copy.signOut}</button>
        </div>
      </header>
      {signOutError && <p className="nx-inline-error" role="alert">{signOutError}</p>}

      <section className="nx-discovery__content" aria-labelledby="nx-discovery-title">
        <div className="nx-discovery__heading">
          <div>
            <p className="nx-kicker">01 / DISCOVER</p>
            <h1 id="nx-discovery-title">{copy.title}</h1>
            <p>{copy.subtitle}</p>
          </div>
          <span className="nx-ai-disclosure"><span aria-hidden="true">AI</span>{copy.ai}</span>
        </div>

        {discovery.loading && !card ? (
          <div className="nx-loading" aria-label={copy.loading}>
            <div className="nx-loading__image" />
            <div className="nx-loading__lines"><i /><i /><i /></div>
          </div>
        ) : discovery.error && !card ? (
          <div className="nx-state nx-state--error" role="alert">
            <span className="nx-state__index">!</span>
            <h2>{copy.errorTitle}</h2>
            <p>{discovery.error}</p>
            <button className="nx-primary-button nx-primary-button--small" type="button" onClick={() => void discovery.refresh()}>{copy.retry}</button>
          </div>
        ) : !card ? (
          <div className="nx-state">
            <img className="nx-state__brand" src={`${import.meta.env.BASE_URL}justu-mark.png`} alt="JUSTU" />
            <h2>{copy.allDone}</h2>
            <p>{copy.allDoneHint}</p>
            <button className="nx-primary-button nx-primary-button--small" type="button" onClick={() => void discovery.refresh()}>{copy.retry}</button>
          </div>
        ) : (
          <div className="nx-discovery__stage">
            <div
              className={`nx-profile-card${swiping ? ' is-busy' : ''}`}
              style={{ '--drag-x': `${dragX}px`, '--drag-rotate': `${dragX * 0.035}deg` } as CSSProperties}
              onPointerDown={beginDrag}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={() => { pointerStart.current = null; setDragX(0); }}
              role="group"
              aria-label={`${card.name}, ${card.age} ${copy.age}`}
            >
              <div className="nx-profile-card__image">
                {portraitFor(card.portrait) ? (
                  <img src={portraitFor(card.portrait) ?? ''} alt="" draggable={false} />
                ) : (
                  <div className={`nx-portrait-fallback nx-portrait-fallback--${card.portrait}`} aria-hidden="true">
                    <span>{card.name.slice(0, 1).toLocaleUpperCase()}</span>
                  </div>
                )}
                <div className="nx-profile-card__image-shade" />
                <span className="nx-ai-stamp"><span>AI</span>{copy.fictional}</span>
                <div className="nx-profile-card__identity">
                  <h2>{card.name}<span>, {card.age}</span></h2>
                  <p>{card.city}, {card.country}</p>
                </div>
              </div>
              <div className="nx-profile-card__body">
                <p className="nx-profile-card__occupation">{card.occupation}</p>
                <p className="nx-profile-card__bio">{card.bio}</p>
                <div className="nx-profile-card__interests" aria-label={copy.interests}>
                  {card.interests.slice(0, 4).map((interest) => <span key={interest}>{interest}</span>)}
                </div>
                <button className="nx-profile-link" type="button" onClick={() => void openProfile(card)}>
                  {copy.profile}<span aria-hidden="true">↗</span>
                </button>
              </div>
            </div>
            <div className="nx-card-controls" aria-label={copy.title}>
              <button type="button" className="nx-action nx-action--pass" onClick={() => void decide('PASS')} disabled={swiping} aria-label={copy.pass}>
                <span aria-hidden="true">×</span><small>{copy.pass}</small>
              </button>
              <button type="button" className="nx-action nx-action--like" onClick={() => void decide('LIKE')} disabled={swiping} aria-label={copy.like}>
                <span aria-hidden="true">♡</span><small>{copy.like}</small>
              </button>
              <button type="button" className="nx-action nx-action--super" onClick={() => void decide('SUPER_LIKE')} disabled={swiping} aria-label={copy.superLike}>
                <span aria-hidden="true">✦</span><small>{copy.superLike}</small>
              </button>
            </div>
            {actionError && <p className="nx-inline-error" role="alert">{actionError}</p>}
            <p className="nx-swipe-hint">{isArabic ? 'اسحب البطاقة أو استخدم الأزرار' : 'Swipe the profile or choose an action'}</p>
          </div>
        )}
      </section>

      {detail && (
        <div
          className="nx-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget) closeDetail(); }}
          onKeyDown={(event) => { if (event.key === 'Escape') closeDetail(); }}
        >
          <section className="nx-detail" role="dialog" aria-modal="true" aria-labelledby="nx-detail-name">
            <button className="nx-detail__close" type="button" autoFocus onClick={closeDetail} aria-label={copy.close}>×</button>
            <div className="nx-detail__hero">
              {portraitFor(detail.portrait) ? <img src={portraitFor(detail.portrait) ?? ''} alt="" /> : <div className={`nx-portrait-fallback nx-portrait-fallback--${detail.portrait}`}><span>{detail.name.slice(0, 1)}</span></div>}
              <span className="nx-ai-stamp"><span>AI</span>{copy.fictional}</span>
            </div>
            <div className="nx-detail__content">
              {detailLoading ? <div className="nx-detail__skeleton"><i /><i /><i /><i /></div> : detailError ? (
                <div className="nx-detail__error" role="alert">{detailError}<button className="nx-text-button" onClick={() => void openProfile(detail)} type="button">{copy.retry}</button></div>
              ) : (
                <>
                  <p className="nx-kicker">{copy.ai}</p>
                  <h2 id="nx-detail-name">{detail.name}<span>, {detail.age}</span></h2>
                  <p className="nx-detail__place">{detail.occupation} · {detail.city}, {detail.country}</p>
                  <p className="nx-detail__bio">{detail.bio || copy.emptyBio}</p>
                  <DetailRow label={copy.interests}><div className="nx-detail__tags">{detail.interests.map((item) => <span key={item}>{item}</span>)}</div></DetailRow>
                  <DetailRow label={copy.personality}>{detail.personality}</DetailRow>
                  <DetailRow label={copy.relationship}>{detail.relationshipStyle}</DetailRow>
                  <DetailRow label={copy.conversation}>{detail.conversationStyle}</DetailRow>
                  <DetailRow label={copy.language}>{detail.language} · {detail.dialect}</DetailRow>
                  <button className="nx-primary-button" type="button" onClick={() => onOpenChat(detail)}>{copy.start}<span aria-hidden="true">↗</span></button>
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return <div className="nx-detail__row"><span>{label}</span><div>{children}</div></div>;
}
