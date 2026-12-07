import { DEFAULT_COMPANION_MODE, type AiCharacter } from '@nexora/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuthSession } from './api/auth';
import { useDiscoveryData } from './api/discovery';
import { AvatarStage } from './avatar/AvatarStage';
import type { Expression } from './avatar/PhotoAvatar';
import { portraitForKey } from './avatar/portrait';
import { useAvatarSession } from './avatar/useAvatarSession';
import { useSpeech, type SpeechLang } from './avatar/useSpeech';
import { ChatHeader } from './chat/components/ChatHeader';
import { Composer } from './chat/components/Composer';
import { EmptyState } from './chat/components/EmptyState';
import { FaceIcon, SpeakerIcon } from './chat/components/Icons';
import { MessageList } from './chat/components/MessageList';
import { SettingsSheet, type Preferences } from './chat/components/SettingsSheet';
import { loadJson, saveJson } from './chat/storage';
import { useChat, type UiMessage } from './chat/useChat';
import { useLocale } from './i18n/LocaleProvider';
import { AuthScreen, DiscoveryScreen } from './discovery-ui';

const PREFS_KEY = 'nexora.prefs.v1';
const ADMIN_TOKEN_KEY = 'nexora.qa.adminToken';
const DEFAULT_PREFS: Preferences = {
  mode: DEFAULT_COMPANION_MODE,
  companionGender: 'female',
  userGender: 'unspecified',
  showTurnDetails: false,
  avatarOn: true,
  voiceOn: false, // 음성은 사용자가 켤 때만 (비용 최적화)
  useLive: false,
};

/** 관리자 토큰은 탭을 닫으면 사라지도록 sessionStorage에만 둔다 */
function readAdminToken(): string {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

const AFFECTIONATE = /💛|❤️|😊|😏|🥰|😘|love|miss|حب|اشتق|사랑|보고 싶/i;
const speechLangOf = (text: string): SpeechLang | null =>
  /[؀-ۿ]/.test(text) ? 'ar' : /[가-힣]/.test(text) ? null : 'en';

export function App() {
  const { t, locale } = useLocale();
  const auth = useAuthSession();
  const discovery = useDiscoveryData(auth.user !== null);
  const [currentScreen, setCurrentScreen] = useState<'discover' | 'chat'>('discover');
  const [activeCharacter, setActiveCharacter] = useState<AiCharacter | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<Preferences>(() => ({
    ...DEFAULT_PREFS,
    ...loadJson<Partial<Preferences>>(PREFS_KEY, {}),
  }));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminToken, setAdminToken] = useState(readAdminToken);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => saveJson(PREFS_KEY, prefs), [prefs]);
  useEffect(() => {
    try {
      if (adminToken) sessionStorage.setItem(ADMIN_TOKEN_KEY, adminToken);
      else sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    } catch {
      // 무시
    }
  }, [adminToken]);

  const updatePrefs = useCallback(
    (next: Partial<Preferences>) => setPrefs((p) => ({ ...p, ...next })),
    [],
  );

  const openChat = useCallback((character: AiCharacter) => {
    setActiveCharacter(character);
    setCurrentScreen('chat');
  }, []);

  const goToDiscovery = useCallback(() => setCurrentScreen('discover'), []);

  const signOut = useCallback(async () => {
    setAccountError(null);
    try {
      await auth.logout();
      setActiveCharacter(null);
      setCurrentScreen('discover');
    } catch {
      setAccountError(t('common.signOutFailed'));
      throw new Error(t('common.signOutFailed'));
    }
  }, [auth.logout, t]);

  const { messages, pending, send, retry, stop, reset } = useChat({
    mode: prefs.mode,
    companionGender: prefs.companionGender,
    userGender: prefs.userGender,
    arabicDialect: 'saudi', // Nora 음성/아바타 테스트: 사우디 아랍어
    locale,
  });

  // ── 음성 + 입 모양 ──
  const setMouth = useCallback((open: number) => {
    stageRef.current?.style.setProperty('--mouth', open.toFixed(3));
  }, []);
  const speech = useSpeech(setMouth);

  // ── 세션 (아바타 또는 음성이 켜져 있을 때만) ──
  const sessionActive = prefs.avatarOn || prefs.voiceOn;
  const turnOffVoice = useCallback(() => {
    speech.stop();
    updatePrefs({ voiceOn: false });
  }, [speech, updatePrefs]);
  const session = useAvatarSession(sessionActive, prefs.useLive, adminToken, turnOffVoice);

  const speakMessage = useCallback(
    async (m: UiMessage) => {
      if (speech.speakingId === m.id) return speech.stop();
      const lang = speechLangOf(m.content);
      if (!lang || !speech.hasVoice(lang)) {
        setVoiceNotice(
          t('avatar.noVoice', {
            lang: lang === 'ar' ? 'Arabic' : lang === 'en' ? 'English' : 'Korean',
          }),
        );
        return;
      }
      if (!session.canSpeak()) {
        session.setNotice('limit');
        return;
      }
      setVoiceNotice(null);
      const r = await speech.speak(m.id, m.content, lang);
      if (r.ok && r.seconds > 0) await session.record(m.id, lang, m.content.length, r.seconds);
    },
    [speech, session, t],
  );

  // 음성 모드: 새로 도착한 답변만 자동 재생 (기존 기록은 읽지 않음)
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (seen.current === null) {
      seen.current = new Set(messages.map((m) => m.id));
      return;
    }
    const fresh = messages.filter((m) => !seen.current!.has(m.id));
    fresh.forEach((m) => seen.current!.add(m.id));
    const reply = fresh.filter((m) => m.role === 'assistant').at(-1);
    if (reply && prefs.voiceOn) void speakMessage(reply);
  }, [messages, prefs.voiceOn, speakMessage]);

  // 모드 변경/새 대화 시 재생 중인 음성 정지
  const stopSpeech = speech.stop;
  useEffect(() => stopSpeech, [prefs.mode, stopSpeech]);

  const lastReply = useMemo(
    () => [...messages].reverse().find((m) => m.role === 'assistant'),
    [messages],
  );
  const expression: Expression =
    !pending && lastReply && AFFECTIONATE.test(lastReply.content) ? 'smile' : 'neutral';

  const noticeText =
    voiceNotice ??
    (session.notice === 'limit'
      ? t('avatar.limitReached')
      : session.notice === 'daily'
        ? t('avatar.dailyLimit')
        : session.notice === 'liveNotConfigured'
          ? t('avatar.liveNotConfigured')
          : session.notice === 'adminOnly'
            ? t('avatar.adminOnly')
            : null);

  const name = activeCharacter?.name ?? t('chat.companionName');
  const typingLabel =
    prefs.companionGender === 'male' ? t('chat.typingMale') : t('chat.typingFemale');

  const toggles = (
    <>
      <button
        type="button"
        className="toggle-pill"
        title={t('common.discover')}
        onClick={goToDiscovery}
      >
        <span>{t('common.discover')}</span>
      </button>
      <button
        type="button"
        className="toggle-pill"
        title={t('common.signOut')}
        onClick={() => void signOut().catch(() => undefined)}
      >
        <span>{t('common.signOut')}</span>
      </button>
      <button
        type="button"
        className={`toggle-pill${prefs.avatarOn ? ' is-on' : ''}`}
        aria-pressed={prefs.avatarOn}
        title={t('avatar.avatarOnTitle')}
        onClick={() => updatePrefs({ avatarOn: !prefs.avatarOn })}
      >
        <FaceIcon size={16} />
        <span>{t('avatar.show')}</span>
      </button>
      <button
        type="button"
        className={`toggle-pill${prefs.voiceOn ? ' is-on' : ''}`}
        aria-pressed={prefs.voiceOn}
        title={t('avatar.voiceOnTitle')}
        onClick={() => {
          if (prefs.voiceOn) speech.stop();
          session.setNotice(null);
          setVoiceNotice(null);
          updatePrefs({ voiceOn: !prefs.voiceOn });
        }}
      >
        <SpeakerIcon size={16} />
        <span>{t('avatar.voice')}</span>
      </button>
    </>
  );

  if (auth.loading) {
    return (
      <main className="nx-loading-shell" role="status">
        <img className="nx-loading-shell__mark" src={`${import.meta.env.BASE_URL}justu-mark.png`} alt="JUSTU" />
        <span>{t('common.loading')}</span>
      </main>
    );
  }

  if (!auth.user) return <AuthScreen auth={auth} />;

  if (currentScreen === 'discover') {
    return (
      <DiscoveryScreen
        user={auth.user}
        discovery={discovery}
        onOpenChat={openChat}
        onSignOut={signOut}
      />
    );
  }

  return (
    <div className={`app${prefs.avatarOn ? ' app--avatar' : ''}`}>
      {accountError && <p className="inline-notice" role="alert">{accountError}</p>}
      <ChatHeader
        name={name}
        mode={prefs.mode}
        typing={pending}
        typingLabel={typingLabel}
        onOpenSettings={() => setSettingsOpen(true)}
        actions={toggles}
      />

      <div className="workspace">
        {prefs.avatarOn && (
          <AvatarStage
            ref={stageRef}
            name={name}
            expression={expression}
            speaking={speech.speakingId !== null}
            typing={pending}
            mode={session.mode}
            usage={session.usage}
            maxSeconds={session.maxSeconds}
            notice={noticeText}
            portrait={portraitForKey(activeCharacter?.portrait)}
          />
        )}

        <div className="chat-pane">
          <main className="chat-body">
            <div className="chat-column">
              {!prefs.avatarOn && noticeText && <p className="inline-notice">{noticeText}</p>}
              {messages.length === 0 && !pending ? (
                <EmptyState name={name} mode={prefs.mode} onPick={send} />
              ) : (
                <MessageList
                  messages={messages}
                  pending={pending}
                  companionName={name}
                  mode={prefs.mode}
                  showTurnDetails={prefs.showTurnDetails}
                  onRetry={retry}
                  onPlay={sessionActive ? (m) => void speakMessage(m) : undefined}
                  speakingId={speech.speakingId}
                />
              )}
            </div>
          </main>

          <footer className="chat-footer">
            <div className="chat-column">
              <Composer companionName={name} pending={pending} onSend={send} onStop={stop} />
              <p className="disclosure">{t('chat.aiDisclosure', { name })}</p>
            </div>
          </footer>
        </div>
      </div>

      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        prefs={prefs}
        onChange={updatePrefs}
        companionName={name}
        onNewChat={() => {
          speech.stop();
          reset();
        }}
        qaExtra={
          <div className="qa-extra">
            {session.today && (
              <p className="qa-extra__usage">
                {t('avatar.today', {
                  sec: Math.round(session.today.today.seconds),
                  clips: session.today.today.clips,
                  usd: session.today.today.estUsd.toFixed(2),
                })}
              </p>
            )}
            <label className="qa-extra__field">
              <span>{t('settingsPanel.adminToken')}</span>
              <input
                type="password"
                autoComplete="off"
                value={adminToken}
                onChange={(e) => setAdminToken(e.target.value.trim())}
              />
            </label>
            <label className="switch">
              <input
                type="checkbox"
                checked={prefs.useLive}
                onChange={(e) => {
                  session.setNotice(null);
                  updatePrefs({ useLive: e.target.checked });
                }}
              />
              <span>{t('settingsPanel.useLive')}</span>
            </label>
          </div>
        }
      />
    </div>
  );
}
