import React, { useEffect, useState } from 'react';
import { MessageText } from '@/components/MessageText';

/**
 * 새로 도착한 답장을 빠르게 타이핑하듯 보여 준다 (이전 기록은 바로 전체 표시).
 * 한 번 다 보여 준 메시지는 다시 타이핑하지 않는다 (목록을 스크롤해 다시 그려져도).
 */
const TICK_MS = 30;
/** 답장 전체가 나오는 시간: 글자당 12ms, 최대 2.5초 */
const durationFor = (len: number) => Math.min(2500, Math.max(300, len * 12));
const shown = new Set<string>();

/** 타이핑 도중 잘린 *서술* 은 임시로 닫아 별표가 그대로 보이지 않게 */
function closeOpenNarration(text: string): string {
  return (text.match(/\*/g)?.length ?? 0) % 2 === 1 ? `${text}*` : text;
}

export function typingVisible(text: string, chars: number): string {
  return chars >= text.length ? text : closeOpenNarration(text.slice(0, chars));
}

export function TypingText({ id, animate, text, ...rest }: {
  id: string;
  animate: boolean;
} & React.ComponentProps<typeof MessageText>) {
  const run = animate && !shown.has(id);
  const [chars, setChars] = useState(run ? 0 : text.length);

  useEffect(() => {
    if (!run) return;
    const step = Math.max(1, Math.ceil(text.length / (durationFor(text.length) / TICK_MS)));
    const timer = setInterval(() => {
      setChars((n) => {
        const next = Math.min(text.length, n + step);
        if (next >= text.length) {
          clearInterval(timer);
          shown.add(id);
        }
        return next;
      });
    }, TICK_MS);
    return () => clearInterval(timer);
    // 같은 메시지는 한 번만 타이핑한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return <MessageText text={typingVisible(text, chars)} {...rest} />;
}
