/**
 * 메시지를 대사와 행동 묘사(추임새)로 나눈다.
 * 예: "(당황해서 옷깃을 여미며) 이거 무대 의상이라고!" → [묘사 "당황해서 옷깃을 여미며", 대사 "이거 무대 의상이라고!"]
 * - 묘사 표기: (…) · （…） · *…*  (괄호·별표는 화면에서 뺀다)
 * - 묘사가 메시지 맨 앞/맨 끝에 있으면 대사와 줄을 나눠 보여 준다.
 */
export type MessagePart = { kind: 'speech' | 'action'; text: string };

const SENTENCE_END = /[.!?…~。！？]\s*$/;
const ACTION =/\(([^()\n]{2,120})\)|（([^（）\n]{2,120})）|\*([^*\n]{2,160})\*/g;

export function splitNarration(text: string): MessagePart[] {
  const parts: MessagePart[] = [];
  let last = 0;
  for (const m of text.matchAll(ACTION)) {
    const inner = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (!inner) continue;
    if (m.index! > last) parts.push({ kind: 'speech', text: text.slice(last, m.index) });
    parts.push({ kind: 'action', text: inner });
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push({ kind: 'speech', text: text.slice(last) });
  if (!parts.some((p) => p.kind === 'action')) return [{ kind: 'speech', text }];

  // 묘사 앞뒤 공백 정리 + 맨 앞/맨 끝 묘사는 줄 나누기
  return parts
    .map((p, i) => {
      if (p.kind === 'action') return p;
      let t = p.text;
      const prev = parts[i - 1];
      const next = parts[i + 1];
      // 문장 사이 묘사(앞 대사가 문장부호로 끝남)도 별도 줄
      const prevSpeech = parts[i - 2];
      const sentenceBreakBefore = (s?: MessagePart) => !!s && s.kind === 'speech' && SENTENCE_END.test(s.text);
      const afterLead = prev?.kind === 'action' && (i - 1 === 0 || sentenceBreakBefore(prevSpeech)); // 묘사 다음 → 줄바꿈
      const beforeTail = next?.kind === 'action' && (i + 1 === parts.length - 1 || SENTENCE_END.test(t)); // 묘사 앞 → 줄바꿈
      if (prev?.kind === 'action') t = t.replace(/^[ \t]+/, afterLead ? '' : ' ');
      if (next?.kind === 'action') t = t.replace(/[ \t]+$/, beforeTail ? '' : ' ');
      if (afterLead && t && !t.startsWith('\n')) t = `\n${t.replace(/^[.…·]+\s*/, '')}`;
      if (beforeTail && t.trim() && !t.endsWith('\n')) t = `${t}\n`;
      return { ...p, text: t };
    })
    .filter((p) => p.text.length > 0);
}

/** 미리보기·알림용: 묘사는 빼고 대사만 (대사가 없으면 묘사를 그대로). */
export function speechOnly(text: string): string {
  const parts = splitNarration(text);
  const speech = parts.filter((p) => p.kind === 'speech').map((p) => p.text).join(' ').replace(/\s+/g, ' ').trim();
  return speech || parts.map((p) => p.text).join(' ').trim();
}
