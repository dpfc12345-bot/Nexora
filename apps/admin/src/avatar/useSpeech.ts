import { useCallback, useEffect, useRef, useState } from 'react';

export type SpeechLang = 'en' | 'ar';

/**
 * Mock 음성: 브라우저 Web Speech API (서버·비용 없음).
 * - en: 영어 여성 음성 / ar: 사우디(ar-SA) 우선, 없으면 다른 아랍어 음성
 * - Microsoft Edge는 무료 자연어 음성(예: Zariyah ar-SA, Aria/Jenny en-US)을 제공한다.
 * - Lip Sync 흉내: 단어 경계 이벤트(onboundary)마다 입을 열고 서서히 닫는다.
 *   경계 이벤트가 없는 음성은 발화 중 리듬 패턴으로 대체한다.
 */
const PREFERRED: Record<SpeechLang, { langs: RegExp; names: RegExp }> = {
  en: {
    langs: /^en[-_](US|GB|AU|CA)/i,
    names: /aria|jenny|ava|emma|michelle|sonia|libby|zira|samantha|female/i,
  },
  ar: { langs: /^ar[-_]SA/i, names: /zariyah|hamed|saudi|female/i },
};

function pickVoice(
  voices: SpeechSynthesisVoice[],
  lang: SpeechLang,
): SpeechSynthesisVoice | undefined {
  const pref = PREFERRED[lang];
  const sameLang = voices.filter((v) => v.lang.toLowerCase().startsWith(lang));
  const regional = sameLang.filter((v) => pref.langs.test(v.lang));
  const pool = regional.length ? regional : sameLang;
  const score = (v: SpeechSynthesisVoice) =>
    (pref.names.test(v.name) ? 4 : 0) +
    (/natural|online|neural/i.test(v.name) ? 2 : 0) +
    (v.localService ? 0 : 1);
  return [...pool].sort((a, b) => score(b) - score(a))[0];
}

/** 이모지·장식 제거 (읽지 않도록) */
export function speakableText(text: string): string {
  return text
    .replace(/\p{Extended_Pictographic}|‍|️/gu, '')
    .replace(/[*_~`#>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function useSpeech(onMouth: (open: number) => void) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const raf = useRef(0);
  const target = useRef(0);
  const level = useRef(0);
  const lastBoundary = useRef(0);
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!supported) return;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load);
  }, [supported]);

  const stopAnimation = useCallback(() => {
    cancelAnimationFrame(raf.current);
    level.current = 0;
    target.current = 0;
    onMouth(0);
  }, [onMouth]);

  const stop = useCallback(() => {
    if (supported) window.speechSynthesis.cancel();
    stopAnimation();
    setSpeakingId(null);
  }, [supported, stopAnimation]);

  useEffect(() => stop, [stop]);

  const hasVoice = useCallback((lang: SpeechLang) => Boolean(pickVoice(voices, lang)), [voices]);

  /** 말하기. 끝나면 실제 재생 시간(초)을 돌려준다. */
  const speak = useCallback(
    (id: string, text: string, lang: SpeechLang): Promise<{ seconds: number; ok: boolean }> => {
      if (!supported) return Promise.resolve({ seconds: 0, ok: false });
      window.speechSynthesis.cancel();
      stopAnimation();
      const clean = speakableText(text);
      const voice = pickVoice(voices, lang);
      if (!clean || !voice) return Promise.resolve({ seconds: 0, ok: false });

      return new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(clean);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = lang === 'ar' ? 0.95 : 1;
        u.pitch = 1.05;
        let started = 0;

        const tick = (t: number) => {
          // 경계 이벤트가 최근에 없으면 리듬 패턴으로 대체
          if (t - lastBoundary.current > 350) {
            target.current = 0.25 + 0.35 * Math.abs(Math.sin(t / 90)) * Math.abs(Math.sin(t / 233));
          }
          level.current += (target.current - level.current) * 0.35;
          target.current *= 0.9;
          onMouth(Math.min(1, level.current));
          raf.current = requestAnimationFrame(tick);
        };

        u.onstart = () => {
          started = performance.now();
          setSpeakingId(id);
          raf.current = requestAnimationFrame(tick);
        };
        u.onboundary = () => {
          lastBoundary.current = performance.now();
          target.current = 0.7 + Math.random() * 0.3;
        };
        const finish = (ok: boolean) => {
          stopAnimation();
          setSpeakingId((cur) => (cur === id ? null : cur));
          resolve({ seconds: started ? (performance.now() - started) / 1000 : 0, ok });
        };
        u.onend = () => finish(true);
        u.onerror = () => finish(false);
        window.speechSynthesis.speak(u);
      });
    },
    [supported, voices, onMouth, stopAnimation],
  );

  return { supported, speak, stop, speakingId, hasVoice };
}
