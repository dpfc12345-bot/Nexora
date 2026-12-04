/** 다국어 문장/질문 판별 유틸 */

// 결합 문자(ZWJ, 변형 선택자)는 문자 클래스 대신 대체(|)로 둔다 (no-misleading-character-class)
const TRAILING_DECORATION = /(?:\s|\p{Extended_Pictographic}|‍|️|[~ㅎㅋ^.!…])+$/u;

/** 문장 단위로 분리 (ko/en/ar, 줄바꿈 포함) */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?。؟…])\s+|\n+/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 이모지·웃음 표시를 뗀 뒤 물음표로 끝나는지 */
export function endsWithQuestion(text: string): boolean {
  const core = text.trim().replace(TRAILING_DECORATION, '');
  return /[?？؟]$/.test(core) || /[?？؟]\s*[\p{Extended_Pictographic}ㅎㅋ~]*$/u.test(text.trim());
}

/** 목록(불릿/번호) 줄 수 */
export function countListLines(text: string): number {
  return text.split('\n').filter((l) => /^\s*([-*•·]|\d+[.)]|[١-٩][.)])\s+/.test(l)).length;
}

/** 마지막 문장을 제거한 텍스트 (남는 게 없으면 원문 유지) */
export function dropLastSentence(text: string): string {
  const sentences = splitSentences(text);
  if (sentences.length <= 1) return text;
  const last = sentences[sentences.length - 1]!;
  const idx = text.lastIndexOf(last);
  return idx > 0 ? text.slice(0, idx).trimEnd() : text;
}
